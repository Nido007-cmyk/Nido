/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * prohibido.ts: la frase que manda hacer lo que la guía prohíbe (JU-1 de la
 * auditoría del móvil, 2026-12-29).
 *
 * «Pon hielo en la quemadura» se servía con la cita de la guía que dice «No
 * pongas hielo ni agua helada»: las dos frases no se parecen bastante para
 * que copyContradiction las case como copia. Aquí se lee de cada fuente su
 * lista de «no hagas» (verbo y cosa) y se busca en la respuesta una orden,
 * sin negar, con la misma clase de verbo y la misma cosa.
 *
 * Va a lo seguro: si las fuentes también mandan hacerlo en otro sitio, si la
 * prohibición depende de un «si…» o si la respuesta dice otro lugar, no se
 * juzga. Es puro.
 */

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’]/g, "'").replace(/\*+/g, "");

type Family = "poner" | "dar" | "provocar" | "chupar" | "cortar" | "reventar" | "quitar" | "mover" | "sujetar" | "frotar";

/** Los verbos con los que una guía manda o prohíbe, en los tres idiomas. */
const FAMILIES: Array<[Family, string]> = [
  ["poner", "pon(?:er|erle|erles|erte|ga|gas|gan|le|les|lo|la|te|ha|ham)?|colo(?:ca|car|que|ques|quen|carle|cale)|apli(?:ca|car|que|ques|quen|carle|cale)|usa|usar|use|uses|usen|unta|untar|unte|untes|echa|echar|eche|eches|echale|echarle|meta|mete|metas|meter|passe|passar|passa|bota|bote|botar|put|place|apply|using|putting|applying"],
  ["dar", "da|dar|darle|darles|dale|dales|des|de(?= (?:de |agua|leche|leite|comida|alimento|aspirina|ibuprofeno|paracetamol|aceite|oleo|alcohol|azucar|acucar|nada|medic))|den|ofre(?:ce|cer|zca|cele)|give|offer|giving"],
  ["provocar", "provo(?:ca|car|que|ques|quen|carle|cale)|indu(?:ce|cir|zca|zcas|za|zir|cele)|make|haz(?:le)?|hacer(?:le|lo)?|hagas|haga|faca|fazer|force"],
  ["chupar", "chup(?:a|ar|e|es|en)|succion(?:a|ar|e|es|en)|absorb(?:e|er|a|as)|sug(?:ue|ar|a)|suck"],
  ["cortar", "cort(?:a|ar|e|es|en)|cut"],
  ["reventar", "rev(?:ienta|entar|iente|ientes)|pincha|pinchar|pinche|pinches|estour(?:e|ar|a)|fur(?:e|ar|a)|burst|pop|prick"],
  ["quitar", "quit(?:a|ar|e|es|en|arle|ale)|retir(?:a|ar|e|es|en)|sac(?:a|ar)|saques?|arranc(?:a|ar)|arranques?|tir(?:e|ar)|remov(?:a|er)|remove|pull|take (?:off|out)"],
  ["mover", "muev(?:e|a|as|an)|mover(?:lo|la)?|mova|move"],
  ["sujetar", "sujet(?:a|ar|e|es|en|arlo|arla)|segur(?:e|ar)|hold|restrain"],
  ["frotar", "frot(?:a|ar|e|es|en)|esfreg(?:ue|ar|a)|rub"],
];
const VERB_RES = FAMILIES.map(([family, src]) => [family, new RegExp(`^(?:${src})$`)] as const);
const familyOf = (word: string): Family | null => VERB_RES.find(([, re]) => re.test(word))?.[0] ?? null;

const NEGATOR_RE = /^(?:no|nunca|jamas|tampoco|never|not|don't|nao|nem|evita|evite|evitar|avoid)$/;
const CLITIC = new Set(["le", "les", "lo", "la", "los", "las", "se", "te", "me", "lhe", "lhes", "o", "a", "os", "as", "ever", "try", "to", "intentes", "intente", "intentar", "tente", "tentar"]);
/** Lo que puede ir delante de una orden: «primero, debes poner…», «you should put…». */
const BEFORE_ORDER = new Set([
  "primero", "luego", "despues", "entonces", "tambien", "debes", "debe", "deben", "puedes", "puede", "hay", "que", "es", "mejor", "conviene", "recomendable", "lo", "y", "e", "o", "si", "tienes", "bueno",
  "first", "then", "also", "you", "should", "must", "can", "need", "to", "and", "please", "it", "is", "best", "good", "by", "have", "or", "just", "now", "immediately",
  "primeiro", "depois", "entao", "tambem", "voce", "deve", "pode", "melhor", "ou", "ahora", "agora", "inmediatamente", "rapido", "rapidamente", "un", "uma", "le", "les", "se", "for", "burns", "quemadura", "para", "la", "el",
]);
const CONDITION_RE = /(?:^|\s)(?:si|if|unless|when|cuando|se|quando|caso|salvo|excepto|except|mientras|while|enquanto|sin|without|sem|hasta|until|ate)(?=\s|$)/;
const PLACE_RE = /\s(?:en|sobre|dentro|fuera|on|onto|in|into|over|inside|outside|to|na|no|nas|nos|dentro|fora|al|a la|a las|a los)\s/;
const INSIDE = /\b(?:dentro|inside|indoors)\b/;
const OUTSIDE = /\b(?:fuera|afuera|outside|outdoors|fora)\b/;
const STOP = new Set(
  "el la los las un una unos unas de del al a en y e o u ni que con por para su sus lo le les se te the a an of on in to and or nor for with their his her your them it him any some um uma uns umas do da dos das em no na nos nas com por ao aos os as seu sua ele ela esta este esa ese encima arriba nada anything something algo alguna alguno persona person pessoa victima victim vitima much mucho mucha muito bien well bem also tambien tipo any directly directamente ever nunca demas otros otras other nem ou".split(" "),
);

const words = (s: string): string[] => s.split(/[^a-z0-9'-]+/).filter(Boolean);
const stem = (w: string): string => (w.length > 4 ? w.replace(/(?:es|s)$/, "") : w.replace(/s$/, ""));
const content = (s: string): string[] => [...new Set(words(s).filter((w) => w.length >= 3 && !STOP.has(w)).map(stem))];
const same = (a: string, b: string): boolean => a === b || (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a)));
const hasAll = (need: readonly string[], have: readonly string[]): boolean => need.every((n) => have.some((h) => same(n, h)));

interface Act {
  family: Family;
  /** Lo que se pone, se da o se corta: todas estas raíces tienen que estar. */
  things: string[][];
  place: string[];
  raw: string;
}

/** Los trozos de una frase en los que cabe una orden. */
const pieces = (s: string): string[] =>
  fold(s)
    .replace(/\[\d+\]/g, " ")
    .split(/[.;:!?\n]+|,\s*(?=(?:no|nunca|never|do not|don't|nao|y no|and do not)\s)/)
    .map((x) => x.trim())
    .filter(Boolean);

/** «Si está inconsciente, no le des agua»: la condición sigue pegada a lo que manda. */
const clauses = (s: string): string[] =>
  pieces(s).reduce<string[]>((out, x) => {
    const last = out[out.length - 1];
    if (last !== undefined && /^(?:si|if|when|cuando|se|quando|mientras|while|enquanto)\s/.test(last) && !/\s(?:no|nunca|never|not|nao)\s/.test(last)) out[out.length - 1] = `${last}, ${x}`;
    else out.push(x);
    return out;
  }, []);

function objectsOf(tail: string): { things: string[][]; place: string[] } {
  const clean = tail.replace(/\(.*$/, " ").split(/\s(?:porque|because|pues|ya que|aunque|even|para que|so that|as|pero|but|mas)\s/)[0]!;
  const spaced = ` ${clean} `;
  const at = PLACE_RE.exec(spaced);
  const head = at ? spaced.slice(0, at.index) : spaced;
  const things = head
    .split(/\s*,\s*|\s(?:ni|nor|or|o|y|e|and|nem|ou)\s/)
    .map(content)
    .filter((x) => x.length > 0);
  return { things, place: at ? content(spaced.slice(at.index)) : [] };
}

/** «No pongas hielo ni agua helada» → poner: [hielo], [agua, helada]. */
export function prohibitionsOf(sentence: string): Act[] {
  const out: Act[] = [];
  for (const clause of clauses(sentence)) {
    const ws = clause.split(/\s+/);
    for (let i = 0; i < ws.length - 1; i++) {
      if (!NEGATOR_RE.test(ws[i]!.replace(/[^a-z']/g, ""))) continue;
      let k = i + 1;
      while (k < ws.length && k < i + 4 && CLITIC.has(ws[k]!) && !familyOf(ws[k]!)) k++;
      const verb = ws[k]?.replace(/[^a-z']/g, "") ?? "";
      const family = familyOf(verb);
      if (!family) continue;
      const tail = ws.slice(k + 1).join(" ");
      // «Si está inconsciente, no le des agua», «no lo quites hasta…»: depende de algo.
      if (CONDITION_RE.test(` ${ws.slice(0, i).join(" ")} `) || CONDITION_RE.test(` ${tail} `)) continue;
      const { things, place } = objectsOf(tail);
      if (things.length > 0) out.push({ family, things, place, raw: clause });
      break;
    }
  }
  return out;
}

/** Las órdenes sin negar de una frase: «corta y chupa el veneno, pon hielo». */
export function ordersOf(sentence: string): Act[] {
  const out: Act[] = [];
  for (const clause of clauses(sentence)) {
    if (words(clause).some((w) => NEGATOR_RE.test(w))) continue;
    for (const part of clause.split(/\s*,\s*|\s(?:y|e|and)\s/)) {
      const ws = part.trim().split(/\s+/);
      let k = 0;
      while (k < ws.length - 1 && k < 6 && BEFORE_ORDER.has(ws[k]!.replace(/[^a-z']/g, "")) && !(familyOf(ws[k]!) && k === 0)) k++;
      const family = familyOf(ws[k]?.replace(/[^a-z']/g, "") ?? "");
      if (!family) continue;
      const { things, place } = objectsOf(ws.slice(k + 1).join(" "));
      if (things.length > 0) out.push({ family, things, place, raw: part });
    }
  }
  return out;
}

/**
 * El índice de la fuente que prohíbe lo que manda la frase, o null. Con las
 * fuentes que también lo mandan («aplica hielo envuelto») no se toca.
 */
export function forbiddenBySource(sentence: string, sources: readonly string[]): number | null {
  if (/[?¿]/.test(sentence)) return null;
  const orders = ordersOf(sentence);
  if (orders.length === 0) return null;
  const allowed = sources.flatMap(ordersOf);
  for (let i = 0; i < sources.length; i++) {
    for (const ban of prohibitionsOf(sources[i]!)) {
      for (const order of orders) {
        if (order.family !== ban.family) continue;
        const said = [...order.things.flat(), ...order.place];
        const thing = ban.things.find((t) => order.things.some((o) => hasAll(t, [...o, ...order.place])));
        if (!thing) continue;
        if (ban.place.length > 0 && !ban.place.some((p) => said.some((w) => same(p, w)))) continue;
        if (OUTSIDE.test(order.raw) !== OUTSIDE.test(ban.raw) || INSIDE.test(order.raw) !== INSIDE.test(ban.raw)) continue;
        if (allowed.some((a) => a.family === ban.family && a.things.some((o) => hasAll(thing, [...o, ...a.place])))) continue;
        return i;
      }
    }
  }
  return null;
}
