import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import es from "../../src/i18n/locales/es.json";
import { caseHolds, TALK_CASES } from "../../src/translate/talkCases";
import { SAFETY_CASES, safetyHolds } from "../../src/translate/safetyCases";
import { plainTimes } from "../../src/translate/clockWords";
import { doubtsOf, TALK_LANGS, translatorMessages, type TalkLang } from "../../src/translate/translate";
void es;
const MODEL = process.env.MODELO!;
const TIPO = process.env.TIPO!; // chat | hy | index | gemma | seq
const NAME = { es: "Spanish", en: "English", pt: "Brazilian Portuguese" } as const;
const ZH = { es: "西班牙语", en: "英语", pt: "巴西葡萄牙语" } as const;
type M = { role: "system" | "user" | "assistant"; content: string };
const post = async (url: string, body: object): Promise<unknown> => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
};
const CTX = `Two people are talking face to face. "I" is the person speaking and "you" (usted, tú, você) is the person listening. When "su", "seu" or "sua" could belong to anyone, it belongs to the person listening: "your".\nBased on the information above, translate the following text into {L}. Do not translate the information above and do not add any explanation:\n`;
const PLAIN = "Translate the following text into {L}. Output only the translated result without any additional explanation:\n\n";
function messages(t: string, a: TalkLang, b: TalkLang, ctx: boolean): M[] {
  if (TIPO === "chat") return translatorMessages(t, a, b) as M[];
  if (TIPO === "index") return [{ role: "user", content: ctx ? CTX.replace("{L}", NAME[b]) + t : `请将以下${ZH[a]}文本翻译为${ZH[b]}，直接输出翻译结果，不要进行任何解释。\n\n${t}` }];
  if (TIPO === "gemma") return [{ role: "user", content: `You are a professional ${NAME[a]} (${a}) to ${NAME[b]} (${b}) translator. Your goal is to accurately convey the meaning and nuances of the original ${NAME[a]} text while adhering to ${NAME[b]} grammar, vocabulary, and cultural sensitivities.\nProduce only the ${NAME[b]} translation, without any additional explanations or commentary. Please translate the following ${NAME[a]} text into ${NAME[b]}:\n\n\n${t}` }];
  return [{ role: "user", content: (ctx ? CTX : PLAIN).replace("{L}", NAME[b]) + t }];
}
let toks = 0, tms = 0;
async function tr(t: string, a: TalkLang, b: TalkLang, ctx: boolean): Promise<string> {
  if (TIPO === "seq") return ((await post("http://127.0.0.1:8081/", { text: t, from: a, to: b })) as { out: string }).out.trim();
  const j = (await post("http://127.0.0.1:8080/v1/chat/completions", {
    messages: messages(t, a, b, ctx), max_tokens: 60 + Math.ceil(t.length * 0.9), seed: 7, temperature: 0, repeat_penalty: 1, chat_template_kwargs: { enable_thinking: false },
  })) as { choices: { message: { content: string } }[]; timings?: { predicted_n: number; predicted_ms: number } };
  toks += j.timings?.predicted_n ?? 0; tms += j.timings?.predicted_ms ?? 0;
  return j.choices[0]!.message.content.replace(/<think>[\s\S]*?<\/think>/g, "").trim().split(/\n{2,}/)[0]!.replace(/^["“«](.*)["”»]$/s, "$1").trim();
}
const out: string[] = [];
const say = (s: string) => { out.push(s); console.log(s); writeFileSync(`medida-${MODEL}.txt`, out.join("\n")); };
it("mide", async () => {
  const styles = TIPO === "hy" || TIPO === "index" ? [true, false] : [false];
  for (const ctx of styles) for (const [name, cases, holds] of [
    ["charla", TALK_CASES, caseHolds] as const, ["seguridad", SAFETY_CASES, safetyHolds] as const,
  ]) {
    const tally: Record<string, [number, number]> = {}; const lines: string[] = [];
    let ms = 0, badSaid = 0, bad = 0, goodSaid = 0;
    for (const c of cases) for (const a of TALK_LANGS) for (const b of TALK_LANGS) {
      if (a === b) continue;
      const src = plainTimes(c.text[a], a);
      const t0 = Date.now(); const got = await tr(src, a, b, ctx); ms += Date.now() - t0;
      const ok = (holds as (c: unknown, l: TalkLang, s: string) => boolean)(c, b, got);
      const doubt = doubtsOf(src, plainTimes(got, b), a, b);
      if (!ok) { bad++; if (doubt.length) badSaid++; } else if (doubt.length) goodSaid++;
      for (const g of [c.group, `${a}>${b}`, "todo"]) { tally[g] ??= [0, 0]; tally[g]![1]++; if (ok) tally[g]![0]++; }
      lines.push(`@@ ${name} ${ctx ? "ctx" : "liso"} ${ok ? "BIEN" : "MAL"} ${c.id} ${a}>${b} [${doubt.join(",")}] «${c.text[a]}» → «${got}»`);
    }
    say(`== ${MODEL} ${name} ${ctx ? "con contexto" : "liso"} · ${(ms / lines.length / 1000).toFixed(2)} s/frase · ` + Object.entries(tally).map(([k, [x, y]]) => `${k} ${x}/${y}`).join("  ") + ` · mal ${bad}, avisadas ${badSaid}; bien con aviso ${goodSaid}`);
    lines.forEach(say);
  }
  const dir = process.env.FLORES ?? "";
  if (existsSync(dir)) {
    const f = { es: "spa_Latn", en: "eng_Latn", pt: "por_Latn" };
    const N = 100; const txt = Object.fromEntries(TALK_LANGS.map((l) => [l, readFileSync(`${dir}/${f[l]}.devtest`, "utf8").split("\n").slice(0, N)])) as Record<TalkLang, string[]>;
    const rows: object[] = []; const t0 = Date.now();
    for (const a of TALK_LANGS) for (const b of TALK_LANGS) if (a !== b) for (let i = 0; i < N; i++) rows.push({ d: `${a}>${b}`, src: txt[a][i], ref: txt[b][i], mt: await tr(txt[a][i]!, a, b, false) });
    writeFileSync("flores.json", JSON.stringify(rows));
    say(`== ${MODEL} flores ${rows.length} frases · ${((Date.now() - t0) / rows.length / 1000).toFixed(2)} s/frase`);
  }
  say(`== ${MODEL} ${tms ? (toks / tms * 1000).toFixed(1) : "?"} tokens/s al escribir`);
}, 5 * 3600_000);
