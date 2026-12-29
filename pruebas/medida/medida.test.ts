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
import { plainTimes } from "../../src/translate/clockWords";
import { doubtsOf, sameBack, TALK_LANGS, translatorMessages, type TalkLang } from "../../src/translate/translate";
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

const HY = MODEL.startsWith("hy");
const make = (t: string, a: TalkLang, b: TalkLang): M[] => HY
  ? [{ role: "user", content: `Two people are talking face to face. "I" is the person speaking and "you" (usted, tú, você) is the person listening. When "su", "seu" or "sua" could belong to anyone, it belongs to the person listening: "your".\nBased on the information above, translate the following text into ${NAME[b]}. Do not translate the information above and do not add any explanation:\n${t}` }]
  : translatorMessages(t, a, b) as M[];
const tidy = (s: string) => s.split(/\n{2,}/)[0]!.replace(/^["“«](.*)["”»]$/s, "$1").trim();
void readPaper; void PAPER_CASES; void checkExplanation; void paperPrompt; void EXPLAIN_TOKENS; void trimToCompleteSentences; void FACTUAL;
it("mide", async () => {
  const out: string[] = [];
  const say = (s: string) => { out.push(s); console.log(s); };
  const tally: Record<string, [number, number]> = {};
  const lines: string[] = [];
  const n = { bad: 0, badDoubt: 0, badBack: 0, badAny: 0, good: 0, goodDoubt: 0, goodBack: 0, goodAny: 0 };
  let ms = 0;
  for (const c of TALK_CASES) for (const a of TALK_LANGS) for (const b of TALK_LANGS) {
    if (a === b) continue;
    const src = plainTimes(c.text[a], a);
    const t0 = Date.now();
    const got = tidy(await ask(make(src, a, b), 160, EXACT));
    ms += Date.now() - t0;
    const back = tidy(await ask(make(got, b, a), 160, EXACT));
    const ok = caseHolds(c, b, got);
    const doubt = doubtsOf(src, plainTimes(got, b), a, b);
    const same = sameBack(src, plainTimes(back, a), a);
    const k = ok ? "good" : "bad";
    n[k]++; if (doubt.length) n[`${k}Doubt`]++; if (!same) n[`${k}Back`]++; if (doubt.length || !same) n[`${k}Any`]++;
    for (const g of [c.group, `${a}>${b}`, "todo"]) { tally[g] ??= [0, 0]; tally[g]![1]++; if (ok) tally[g]![0]++; }
    lines.push(`   ${ok ? "BIEN" : "MAL"} ${c.id} ${a}>${b} [${doubt.join(",")}] ${same ? "=" : "≠"} «${c.text[a]}» → «${got}» ⇠ «${back}»`);
  }
  say(`== ${MODEL} · final · ${(ms / lines.length / 1000).toFixed(1)} s por frase`);
  say("   " + Object.entries(tally).map(([k, [x, y]]) => `${k} ${x}/${y}`).join("  "));
  say(`   ${JSON.stringify(n)}`);
  lines.forEach(say);
  writeFileSync(`medida-${MODEL}.txt`, out.join("\n"));
}, 5 * 3600_000);
