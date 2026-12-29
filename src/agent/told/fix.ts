/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * fix.ts: las personas, puestas en su sitio en lo que escribió el modelo.
 *
 * A «mañana visito a mi padrino, ¿a quién visito?» contestaba «Visitaré a mi
 * padrino». El sentido está bien y la persona no: NIDO no tiene padrino. Se
 * arregla sin volver a generar, que en un teléfono son segundos.
 *
 * Solo se toca lo que la persona dijo suyo («mi padrino») y los verbos que ella
 * usó. «Mi consejo» o «te recomiendo» son de NIDO y se quedan. En un mensaje
 * escrito en su nombre es al revés: «mi» es suyo, y solo se corrige la cosa que
 * cambió de dueño.
 */
import { conjugate, readVerb } from "../../lang/persons";
import { contentToReader } from "../../lang/reader";
import { ASKS_WRITING } from "../../rag/personExamples";
import type { PersonLang } from "../loop/secondPerson";
import { readMessageAsk } from "./message";

const MINE: Record<PersonLang, { re: string; yours: (m: string) => string }> = {
  es: { re: "mis?", yours: (m) => (m.toLowerCase() === "mis" ? "tus" : "tu") },
  en: { re: "my", yours: () => "your" },
  pt: { re: "meus?|minhas?", yours: (m) => ({ meu: "seu", meus: "seus", minha: "sua", minhas: "suas" })[m.toLowerCase()]! },
};
const like = (from: string, to: string): string => (/^\p{Lu}/u.test(from) ? to.charAt(0).toUpperCase() + to.slice(1) : to);
const same = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/s$/, "");

/** Fuera de comillas: lo citado se deja como estaba. */
const outside = (s: string, f: (x: string) => string): string => s.split(/([«"“][^»"”]*[»"”])/u).map((x, i) => (i % 2 ? x : f(x))).join("");

const KIN: Record<string, string[]> = { mama: ["madre"], madre: ["mama"], papa: ["padre"], padre: ["papa"], esposo: ["marido"], marido: ["esposo"], esposa: ["mujer"], mujer: ["esposa"], carro: ["coche", "auto"], coche: ["carro"], celular: ["telefono"], mom: ["mother"], mother: ["mom"], dad: ["father"], father: ["dad"], mae: ["mamae"], pai: ["papai"] };
/** Verbos que NIDO dice de sí mismo. */
const NIDO_SAYS = /^(?:creer|saber|poder|decir|ver|querer|entender|sentir|recomendar|sugerir|tener|ser|estar|haber|ir|esperar|ayudar|necesitar|deber|pensar|hacer|dar|imaginar|suponer|lamentar|alegrar|encantar)$/u;

function mineToYours(answer: string, query: string, lang: PersonLang): string {
  const own = MINE[lang];
  const said = new Set<string>();
  for (const m of query.matchAll(new RegExp(`(?<!\\p{L})(?:${own.re})\\s+(\\p{L}+)(?:\\s+(\\p{L}+))?`, "giu"))) {
    for (const n of [m[1]!, ...(KIN[same(m[1]!)] ?? [])]) said.add(same(n));
  }
  if (said.size === 0) return answer;
  return outside(answer, (x) => x.replace(new RegExp(`(?<!\\p{L})(${own.re})(\\s+)(\\p{L}+)`, "giu"), (all, m: string, gap: string, noun: string) => (said.has(same(noun)) ? `${like(m, own.yours(m))}${gap}${noun}` : all)));
}

const start = (x: string): string => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 3);
/**
 * ¿Hay algo que mirar? Un «yo» en la respuesta con un verbo de la pregunta.
 * Casi nunca, y así no se conjuga nada en las demás respuestas.
 */
function worthALook(answer: string, query: string): boolean {
  const asked = new Set((query.match(/\p{L}{4,}/gu) ?? []).map(start));
  return (answer.match(/\p{L}{3,}/gu) ?? []).some((x) => /(?:o|é|e|í|i|ía|aba)$/iu.test(x) && asked.has(start(x))) || /(?<!\p{L})me(?!\p{L})/iu.test(answer);
}

function verbsToYou(answer: string, query: string): string {
  if (!worthALook(answer, query)) return answer;
  const used = new Set((query.match(/\p{L}+/gu) ?? []).flatMap((x) => [...readVerb(x, "es").map((f) => f.inf), ...(/[aei]r$/u.test(x.toLowerCase()) ? [x.toLowerCase()] : [])]));
  const mine = new Set([...query.matchAll(/(?<!\p{L})me\s+(?:ha\s+|han\s+)?(\p{L}+)/giu)].flatMap((m) => readVerb(m[1]!, "es").map((f) => f.inf)));
  return outside(answer, (x) =>
    x
      .replace(/(?<!\p{L})((?:yo\s+)?(?:no\s+)?(?:(?:me|lo|la|los|las|le|les|se)\s+){0,2})(\p{L}+)(?!\p{L})/giu, (all, pre: string, v: string, at: number, whole: string) => {
        const f = readVerb(v, "es").filter((y) => ["pres", "pret", "fut", "impf"].includes(y.tense));
        const own = f.find((y) => y.person === 0);
        if (own && !f.some((y) => y.person === 2) && used.has(own.inf) && !NIDO_SAYS.test(own.inf) && !/(?<!\p{L})(?:el|la|un|una|mi|tu|su|del|al|de|en|por|para|con|sin|como)\s+$/iu.test(whole.slice(0, at))) {
          const to = `${pre.replace(/(?<!\p{L})yo(?!\p{L})/iu, (y) => like(y, "tú")).replace(/(?<!\p{L})me(?!\p{L})/iu, (y) => like(y, "te"))}${like(v, conjugate(own.inf, own.tense, 1, "es"))}`;
          return to;
        }
        // «no me creyó» → «no te creyó», si la persona dijo «no me creyó».
        if (/(?<!\p{L})me\s/iu.test(pre) && f.some((y) => (y.person === 2 || y.person === 5) && mine.has(y.inf))) return `${pre.replace(/(?<!\p{L})me(?!\p{L})/iu, (y) => like(y, "te"))}${v}`;
        return all;
      }),
  );
}

/** En un mensaje: cada cosa con el dueño que dijo quien lo pide. */
function owners(answer: string, query: string): string {
  const ask = readMessageAsk(query);
  const said = ask && contentToReader(ask);
  if (!said) return answer;
  const of = new Map<string, string | null>();
  for (const m of said.matchAll(/(?<!\p{L})(mis?|tus?|sus?)\s+(\p{L}+)/giu)) {
    const k = same(m[2]!);
    const who = m[1]!.toLowerCase().replace(/s$/, (x) => (m[1]!.length > 2 ? "" : x));
    of.set(k, of.has(k) && of.get(k) !== who ? null : who);
  }
  if (of.size === 0) return answer;
  return outside(answer, (x) => x.replace(/(?<!\p{L})(mis?|tus?|sus?)(\s+)(\p{L}+)/giu, (all, p: string, gap: string, noun: string) => {
    const who = of.get(same(noun));
    return who ? `${like(p, /s$/iu.test(p) && p.length > 2 ? `${who}s` : who)}${gap}${noun}` : all;
  }));
}

export function fixPersons(answer: string, query: string, lang: PersonLang): string {
  if (!answer || query.length > 600) return answer;
  if (ASKS_WRITING.test(query)) return lang === "es" ? owners(answer, query) : answer;
  const out = mineToYours(answer, query, lang);
  return lang === "es" ? verbsToYou(out, query) : out;
}
