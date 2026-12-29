import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { parakeetText } from "../../src/voice/whisperDictation";
import { SAFETY_CASES, safetyHolds } from "../../src/translate/safetyCases";
import { caseHolds, TALK_CASES } from "../../src/translate/talkCases";
import { TALK_LANGS, translateTalk, type TalkLang, type TranslatorEngine } from "../../src/translate/translate";
import { textToUtterances } from "../../src/voice/kokoro/phonemize";
const ALL = [...TALK_CASES.map((c) => ({ ...c, holds: (l: TalkLang, s: string) => caseHolds(c, l, s) })), ...SAFETY_CASES.map((c) => ({ ...c, holds: (l: TalkLang, s: string) => safetyHolds(c, l, s) }))];
const step = process.env.PASO;
let calls = 0, readT = 0, wrote = 0, ms = 0;
const post = async (messages: unknown, n: number, o: { temperature?: number; topP?: number; topK?: number; seed?: number } = {}): Promise<string> => {
  calls++;
  const r = await fetch("http://127.0.0.1:8080/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages, max_tokens: n, temperature: o.temperature ?? 0, repeat_penalty: 1, seed: o.seed ?? 7, ...(o.topP ? { top_p: o.topP, top_k: o.topK, min_p: 0 } : {}), cache_prompt: true }) });
  if (!r.ok) throw new Error(await r.text());
  const j = (await r.json()) as { choices: { message: { content: string } }[]; timings: { prompt_n: number; prompt_ms: number; predicted_n: number; predicted_ms: number } };
  readT += j.timings.prompt_n; wrote += j.timings.predicted_n; ms += j.timings.prompt_ms + j.timings.predicted_ms;
  return j.choices[0]!.message.content;
};
// El motor de la app, cambiado por el mismo modelo en un servidor: todo lo demás es el código que va en el teléfono.
const engine: TranslatorEngine = { hasEmbeddedChatTemplate: () => true, isGenerating: () => false, generate: (o) => post(o.messages, o.nPredict, o) };
const signal = new AbortController().signal;
const tr = async (t: string, a: TalkLang, b: TalkLang): Promise<string> => { const r = await translateTalk(engine, t, a, b, signal, "translator", {}); if (r.doubts.length) avisos.set(`${a}${b}${t}`, r.doubts.join(",")); return r.text; };
const avisos = new Map<string, string>();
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
  let espera = 0, veces = 0; const tally: Record<string, [number, number]> = {}; const people: object[] = [];
  for (const r of rows) {
    if (r.model === "base" && r.mode === "dicho-sin-guia") continue;
    for (const b of TALK_LANGS) {
      if (b === r.lang) continue;
      const heard = r.model.startsWith("parakeet") ? parakeetText(r.heard, r.lang) : r.heard; const t0 = Date.now(); const got = await T(heard, r.lang, b); espera += Date.now() - t0; veces++;
      if (r.kind === "gente") people.push({ d: `${r.model} ${r.mode}`, src: r.said, ref: r.ref![b], mt: got });
      else {
        const c = ALL.find((x) => x.id === r.id)!; const k = `${r.model} ${r.mode}`; tally[k] ??= [0, 0]; tally[k]![1]++;
        if (c.holds(b, got)) tally[k]![0]++; else if (r.mode !== "solo") console.log(`@@ MAL ${k} ${r.id} ${r.lang}>${b} dicho «${r.said}» [${avisos.get(`${r.lang}${b}${heard}`) ?? ""}] oído «${heard}» → «${got}»`);
      }
      if (r.model === "small-q5_1" && r.mode === "dicho" && r.kind === "gente") people.push({ d: "texto exacto", src: r.said, ref: r.ref![b], mt: await T(r.said, r.lang, b) });
    }
  }
  console.log(`== traducir ${(espera / veces / 1000).toFixed(2)} s por frase, ${(calls / veces).toFixed(2)} llamadas`); for (const [k, [x, y]] of Object.entries(tally)) console.log(`== cadena charla+seguridad ${k}: ${x}/${y}`);
  writeFileSync("flores.json", JSON.stringify(people));
}, 5 * 3600_000);
