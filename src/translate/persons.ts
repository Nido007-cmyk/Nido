/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * persons.ts: ¿habla de la misma gente la traducción?
 *
 * «Mi casero quiere que le pague» no puede volver como «que me pague» ni como
 * «que te pagues». Aquí no se analiza la frase: se mira qué personas se nombran
 * sin duda en cada lado (yo o nosotros, tú o usted, él o ella) y cuáles son
 * posibles. Si una está segura en un lado y es imposible en el otro, hay duda.
 *
 * El español y el portugués callan el sujeto y «su» vale para usted, él y ella:
 * por eso lo seguro y lo posible van aparte, y en lo ambiguo no se avisa.
 */
import type { TalkLang } from "./translate";

type Person = 1 | 2 | 3;

/** Con sus tildes: «él» no es «el», ni «pagué» es «pague». */
const spaced = (s: string): string => ` ${s.toLowerCase().normalize("NFC").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\bthank you\b/g, "thanks").trim()} `;
/** Palabras enteras, separadas por espacios. */
const any = (words: string): RegExp => new RegExp(` (?:${words}) `);

const SURE: Record<TalkLang, Record<Person, RegExp>> = {
  en: {
    1: any("i|im|ill|ive|me|my|mine|myself|we|were going|weve|well be|our|ours|ourselves|us"),
    2: any("you|your|yours|youre|youll|youve|youd|yourself"),
    3: any("he|him|his|hes|hell|she|her|hers|shes|shell|they|them|their|theyre|theyll|theyve"),
  },
  es: {
    1: any("yo|me|mí|mi|mis|mío|mía|míos|mías|conmigo|nosotros|nosotras|nos|nuestr[oa]s?|soy|estoy|voy|doy|tengo|vengo|pongo|hago|digo|salgo|traigo|puedo|quiero|debo|necesito|quisiera|vivo|creo|siento|entiendo|veo|vuelvo|conozco|sé|pago|ayudo|espero|busco|pido|fui|tuve|hice|dije|pude|quise|vine|puse|\\p{L}{2,}(?:aré|eré|iré)|(?!(?:mili|kilo|centi)?gramos |(?:últ|próx|máx|mín|pr|mism|legít)imos |extremos |ramos |tramos )\\p{L}{2,}(?:amos|emos|imos)|dámelo|(?!(?:con|a|re)?firme |(?:con|in|uni|de)?forme |(?:norme|enorme|duerme|alarme|merme|arme) )\\p{L}{2,}(?:rme|rnos|dme)".replace(/\\p\{L\}/g, "[a-zñáéíóúü]")),
    2: any("tú|tu|tus|te|ti|tuy[oa]s?|contigo|usted|ustedes|vos|tienes|quieres|puedes|debes|eres|estás|vas|has|necesitas|[a-zñáéíóúü]{2,}(?:aste|iste)"),
    3: any("él|ella|ellos|ellas"),
  },
  pt: {
    1: any("eu|me|mim|meus?|minhas?|comigo|nós|noss[oa]s?|conosco|a gente|sou|estou|tô|vou|dou|tenho|venho|ponho|faço|digo|saio|trago|posso|quero|devo|preciso|gostaria|moro|acho|sinto|entendo|vejo|volto|conheço|sei|pago|ajudo|espero|procuro|peço|fui|tive|fiz|disse a ele|pude|quis|vim|[a-zãõáéíóúâêôç]{2,}(?:arei|erei|irei|ei)|(?!(?:últ|próx|máx|mín|pr|legít)imos |extremos |ramos )[a-zãõáéíóúâêôç]{2,}(?:amos|emos|imos|ámos)"),
    2: any("você|vocês|te|ti|teus?|tuas?|contigo|o senhor|a senhora|os senhores|as senhoras"),
    3: any("ele|ela|eles|elas|del[ea]s?|nel[ea]s?"),
  },
};

/** Lo que podría ser esa persona aunque no se diga. Solo donde la lengua calla. */
const MAYBE: Record<TalkLang, Partial<Record<Person, RegExp>>> = {
  en: {
    // «It hurts a lot here» lo dice quien le duele.
    1: / it (?:really )?(?:hurts|burns|itches|stings) /,
    // «Take a seat»: a quien se manda es a «tú».
    2: /^ (?:please |dont |do not |never |and |if |ok |then )*(?!(?:i|we|he|she|they|it|the|a|an|my|his|her|our|their|this|that|there|who|what|where|when|how|why|is|are|was|were|does|did|do|has|have|can|will|no|yes)\b)[a-z]+ /,
  },
  es: {
    1: / (?:se|he|como|trabajo|hablo|tomo|llevo|llamo|uso|sigo|[a-zñáéíóúü]{2,}(?:o|é|í|aba|ía|ara|iera|era|ase|iese)|que (?:no |lo |la |le |se |los |las )*[a-zñáéíóúü]{2,}(?:e|a)) /,
    2: / (?:su|sus|le|les|lo|la|los|las|se|suy[oa]s?|[a-zñáéíóúü]+(?:s|e|a|le|lo|la|se)) /,
    3: / (?:su|sus|le|les|lo|la|los|las|se|suy[oa]s?|[a-zñáéíóúü]+(?:le|lo|la|les|los|las|n)) /,
  },
  pt: {
    1: / (?:trabalho|falo|tomo|levo|uso|sigo|[a-zãõáéíóúâêôç]{2,}(?:o|i|ava|ia|sse|rmos|ar|er|ir)|que (?:não |o |a |lhe |se )*[a-zãõáéíóúâêôç]{2,}(?:e|a)) /,
    2: / (?:seus?|suas?|lhes?|o|a|se|[a-zãõáéíóúâêôç]+(?:e|a|m)) /,
    3: / (?:seus?|suas?|lhes?|o|a|os|as|se|[a-zãõáéíóúâêôç]+(?:lo|la|m)) /,
  },
};

/** «su», «seu»: puede ser de usted, de él o de ella. */
const WHOSE: Partial<Record<TalkLang, RegExp>> = { es: / (?:su|sus|suy[oa]s?) /, pt: / (?:seus?|suas?) / };
/** Alguien de quien se habla: entonces «su» puede ser suyo y «his» o «her» está bien. */
const SOMEONE: Record<TalkLang, RegExp> = {
  es: / (?:mi|un|una|el|la|los|las|del|al) (?:hij|herman|espos|marid|mujer|padre|madre|mama|papa|abuel|ti[oa]s? |prim|sobrin|niñ|señor|dueñ|caser|jef|vecin|amig|doctor|médic|enferm|policía|paciente|bebé|novi|abogad|juez|cuñad|sueg|niet|compañer|muchach|chic|persona|hombre)/,
  en: / (?:my|a|an|the|our) (?:son|daughter|brother|sister|husband|wife|father|mother|mom|dad|grand|uncle|aunt|cousin|niece|nephew|kid|child|boy|girl|owner|landlord|boss|neighbor|friend|doctor|nurse|police|officer|patient|baby|lawyer|judge|man|woman|person)/,
  pt: / (?:meu|minha|um|uma|o|a|os|as|do|da|ao|à) (?:filh|irm|espos|marid|mulher|pai|mãe|avô|avó|ti[oa]s? |prim|sobrinh|crianç|menin|senhor|don[oa]|proprietári|chef|vizinh|amig|médic|enfermeir|polícia|paciente|bebê|namorad|advogad|juiz|cunhad|sogr|net|coleg|pessoa|homem)/,
};

/**
 * «Lleva cinco minutos convulsionando»: el verbo solo ya habla de otra persona.
 * Preguntando no vale, que «¿tiene fiebre?» casi siempre es a quien escucha.
 */
const LONE_VERB: Partial<Record<TalkLang, RegExp>> = {
  es: / (?:es|está|tiene|lleva|va|puede|quiere|dice|sabe|necesita|come|bebe|duerme|respira|habla|contesta|sangra|vomita|orina|camina|viene|vino|fue|era|estaba|tenía|tuvo|ha|había|[a-zñáéíóúü]{2,}ó) /,
  pt: / (?:é|está|tá|tem|vai|pode|quer|diz|sabe|precisa|come|bebe|dorme|respira|fala|responde|sangra|vomita|urina|anda|vem|veio|foi|era|estava|tinha|teve|[a-zãõáéíóúâêôç]{2,}(?:ou|eu|iu)) /,
};

export interface PersonCheck {
  /** Una persona segura en un lado no cabe en el otro. */
  changed: boolean;
  /** «Su» sin saber de quién, y la traducción ha elegido. */
  whose: boolean;
}

export function checkPersons(source: string, target: string, from: TalkLang, to: TalkLang): PersonCheck {
  const [s, t] = [spaced(source), spaced(target)];
  const asked = source.includes("?");
  const sure = (x: string, l: TalkLang, p: Person) => SURE[l][p].test(x);
  const may = (x: string, l: TalkLang, p: Person) => sure(x, l, p) || (MAYBE[l][p]?.test(x) ?? false) || (p === 3 && !asked && (LONE_VERB[l]?.test(x) ?? false));
  let changed = false;
  for (const p of [1, 2, 3] as const) {
    if (sure(s, from, p) && !may(t, to, p) && !(p === 3 && SOMEONE[to].test(t))) changed = true;
    if (sure(t, to, p) && !may(s, from, p) && !(p === 3 && SOMEONE[from].test(s))) changed = true;
  }
  const whose =
    !changed && to === "en" && (WHOSE[from]?.test(s) ?? false) && !sure(s, from, 3) && !SOMEONE[from].test(s) && / (?:his|her|hers|their|theirs) /.test(t);
  return { changed, whose };
}
