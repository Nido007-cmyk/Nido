import { it } from "vitest";
import { plainTimes } from "../../src/translate/clockWords";
import { plainNumbers } from "../../src/translate/numberWords";
import { CONTEXT_CASES, contextHolds } from "../../src/translate/contextCases";
import { FRESH_CASES, freshHolds } from "../../src/translate/freshCases";
import { termsIn } from "../../src/translate/glossary";
import { SAFETY_CASES, safetyHolds } from "../../src/translate/safetyCases";
import { caseHolds, TALK_CASES } from "../../src/translate/talkCases";
import { dedicatedMessages, doubtsOf, TALK_LANGS, writtenTranslation, type TalkLang, type TranslatorHints } from "../../src/translate/translate";
import { URGENT_PHRASES } from "../../src/translate/urgentPhrases";
void writtenTranslation;
const L = { es: "Spanish", en: "English", pt: "Brazilian Portuguese" } as const;
const V = process.env.VARIANTES!.split(",");
let calls = 0;
async function gen(content: string, n: number, o: object = {}): Promise<string> {
  calls++;
  const r = await fetch("http://127.0.0.1:8080/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content }], max_tokens: n, temperature: 0, repeat_penalty: 1, seed: 7, ...o }) });
  if (!r.ok) throw new Error(await r.text());
  return ((await r.json()) as { choices: { message: { content: string } }[] }).choices[0]!.message.content.trim().split(/\n{2,}/)[0]!.replace(/^["“«](.*)["”»]$/s, "$1").trim();
}
const grams = (s: string) => { const m = new Map<string, number>(); const x = s.toLowerCase(); for (let i = 0; i + 4 <= x.length; i++) { const g = x.slice(i, i + 4); m.set(g, (m.get(g) ?? 0) + 1); } return m; };
const like = (a: string, b: string) => { const [p, q] = [grams(a), grams(b)]; let both = 0; for (const [g, n] of p) both += Math.min(n, q.get(g) ?? 0); return (2 * both) / Math.max(1, Math.max(0, a.length - 3) + Math.max(0, b.length - 3)); };
const folded = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);
const similar = (t: string, a: TalkLang, b: TalkLang) => { const w = new Set(folded(t)); return URGENT_PHRASES.map((p) => { const o = folded(p.text[a]); return { p, s: o.filter((x) => w.has(x)).length / Math.sqrt(o.length + 1) }; }).filter((x) => x.s > 0.35).sort((x, y) => y.s - x.s).slice(0, 2).map((x) => ({ said: x.p.text[a], wanted: x.p.text[b] })); };
const build = (t: string, a: TalkLang, b: TalkLang, v: string, before?: TranslatorHints["before"]): string => {
  if (v === "liso" || v.includes("plano")) return `Translate the following text into ${L[b]}. Note that you should only output the translated result without any additional explanation:\n\n${t}`;
  const terms = [...(v.includes("glos") ? termsIn(t, a, b) : []), ...(v.includes("parec") ? similar(t, a, b) : [])];
  return dedicatedMessages(t, b, { ...(terms.length ? { terms } : {}), ...(v.includes("antes") && before ? { before } : {}) })[0]!.content;
};
async function translate(t: string, a: TalkLang, b: TalkLang, v: string, before?: TranslatorHints["before"]): Promise<string> {
  const n = 60 + Math.ceil(t.length * 0.9); const q = build(t, a, b, v, before);
  const first = await gen(q, n);
  const D = (x: string) => doubtsOf(t, plainTimes(x, b), a, b).length;
  const many = v.includes("votan") || v.includes("vuelta") || (v.includes("repara") && D(first) > 0);
  if (v.includes("arregla")) {
    // Con duda: otra manera de pedirlo, y si no, otras tres versiones. Gana la de menos dudas; a igualdad, la primera.
    let best = first, d = D(first);
    const tries = [() => gen(build(t, a, b, v.includes("plano") ? "regla" : "liso"), n), ...[1, 2, 3].map((seed) => () => gen(q, n, { temperature: 0.7, top_p: 0.8, top_k: 20, seed }))];
    for (const x of tries) { if (d === 0) break; const c = await x(); if (D(c) < d) { best = c; d = D(c); } }
    return best;
  }
  if (!many) return first;
  const all = [first]; for (let i = 1; i <= 5; i++) all.push(await gen(q, n, { temperature: 0.7, top_p: 0.8, top_k: 20, seed: i }));
  const uniq = [...new Set(all)]; if (uniq.length === 1) return first;
  if (v.includes("vuelta")) { let best = first, bs = -1; for (const c of uniq) { const back = await gen(build(c, b, a, "regla"), n); const s = like(back, t) - D(c) * 0.3 + (c === first ? 0.02 : 0); if (s > bs) { bs = s; best = c; } } return best; }
  const score = (c: string) => all.reduce((s, x) => s + like(c, x), 0) / all.length - D(c) * 0.5 + (c === first ? 0.02 : 0);
  return uniq.sort((x, y) => score(y) - score(x))[0]!;
}
it("mejoras", async () => {
  for (const v of V) {
    for (const [name, cases, holds] of [["charla", TALK_CASES, caseHolds], ["seguridad", SAFETY_CASES, safetyHolds], ["nueva", FRESH_CASES, freshHolds]] as const) {
      const tally: Record<string, [number, number]> = {}; let c0 = calls; const t0 = Date.now(); let warned = 0, badWarned = 0;
      for (const c of cases) for (const a of TALK_LANGS) for (const b of TALK_LANGS) {
        if (a === b) continue;
        const src = v.includes("cifras") ? plainNumbers(plainTimes(c.text[a], a), a) : plainTimes(c.text[a], a); const got = await translate(src, a, b, v);
        const ok = (holds as (c: unknown, l: TalkLang, s: string) => boolean)(c, b, got); const d = doubtsOf(src, plainTimes(got, b), a, b);
        if (d.length) { if (ok) warned++; else badWarned++; }
        for (const g of [c.group, `${a}>${b}`, "todo"]) { tally[g] ??= [0, 0]; tally[g]![1]++; if (ok) tally[g]![0]++; }
        // De la nota final no se enseñan las frases: solo la nota.
        if (name !== "nueva") console.log(`@@ ${v} ${name} ${ok ? "BIEN" : "MAL"} ${c.id} ${a}>${b} [${d.join(",")}] «${src}» → «${got}»`);
        else if (!ok) console.log(`@@ ${v} nueva FALLO ${c.id} ${a}>${b}`);
      }
      console.log(`== ${v} ${name} ${((Date.now() - t0) / 1000 / cases.length / 6).toFixed(2)} s, ${((calls - c0) / cases.length / 6).toFixed(1)} llamadas · ` + Object.entries(tally).map(([k, [x, y]]) => `${k} ${x}/${y}`).join("  ") + ` · avisos en malas ${badWarned}, en buenas ${warned}`);
      c0 = calls;
    }
    let ok = 0;
    for (const x of CONTEXT_CASES) {
      const got = await translate(v.includes("cifras") ? plainNumbers(plainTimes(x.say, x.from), x.from) : plainTimes(x.say, x.from), x.from, x.to, v, x.before.map((b) => ({ by: b.by, text: b.from })));
      if (contextHolds(x, got)) ok++; else console.log(`@@ ${v} contexto ${x.id} «${x.say}» → «${got}»`);
    }
    console.log(`== ${v} contexto ${ok}/${CONTEXT_CASES.length}`);
  }
}, 5 * 3600_000);
