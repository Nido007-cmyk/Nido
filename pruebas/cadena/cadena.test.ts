import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { plainTimes } from "../../src/translate/clockWords";
import { SAFETY_CASES, safetyHolds } from "../../src/translate/safetyCases";
import { caseHolds, TALK_CASES } from "../../src/translate/talkCases";
import { dedicatedMessages, TALK_LANGS, type TalkLang } from "../../src/translate/translate";
import { textToUtterances } from "../../src/voice/kokoro/phonemize";
const ALL = [...TALK_CASES.map((c) => ({ ...c, holds: (l: TalkLang, s: string) => caseHolds(c, l, s) })), ...SAFETY_CASES.map((c) => ({ ...c, holds: (l: TalkLang, s: string) => safetyHolds(c, l, s) }))];
const step = process.env.PASO;
async function tr(t: string, a: TalkLang, b: TalkLang): Promise<string> {
  const r = await fetch("http://127.0.0.1:8080/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: dedicatedMessages(plainTimes(t, a), b), max_tokens: 60 + Math.ceil(t.length * 0.9), temperature: 0, repeat_penalty: 1, seed: 7 }) });
  return ((await r.json()) as { choices: { message: { content: string } }[] }).choices[0]!.message.content.trim().split(/\n{2,}/)[0]!;
}
it.runIf(step === "casos")("casos", async () => {
  writeFileSync("casos.json", JSON.stringify(ALL.map((c) => ({ id: c.id, text: c.text }))));
  const out: Record<string, unknown[]> = {};
  for (const l of TALK_LANGS) { out[l] = []; for (const c of ALL) { const u = (await textToUtterances(c.text[l], l)) as unknown as { ids: number[] }[]; out[l]!.push({ text: c.text[l], ids: u.map((x) => (Array.isArray(x) ? x : x.ids)) }); } }
  writeFileSync("fonemas.json", JSON.stringify(out));
}, 600_000);
it.runIf(step === "traduce")("traduce", async () => {
  if (!existsSync("oido.json")) throw new Error("falta oido.json");
  type R = { kind: string; lang: TalkLang; model: string; mode: string; id: string; said: string; heard: string; got: string; ref?: Record<TalkLang, string> };
  const rows = JSON.parse(readFileSync("oido.json", "utf8")) as R[];
  const memo = new Map<string, string>(); const T = async (t: string, a: TalkLang, b: TalkLang) => { const k = `${a}${b}${t}`; if (!memo.has(k)) memo.set(k, await tr(t, a, b)); return memo.get(k)!; };
  const tally: Record<string, [number, number]> = {}; const people: object[] = [];
  for (const r of rows) {
    if (r.model === "base" && r.mode === "dicho-sin-guia") continue;
    for (const b of TALK_LANGS) {
      if (b === r.lang) continue;
      const got = await T(r.heard, r.lang, b);
      if (r.kind === "gente") people.push({ d: `${r.model} ${r.mode}`, src: r.said, ref: r.ref![b], mt: got });
      else {
        const c = ALL.find((x) => x.id === r.id)!; const k = `${r.model} ${r.mode}`; tally[k] ??= [0, 0]; tally[k]![1]++;
        if (c.holds(b, got)) tally[k]![0]++; else if (r.mode !== "solo") console.log(`@@ MAL ${k} ${r.id} ${r.lang}>${b} dicho «${r.said}» oído «${r.heard}» → «${got}»`);
      }
      if (r.model === "small-q5_1" && r.mode === "dicho" && r.kind === "gente") people.push({ d: "texto exacto", src: r.said, ref: r.ref![b], mt: await T(r.said, r.lang, b) });
    }
  }
  for (const [k, [x, y]] of Object.entries(tally)) console.log(`== cadena charla+seguridad ${k}: ${x}/${y}`);
  writeFileSync("flores.json", JSON.stringify(people));
}, 5 * 3600_000);
