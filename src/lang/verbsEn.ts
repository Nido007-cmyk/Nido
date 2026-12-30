/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** verbsEn.ts: los verbos ingleses. La lista de irregulares está completa; el resto sigue la regla. */
const IRREGULAR =
  "arise arose arisen|awake awoke awoken|be was been|bear bore borne|beat beat beaten|become became become|begin began begun|bend bent bent|bet bet bet|bind bound bound|bite bit bitten|bleed bled bled|blow blew blown|break broke broken|breed bred bred|bring brought brought|broadcast broadcast broadcast|build built built|burst burst burst|buy bought bought|catch caught caught|choose chose chosen|cling clung clung|come came come|cost cost cost|creep crept crept|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|fight fought fought|find found found|flee fled fled|fly flew flown|forbid forbade forbidden|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got got|give gave given|go went gone|grind ground ground|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|know knew known|lay laid laid|lead led led|leave left left|lend lent lent|let let let|light lit lit|lose lost lost|make made made|mean meant meant|meet met met|overcome overcame overcome|pay paid paid|put put put|quit quit quit|read read read|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|seek sought sought|sell sold sold|send sent sent|set set set|sew sewed sewn|shake shook shaken|shine shone shone|shoot shot shot|show showed shown|shrink shrank shrunk|shut shut shut|sing sang sung|sink sank sunk|sit sat sat|sleep slept slept|slide slid slid|speak spoke spoken|spend spent spent|spin spun spun|split split split|spread spread spread|spring sprang sprung|stand stood stood|steal stole stolen|stick stuck stuck|sting stung stung|stink stank stunk|strike struck struck|swear swore sworn|sweep swept swept|swell swelled swollen|swim swam swum|swing swung swung|take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown|understand understood understood|undo undid undone|upset upset upset|wake woke woken|wear wore worn|weave wove woven|weep wept wept|win won won|wind wound wound|withdraw withdrew withdrawn|write wrote written|rewrite rewrote rewritten|misunderstand misunderstood misunderstood|mistake mistook mistaken|overeat overate overeaten|oversleep overslept overslept|rebuild rebuilt rebuilt|redo redid redone|repay repaid repaid|foresee foresaw foreseen|babysit babysat babysat";
const IRR = new Map(IRREGULAR.split("|").map((x) => [x.split(" ")[0]!, x.split(" ")] as const));

const REGULAR =
  "accept add admire admit advise agree allow announce answer apologize appear apply approve argue arrange arrive ask attack attend avoid bake bathe beg behave believe belong boil borrow bounce breathe brush bury call cancel care carry change chase chat check cheer chew clap clean clear climb close collect color comb compare complain complete connect consider contain continue control cook copy correct cough count cover crash create cross cry dance decide deliver depend describe deserve destroy develop die disagree disappear discover discuss divide download dream dress drop dry earn email encourage end enjoy enter escape examine exercise exist expect explain explore fail fasten fill film finish fit fix fold follow frighten fry gather greet guess guide handle happen hate help hope hug hunt hurry identify imagine improve include increase introduce invent invite iron join joke jump kick kill kiss knock laugh learn lie lift like listen live lock look love manage marry match matter measure melt mend miss mix move multiply need nod notice obey offer open order organize owe own pack paint park pass permit phone pick plan plant play point post pour practice pray prefer prepare press pretend prevent print promise protect provide pull punch push rain reach realize receive recognize record recycle reduce refuse regret relax rely remain remember remind remove rent repair repeat reply report request rescue rest return rob rub ruin rush save scream search seem share shave shop shout sign ski skip smell smile smoke sneeze sound spell stare start stay stop study subtract succeed suffer suggest supply support suppose surprise talk taste thank tie touch train translate travel treat trip trust try turn type use visit vote wait walk want warn wash waste watch water wave weigh whisper wish wonder work worry yawn yell zip";
const DOUBLED = new Set("admit beg chat clap control drop fit hug nod permit plan prefer regret rob rub shop skip stop trip zip bet cut dig get hit let put quit run set shut sit spin split swim upset win begin forbid forget babysit".split(" "));

export const VERBS_EN: ReadonlySet<string> = new Set([...IRR.keys(), ...REGULAR.split(" ")]);

const cons = (v: string): boolean => /[^aeiou]y$/.test(v);

export function thirdEn(v: string): string {
  if (v === "be") return "is";
  if (v === "have") return "has";
  if (cons(v)) return `${v.slice(0, -1)}ies`;
  if (v === "quit") return "quits";
  return /(?:s|x|z|ch|sh|o)$/.test(v) ? `${v}es` : `${v}s`;
}
export function pastEn(v: string): string {
  const i = IRR.get(v);
  if (i) return i[1]!;
  if (/e$/.test(v)) return `${v}d`;
  if (cons(v)) return `${v.slice(0, -1)}ied`;
  return `${v}${DOUBLED.has(v) ? v.slice(-1) : ""}ed`;
}
export const participleEn = (v: string): string => IRR.get(v)?.[2] ?? pastEn(v);
export function gerundEn(v: string): string {
  if (/ie$/.test(v)) return `${v.slice(0, -2)}ying`;
  if (/[^eoy]e$/.test(v) && v !== "be") return `${v.slice(0, -1)}ing`;
  return `${v}${DOUBLED.has(v) ? v.slice(-1) : ""}ing`;
}

export type EnTense = "present" | "past" | "future" | "conditional" | "presentPerfect" | "pastPerfect" | "presentContinuous" | "pastContinuous";
/** I, you, he/she/it, we, they. */
export function conjugateEn(v: string, tense: EnTense): string[] {
  const am = ["am", "are", "is", "are", "are"];
  const was = ["was", "were", "was", "were", "were"];
  switch (tense) {
    case "present":
      return v === "be" ? am : [v, v, thirdEn(v), v, v];
    case "past":
      return v === "be" ? was : Array<string>(5).fill(pastEn(v));
    case "future":
      return Array<string>(5).fill(`will ${v}`);
    case "conditional":
      return Array<string>(5).fill(`would ${v}`);
    case "presentPerfect":
      return ["have", "have", "has", "have", "have"].map((h) => `${h} ${participleEn(v)}`);
    case "pastPerfect":
      return Array<string>(5).fill(`had ${participleEn(v)}`);
    case "presentContinuous":
      return am.map((h) => `${h} ${gerundEn(v)}`);
    case "pastContinuous":
      return was.map((h) => `${h} ${gerundEn(v)}`);
  }
}
