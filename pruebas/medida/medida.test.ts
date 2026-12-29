import { writeFileSync } from "node:fs";
import { it } from "vitest";
import es from "../../src/i18n/locales/es.json";
import en from "../../src/i18n/locales/en.json";
import pt from "../../src/i18n/locales/pt.json";
import { checkExplanation, paperPrompt, EXPLAIN_TOKENS } from "../../src/papers/explainPaper";
import { PAPER_CASES } from "../../src/papers/paperCases";
import { readPaper } from "../../src/papers/readPaper";
import { trimToCompleteSentences } from "../../src/inference/completeSentences";
import { caseHolds, TALK_CASES } from "../../src/translate/talkCases";
import { doubtsOf, TALK_LANGS, translatorMessages, type TalkLang } from "../../src/translate/translate";
void es; void en; void pt;
const URL_ = "http://127.0.0.1:8080/v1/chat/completions";
const MODEL = process.env.MODELO!;
const NAME = { es: "Spanish", en: "English", pt: "Brazilian Portuguese" } as const;
type M = { role: "system" | "user" | "assistant"; content: string };
async function ask(messages: M[], n: number, o: object): Promise<string> {
  const r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages, max_tokens: n, seed: 7, ...o }) });
  const j = (await r.json()) as { choices: { message: { content: string } }[] };
  return j.choices[0]!.message.content.trim();
}
const FACTUAL = { temperature: 0.3, top_k: 40, top_p: 0.95, min_p: 0, repeat_penalty: 1.1 };
const EXACT = { temperature: 0, repeat_penalty: 1 };
/** Lo que se compara: cómo se pide y con qué ajustes. */
const WAYS: Record<string, (t: string, a: TalkLang, b: TalkLang) => [M[], object]> = MODEL.startsWith("hy")
  ? {
      "mt-sola": (t, _a, b) => [[{ role: "user", content: `Translate the following text into ${NAME[b]}. Note that you should only output the translated result without any additional explanation:\n\n${t}` }], EXACT],
      "mt-contexto": (t, _a, b) => [[{ role: "user", content: `Two people are talking face to face. "I" is the person speaking and "you" (usted, tú, você) is the person listening.\nBased on the information above, translate the following text into ${NAME[b]}. Do not translate the information above and do not add any explanation:\n${t}` }], EXACT],
    }
  : {
      "antes": (t, a, b) => [translatorMessages(t, a, b), FACTUAL],
      "exacto": (t, a, b) => [translatorMessages(t, a, b), EXACT],
      "personas": (t, a, b) => {
        const m = translatorMessages(t, a, b) as M[];
        const X: Record<TalkLang, string>[] = [
          { es: "Mi hermano quiere que usted le devuelva su dinero, no que me lo dé a mí.", en: "My brother wants you to give him back his money, not to give it to me.", pt: "Meu irmão quer que você devolva o dinheiro dele, não que dê para mim." },
          { es: "Dígale a ella que su hijo está conmigo.", en: "Tell her that her son is with me.", pt: "Diga a ela que o filho dela está comigo." },
        ];
        m[0] = { role: "system", content: m[0]!.content + ' Keep who does what to whom: "I/me/my" is the speaker, "you/your" is the listener (usted, tú, você), and "he/she/they" is someone else.' };
        m.splice(m.length - 1, 0, ...X.flatMap((e): M[] => [{ role: "user", content: e[a] }, { role: "assistant", content: e[b] }]));
        return [m, EXACT];
      },
    };
it("mide", async () => {
  const out: string[] = [];
  const say = (s: string) => { out.push(s); console.log(s); };
  for (const [way, make] of Object.entries(WAYS)) {
    const tally: Record<string, [number, number]> = {};
    const bad: string[] = [];
    let flagged = 0, wrong = 0, falseAlarm = 0;
    const t0 = Date.now();
    let n = 0;
    for (const c of TALK_CASES) for (const a of TALK_LANGS) for (const b of TALK_LANGS) {
      if (a === b) continue;
      const [m, o] = make(c.text[a], a, b);
      const got = (await ask(m, 160, o)).split(/\n{2,}/)[0]!.replace(/^["“«](.*)["”»]$/s, "$1").trim();
      n++;
      const ok = caseHolds(c, b, got);
      const doubt = doubtsOf(c.text[a], got, a, b);
      if (!ok) { wrong++; if (doubt.length) flagged++; } else if (doubt.length) falseAlarm++;
      for (const k of [c.group, `${a}>${b}`, "todo"]) { tally[k] ??= [0, 0]; tally[k]![1]++; if (ok) tally[k]![0]++; }
      if (!ok) bad.push(`   ${c.id} ${a}>${b} [${doubt.join(",")}] «${c.text[a]}» → «${got}»`);
    }
    say(`== ${MODEL} · ${way} · ${((Date.now() - t0) / n / 1000).toFixed(1)} s por frase`);
    say("   " + Object.entries(tally).map(([k, [x, y]]) => `${k} ${x}/${y}`).join("  "));
    say(`   malas avisadas ${flagged}/${wrong}, buenas con aviso ${falseAlarm}`);
    bad.forEach(say);
  }
  if (!MODEL.startsWith("hy")) {
    say(`== ${MODEL} · papeles, resumen del modelo como estaba`);
    for (const c of PAPER_CASES) for (const l of ["es", "en", "pt"] as const) {
      const now = new Date(2027, 0, 13);
      const raw = await ask(paperPrompt(c.text, l).messages, EXPLAIN_TOKENS, FACTUAL);
      const r = checkExplanation(trimToCompleteSentences(raw, true), c.text, readPaper(c.text, l, now), l, now);
      say(`   # ${c.id} → ${l} | ${raw.replace(/\s+/g, " ")} || ${r.text ? "ENSEÑA: " + r.text.replace(/\s+/g, " ") : "NO SE ENSEÑA"}`);
    }
  }
  writeFileSync(`medida-${MODEL}.txt`, out.join("\n"));
}, 5 * 3600_000);
