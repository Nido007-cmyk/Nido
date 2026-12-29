import { it } from "vitest";
import { plainTimes } from "../../src/translate/clockWords";
import { CONTEXT_CASES, contextHolds } from "../../src/translate/contextCases";
import { FINAL_CASES } from "../../src/translate/finalCases";
import { FRESH_CASES, freshHolds } from "../../src/translate/freshCases";
import { SAFETY_CASES, safetyHolds } from "../../src/translate/safetyCases";
import { caseHolds, TALK_CASES } from "../../src/translate/talkCases";
import { doubtsOf, primeTranslator, TALK_LANGS, translateTalk, type TalkLang, type TranslatorEngine, type TranslatorHints } from "../../src/translate/translate";
const L = { es: "Spanish", en: "English", pt: "Brazilian Portuguese" } as const;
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
const app = async (t: string, a: TalkLang, b: TalkLang, before?: TranslatorHints["before"]) => (await translateTalk(engine, t, a, b, signal, "translator", { before })).text;
const chat = async (t: string, a: TalkLang, b: TalkLang) => (await translateTalk(engine, t, a, b, signal, "chat")).text;
const alone = async (t: string, a: TalkLang, b: TalkLang) => (await post([{ role: "user", content: `Translate the following text into ${L[b]}. Note that you should only output the translated result without any additional explanation:\n\n${t}` }], 60 + Math.ceil(t.length * 0.9))).trim().split(/\n{2,}/)[0]!;
it("la nota final", async () => {
  for (const [who, tr] of ([["app", app], ["solo", alone], ["chat", chat]] as const).filter(([w]) => (process.env.QUIEN ?? "app,solo").split(",").includes(w))) {
    for (const [name, cases, holds] of [["charla", TALK_CASES, caseHolds], ["seguridad", SAFETY_CASES, safetyHolds], ["nueva", FRESH_CASES, freshHolds], ["final", FINAL_CASES, safetyHolds]] as const) {
      const tally: Record<string, [number, number]> = {}; let badWarned = 0, warned = 0; const t0 = Date.now(); calls = readT = wrote = ms = 0; let n = 0;
      for (const c of cases) for (const a of TALK_LANGS) for (const b of TALK_LANGS) {
        if (a === b) continue; n++;
        const got = await tr(c.text[a], a, b);
        const ok = (holds as (c: unknown, l: TalkLang, s: string) => boolean)(c, b, got); const d = doubtsOf(plainTimes(c.text[a], a), plainTimes(got, b), a, b);
        if (d.length) { if (ok) warned++; else badWarned++; }
        for (const g of [`${a}>${b}`, c.group, "todo"]) { tally[g] ??= [0, 0]; tally[g]![1]++; if (ok) tally[g]![0]++; }
        console.log(`@@ ${who} ${name} ${ok ? "BIEN" : "MAL"} ${c.id} ${a}>${b} [${d.join(",")}] «${c.text[a]}» → «${got}»`);
      }
      console.log(`== ${who} ${name} ${((Date.now() - t0) / 1000 / n).toFixed(2)} s · por frase: ${(calls / n).toFixed(2)} llamadas, lee ${(readT / n).toFixed(0)} fichas, escribe ${(wrote / n).toFixed(0)} · ` + Object.entries(tally).map(([k, [x, y]]) => `${k} ${x}/${y}`).join("  ") + ` · avisos en malas ${badWarned}, en buenas ${warned}`);
    }
    if (who === "app") {
      let ok = 0; for (const x of CONTEXT_CASES) { const got = await app(x.say, x.from, x.to, x.before.map((b) => ({ by: b.by, text: b.from }))); if (contextHolds(x, got)) ok++; else console.log(`@@ app contexto ${x.id} «${x.say}» → «${got}»`); }
      console.log(`== app contexto ${ok}/${CONTEXT_CASES.length}`);
      // Lo que se ahorra al leer por adelantado, con la charla de antes puesta.
      let cold = 0, warm = 0; const C = CONTEXT_CASES.slice(0, 12);
      for (const x of C) { const before = x.before.map((b) => ({ by: b.by, text: b.from })); await post([{ role: "user", content: "Hi" }], 1); readT = 0; await app(x.say, x.from, x.to, before); cold += readT; await post([{ role: "user", content: "Hi" }], 1); await primeTranslator(engine, x.to, before, signal); readT = 0; await app(x.say, x.from, x.to, before); warm += readT; }
      console.log(`== fichas por leer al acabar de hablar: ${(cold / C.length).toFixed(0)} sin adelantar, ${(warm / C.length).toFixed(0)} adelantando`);
    }
  }
}, 5 * 3600_000);
