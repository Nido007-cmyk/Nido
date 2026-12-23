/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * factAttribute.ts — N-02: clave de entidad por patrones de atributo.
 *
 * El dedup por Jaccard sobre el texto entero no ve los duplicados
 * entre idiomas («vivo en Madrid» contra «I live in Berlin now» mide
 * 0,00–0,25: conviven todos, incluido el contradictorio). Sin modelo,
 * la única vía determinista honesta es esta: si dos textos instancian
 * el MISMO marco de atributo cerrado (residencia, cumpleaños, nombre,
 * favorito…) con valores comparables, hablan de lo mismo. Fuera de
 * los marcos, la vía no opina (null) y los hechos conviven como hoy:
 * la vía es monótona — resuelve un conjunto cerrado medido y no puede
 * perder ningún hecho que hoy se guarde.
 *
 * Marcos cerrados, trilingües, espejo de los que extractImplicitFact
 * ya probó en rememberRouter.ts. La clave de los multivaluados lleva
 * el discriminante DENTRO (allergy:nueces ≠ allergy:polen;
 * diet:vegetariano ≠ diet:vegano): nunca se pisan entre sí. En los de
 * valor único (singleValued), misma clave con valor distinto es una
 * corrección y gana lo nuevo — la doctrina de mergeFactContent.
 *
 * Firma del valor: si el valor es una fecha, su ISO vía extractDateISO
 * (la fecha es la misma en los tres idiomas sin diccionario). Si no,
 * tokens plegados sin artículos ni rellenos temporales, con el
 * mini-léxico de colores donde el idioma cambia la palabra. Dos
 * firmas son el mismo valor si son iguales o una contiene a la otra
 * por tokens («Rocky» y «Rocky y es café» son el mismo hecho
 * extendido, no una contradicción).
 *
 * Límites declarados (conviven, como hoy): frases compuestas con dos
 * atributos, residencia de terceros sin marco posesivo, sustantivos
 * de favorito fuera de la clave plegada («plato» contra «dish» no se
 * resuelve: la clave lleva el sustantivo plegado, sin léxico), y
 * sustancias de alergia entre idiomas (la clave lleva la sustancia
 * plegada, sin diccionario: nueces ≠ nuts).
 */

import { extractDateISO } from "../loop/rememberRouter";

export interface FactAttribute {
  /** Clave de atributo: «residence», «birthday:rel:mama», «allergy:nueces»… */
  key: string;
  /** Firma del valor: «date:2027-03-15» o tokens plegados unidos por espacios. */
  value: string;
  /** true si el atributo admite un solo valor vigente (corrección = gana lo nuevo). */
  singleValued: boolean;
}

const fold = (s: string): string =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** Muletillas de arranque, espejo de IMPLICIT_LEAD_RE (rememberRouter)
 *  más las temporales que la preparación nombra («agora moro em…»). */
const LEAD_FILLER_RE =
  // Porte de la cura de NIDO PC (segunda auditoría de Claude a PC,
  // F-11; medido de nuevo en la n.º 3): el ORDEN de la familia «ah»
  // manda. La alternancia prueba en orden y «ah» ganaba a «ahora»,
  // pelando «ahora vivo en Sevilla» a «ora vivo en Sevilla», que
  // ningún marco casa. Las formas largas van delante de la corta.
  /^(?:(?:por\s+cierto|a\s+prop[oó]sito|oye|ahora|ah[,!]?\s+e|ah|bueno|tambi[eé]n|btw|by\s+the\s+way|also|oh|ali[aá]s|por\s+falar\s+nisso|tamb[eé]m|agora|now)[,.!:]?\s*)+/i;

/** Palabras que no firman un valor: artículos, copulas y rellenos temporales. */
const SIG_STOP = new Set([
  "el", "la", "los", "las", "un", "una", "unos", "unas", "the", "a", "an",
  "o", "os", "as", "um", "uma", "de", "del", "do", "da", "es", "is", "e",
  "ahora", "now", "agora", "desde", "since", "hoje", "today",
  "actualmente", "currently",
]);

/** Mini-léxico de colores (el idioma cambia la palabra; la firma es el es). */
const COLOR_CANON: Record<string, string> = {
  azul: "azul", blue: "azul",
  rojo: "rojo", red: "rojo", vermelho: "rojo",
  verde: "verde", green: "verde",
  amarillo: "amarillo", yellow: "amarillo", amarelo: "amarillo",
  negro: "negro", black: "negro", preto: "negro",
  blanco: "blanco", white: "blanco", branco: "blanco",
  rosa: "rosa", pink: "rosa",
  morado: "morado", purple: "morado", roxo: "morado",
  naranja: "naranja", orange: "naranja", laranja: "naranja",
  gris: "gris", gray: "gris", grey: "gris", cinza: "gris",
  marron: "marron", brown: "marron", marrom: "marron",
};

function valueTokens(raw: string): string[] {
  return fold(raw)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0 && !SIG_STOP.has(w))
    .map((w) => COLOR_CANON[w] ?? w);
}

function signature(raw: string): string {
  return valueTokens(raw).join(" ");
}

/** ¿Dos firmas hablan del mismo valor? Igualdad, o contención por tokens. */
export function attributeValuesMatch(a: FactAttribute, b: FactAttribute): boolean {
  if (a.value.startsWith("date:") || b.value.startsWith("date:")) return a.value === b.value;
  const ta = new Set(a.value.split(" ").filter(Boolean));
  const tb = new Set(b.value.split(" ").filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return a.value === b.value;
  const [small, big] = ta.size <= tb.size ? [ta, tb] : [tb, ta];
  for (const t of small) if (!big.has(t)) return false;
  return true;
}

/** Parentescos canonizados (formas plegadas), espejo reducido de REL_GROUPS. */
const REL_CANON: Record<string, string> = {
  mama: "mama", madre: "mama", mom: "mama", mother: "mama", mae: "mama",
  papa: "papa", padre: "papa", dad: "papa", father: "papa", pai: "papa",
  hermano: "hermano", brother: "hermano", irmao: "hermano",
  hermana: "hermana", sister: "hermana", irma: "hermana",
  hijo: "hijo", son: "hijo", filho: "hijo",
  hija: "hija", daughter: "hija", filha: "hija",
  esposo: "esposo", marido: "esposo", husband: "esposo",
  esposa: "esposa", wife: "esposa",
  abuelo: "abuelo", grandfather: "abuelo",
  abuela: "abuela", grandmother: "abuela",
  tio: "tio", uncle: "tio", tia: "tia", aunt: "tia",
  nieto: "nieto", grandson: "nieto", neto: "nieto",
  nieta: "nieta", granddaughter: "nieta", neta: "nieta",
  sobrino: "sobrino", nephew: "sobrino", sobrinho: "sobrino",
  sobrina: "sobrina", niece: "sobrina", sobrinha: "sobrina",
  primo: "primo", cousin: "primo", prima: "prima",
  amigo: "amigo", friend: "amigo", amiga: "amiga",
};

function canonRelToken(raw: string): string {
  const t = fold(raw).split(/[^a-z0-9]+/).filter(Boolean)[0] ?? "";
  return REL_CANON[t] ?? t;
}

/** Sustantivos curados → sustantivo canónico de la clave (espejo de extractImplicitFact). */
const NOUN_CANON: Record<string, string> = {
  coche: "car", carro: "car", auto: "car", car: "car",
  telefono: "phone", celular: "phone", phone: "phone", telefone: "phone",
  banco: "bank", bank: "bank",
  correo: "email", email: "email", correio: "email",
  direccion: "address", address: "address", endereco: "address",
  equipo: "team", team: "team", time: "team",
  perro: "dog", dog: "dog", cachorro: "dog",
  gato: "cat", cat: "cat",
  mascota: "pet", pet: "pet",
  ciudad: "city", city: "city", cidade: "city",
  pueblo: "town",
  trabajo: "job", job: "job", trabalho: "job",
};

const DIET_CANON: Record<string, string> = {
  vegetariano: "vegetariano", vegetariana: "vegetariano", vegetarian: "vegetariano",
  vegano: "vegano", vegana: "vegano", vegan: "vegano",
  pescetariano: "pescetariano", pescetariana: "pescetariano", pescatarian: "pescetariano",
  celiaco: "celiaco", celiaca: "celiaco", celiac: "celiaco",
};

/** Conjunciones y verbos que delatan una frase compuesta (fallo seguro: sin clave). */
const COMPOUND_TOKENS = new Set([
  "y", "e", "and", "mas", "pero", "but",
  "trabajo", "trabaja", "work", "works", "vive", "lives", "estudia",
]);

const ALLERGY_RES: RegExp[] = [
  /^soy alergic[oa] a(?:l| la| los| las)?\s+(.+)$/,
  /^tengo alergia a(?:l| la| los| las)?\s+(.+)$/,
  /^i(?:'m| am) allergic to\s+(.+)$/,
  /^sou alergic[oa] (?:a|ao|aos|as)\s+(.+)$/,
  /^tenho alergia (?:a|ao|aos|as)\s+(.+)$/,
];

/** La firma de un cumpleaños: la fecha ISO si el texto la trae; si no, tokens. */
function birthdayValue(original: string, folded: string, lang: "es" | "en", frameWords: string[]): string {
  const iso = extractDateISO(original, lang);
  if (iso) return `date:${iso.slice(0, 10)}`;
  const skip = new Set([...SIG_STOP, ...frameWords]);
  const tokens = folded
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0 && !skip.has(w));
  return tokens.join(" ");
}

/**
 * Extrae la clave de atributo de un hecho, o null si el texto no
 * instancia ningún marco cerrado. Pura y determinista.
 */
export function factAttribute(text: string): FactAttribute | null {
  const original = (text ?? "").trim().replace(/(?<![.!])[.!]+$/, "");
  let f = fold(original.replace(LEAD_FILLER_RE, "")).trim();
  if (!f) return null;

  // — Lote 0.1.132 (auditoría n.º 2, A-3): la corrección con
  //   negación se reescribe a su forma afirmativa antes de
  //   firmar. «Mi perro ya no se llama Rex, se llama Toby»
  //   no instanciaba ningún marco (el de mascota va anclado a
  //   «se llama» a secas), así que la fila quedaba SIN clave
  //   con la frase negada entera por contenido, y la
  //   corrección siguiente con un valor nuevo ya no la
  //   cazaba: el contexto acababa afirmando dos nombres. La
  //   reescritura deja el hecho en la forma que los marcos ya
  //   firman, con el valor nuevo: la fila vuelve a tener
  //   clave y cualquier corrección posterior la dirime por
  //   atributo, como manda la doctrina de «gana lo último».
  const corrEs = /^(.+?) ya no se llama\s+.+?,\s*se llama\s+(.+)$/.exec(f);
  if (corrEs) f = `${corrEs[1]} se llama ${corrEs[2]}`;
  const corrPt = /^(.+?) ja nao se chama\s+.+?,\s*(?:se chama|chama-se)\s+(.+)$/.exec(f);
  if (corrPt) f = `${corrPt[1]} se chama ${corrPt[2]}`;
  const corrEn = /^(.+?) (?:isn't|is not) called\s+.+?\s+anymore,\s*(?:he|she|it)'s called\s+(.+)$/.exec(f);
  if (corrEn) f = `${corrEn[1]} is called ${corrEn[2]}`;

  // — Alergias: la sustancia va EN la clave; cada sustancia es su hecho.
  for (const re of ALLERGY_RES) {
    const m = re.exec(f);
    if (m) {
      const substance = m[1]
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 0 && !SIG_STOP.has(w))
        .join(" ");
      if (!substance || substance === "nada" || substance === "nothing") return null;
      return { key: `allergy:${substance}`, value: substance, singleValued: false };
    }
  }

  // — Dietas con identidad propia: cada dieta es su clave.
  const diet =
    /^soy (vegetarian[oa]|vegan[oa]|pescetarian[oa]|celiac[oa])\b/.exec(f) ??
    /^i(?:'m| am) (?:a )?(vegetarian|vegan|pescatarian|celiac)\b/.exec(f) ??
    /^sou (vegetarian[oa]|vegan[oa]|pescetarian[oa]|celiac[oa])\b/.exec(f);
  if (diet) {
    const canon = DIET_CANON[diet[1]];
    if (canon) return { key: `diet:${canon}`, value: canon, singleValued: false };
  }

  // — Lote 0.1.132 (auditoría n.º 2, A-4): conteo de hijos y
  //   estado civil, espejo de las filas que DIET_ALLERGY_RES
  //   ya captura en rememberRouter. Se capturaban solos y no
  //   firmaban nada: la corrección afirmativa («tengo dos
  //   hijos» → «tengo tres hijos», «estoy casado» → «estoy
  //   divorciado») dejaba las dos filas servidas. El valor
  //   del conteo se canoniza a dígito (palabra de número en
  //   los tres idiomas) para que «dos» y «2» firmen igual;
  //   el del estado, a su forma canónica única.
  const NUM_CANON: Record<string, string> = {
    un: "1", una: "1", uno: "1", um: "1", uma: "1", a: "1", an: "1", one: "1",
    dos: "2", dois: "2", duas: "2", two: "2",
    tres: "3", three: "3",
    cuatro: "4", quatro: "4", four: "4",
    cinco: "5", five: "5",
  };
  const childCount =
    /^tengo (un|una|uno|dos|tres|cuatro|cinco|\d+) hij[oa]s?$/.exec(f) ??
    /^i have (a|an|one|two|three|four|five|\d+) (?:kids?|children)$/.exec(f) ??
    /^(?:eu )?tenho (um|uma|dois|duas|tres|quatro|cinco|\d+) filh[oa]s?$/.exec(f);
  if (childCount) {
    return { key: "count:hijos", value: NUM_CANON[childCount[1]] ?? childCount[1], singleValued: true };
  }
  const MARITAL_CANON: Record<string, string> = {
    casado: "casado", casada: "casado", married: "casado",
    soltero: "soltero", soltera: "soltero", solteiro: "soltero", solteira: "soltero", single: "soltero",
    divorciado: "divorciado", divorciada: "divorciado", divorced: "divorciado",
    viudo: "viudo", viuda: "viudo", viuvo: "viudo", viuva: "viudo", widowed: "viudo",
    comprometido: "comprometido", comprometida: "comprometido", engaged: "comprometido",
  };
  const marital =
    /^(?:estoy|soy) (casad[oa]|solter[oa]|divorciad[oa]|viud[oa]|comprometid[oa])$/.exec(f) ??
    /^i(?:'m| am) (married|single|divorced|widowed|engaged)$/.exec(f) ??
    /^(?:eu )?(?:sou|estou) (casad[oa]|solteir[oa]|divorciad[oa]|viuv[oa]|comprometid[oa])$/.exec(f);
  if (marital) {
    const v = MARITAL_CANON[marital[1]];
    if (v) return { key: "marital:self", value: v, singleValued: true };
  }

  // — Cumpleaños de una relación: «el cumpleaños de mi mamá…»,
  //   «o aniversário da minha mãe…» (el pt real dice da|do, no solo de),
  //   «my mom's birthday…», «the birthday of my…».
  const bdayRelEsPt = /^(?:el|la|o|a) (?:cumpleanos|aniversario) (?:de|da|do)\s+(.+)$/.exec(f);
  const bdayRelEn = /^my\s+(.+?)'s (?:birthday|anniversary)\b/.exec(f) ?? /^the (?:birthday|anniversary) of my\s+(\w+)/.exec(f);
  if (bdayRelEsPt || bdayRelEn) {
    const rest = (bdayRelEsPt ? bdayRelEsPt[1] : bdayRelEn![1])
      .replace(/^(?:mi|my|meu|minha|el|la|o|a)\s+/, "");
    const rel = canonRelToken(rest);
    if (!rel) return null;
    return {
      key: `birthday:rel:${rel}`,
      value: birthdayValue(original, f, bdayRelEn ? "en" : "es", ["cumpleanos", "aniversario", "birthday", "anniversary", rel]),
      singleValued: true,
    };
  }

  // — Cumpleaños propio. Lote 0.1.132 (A-7): el artículo PT
  //   opcional («o meu aniversário é…»), la misma admisión de
  //   la partida 4 del acumulado en los demás marcos.
  if (/^(?:(?:o|a) )?(?:mi|my|meu|minha) (?:cumpleanos|aniversario|birthday)\b/.test(f)) {
    return {
      key: "birthday:self",
      value: birthdayValue(original, f, /^my/.test(f) ? "en" : "es", ["cumpleanos", "aniversario", "birthday"]),
      singleValued: true,
    };
  }

  // — Nombre de mascota por especie. Lote 0.1.132 (partidas
  //   3 y 4 del acumulado): la pierna PT admite el artículo
  //   («o meu…»), la énclise («chama-se») y «cão», las tres
  //   causas medidas de que «o meu cão chama-se Toby» no
  //   firmara nada (la normalización de énclise de L-30 vive
  //   en normalizeFactText y no llega a esta capa).
  const pet =
    /^mi (perro|perra|gato|gata) se llama\s+(.+)$/.exec(f) ??
    // Barrido 0.1.132: el posesivo va PEGADO («my dog's name
    // is…»); la forma anterior pedía un espacio antes de «'s»
    // que el texto real no trae y la alternativa era código
    // muerto. Con apóstrofo recto y tipográfico.
    /^my (dog|cat)(?: (?:is called|is named)|['’]s name is)\s+(.+)$/.exec(f) ??
    /^(?:(?:o|a) )?(?:meu|minha) (cachorro|cachorra|cao|gato|gata) (?:se chama|chama-se)\s+(.+)$/.exec(f);
  if (pet) {
    const species = pet[1].startsWith("per") || pet[1] === "dog" || pet[1].startsWith("cachorr") || pet[1] === "cao" ? "perro" : "gato";
    const name = valueTokens(pet[2]).slice(0, 3).join(" ");
    if (!name) return null;
    return { key: `name:pet:${species}`, value: name, singleValued: true };
  }

  // — Nombre propio. Lote 0.1.132 (A-8): la énclise PT
  //   («chamo-me») entra en la lista, como en la mascota.
  const selfName =
    /^me llamo\s+(.+)$/.exec(f) ??
    /^mi nombre es\s+(.+)$/.exec(f) ??
    /^my name is\s+(.+)$/.exec(f) ??
    /^me chamo\s+(.+)$/.exec(f) ??
    /^chamo-me\s+(.+)$/.exec(f) ??
    /^meu nome e\s+(.+)$/.exec(f);
  if (selfName) {
    const name = valueTokens(selfName[1]).slice(0, 3).join(" ");
    if (!name) return null;
    return { key: "name:self", value: name, singleValued: true };
  }

  // — Lote 0.1.132 (auditoría n.º 2, A-1/S-1): nombre de una
  //   relación de VALOR ÚNICO (el cónyuge). No existía marco
  //   de nombre de relación: la corrección («mi esposa se
  //   llama Ana» → «…María») no firmaba y las dos filas se
  //   servían juntas, en hechos y en fichas. Solo cónyuge:
  //   hermano e hijo admiten varios en la vida real y su
  //   convivencia puede ser correcta (la ambigüedad legítima
  //   que la auditoría acotó); esas relaciones quedan fuera
  //   a propósito. La clave lleva el canon de REL_CANON.
  const relName =
    /^mi (esposa|esposo|marido) se llama\s+(.+)$/.exec(f) ??
    // Barrido 0.1.132: el posesivo pegado, como en la mascota,
    // y la construcción «el nombre de…» / «o nome de…», que no
    // tenía marco en es ni en pt.
    /^my (wife|husband)(?: (?:is called|is named)|['’]s name is)\s+(.+)$/.exec(f) ??
    /^el nombre de mi (esposa|esposo|marido) es\s+(.+)$/.exec(f) ??
    /^(?:(?:o|a) )?(?:meu|minha) (marido|esposa) (?:se chama|chama-se)\s+(.+)$/.exec(f) ??
    /^o nome d(?:a|o) (?:meu|minha) (marido|esposa) e\s+(.+)$/.exec(f);
  if (relName) {
    const rel = REL_CANON[relName[1]] ?? relName[1];
    const name = valueTokens(relName[2]).slice(0, 3).join(" ");
    if (!name) return null;
    return { key: `name:rel:${rel}`, value: name, singleValued: true };
  }

  // — Residencia (solo primera persona). El valor con conjunción o
  //   verbo, o de más de 5 tokens, es frase compuesta: sin clave.
  // Los nombres que, tras «vivo en / i live in / moro em», dicen un
  // estado o una situación y no un lugar (F-09 de la auditoría n.º 3
  // de Claude a NIDO PC, compartido con el móvil).
  const RESIDENCE_ARTICLES = new Set(["el", "la", "los", "las", "un", "una", "the", "a", "an", "o", "os", "as", "um", "uma", "constant", "constante", "permanente", "permanent"]);
  const RESIDENCE_NOT_PLACE = new Set([
    "paz", "tension", "estres", "ansiedad", "miedo", "calma", "armonia", "guerra", "alerta", "angustia", "soledad", "pobreza", "negacion", "crisis", "panico", "duda", "incertidumbre",
    "peace", "tension", "stress", "anxiety", "fear", "calm", "harmony", "war", "denial", "poverty", "loneliness", "panic", "doubt", "uncertainty",
    "paz", "tensao", "estresse", "ansiedade", "medo", "harmonia", "solidao", "pobreza", "negacao", "panico", "duvida", "incerteza",
  ]);
  // «la calle» sola es no tener casa; «la calle Mayor» es una
  // dirección y sí firma.
  const RESIDENCE_STREET = new Set(["calle", "street", "streets", "rua"]);
  const home =
    /^(?:yo )?vivo en\s+(.+)$/.exec(f) ??
    /^i live in\s+(.+)$/.exec(f) ??
    // Porte de NIDO PC: «moro no/na» («moro no Porto», «moro na
    // Bahia»), la contracción que el PT real usa con muchas ciudades.
    /^(?:eu )?moro (?:em|no|na)\s+(.+)$/.exec(f) ??
    // Lote 0.1.132 (A-2): la mudanza, la forma natural de
    // corregir una residencia, con la misma clave y la misma
    // guarda de frase compuesta de abajo.
    /^me mude a\s+(.+)$/.exec(f) ??
    /^me he mudado a\s+(.+)$/.exec(f) ??
    /^i moved to\s+(.+)$/.exec(f) ??
    // Porte de NIDO PC (segunda auditoría de Claude a PC, F-11): la
    // otra forma natural de la mudanza en inglés.
    /^i relocated to\s+(.+)$/.exec(f) ??
    /^mudei(?:-me)? para\s+(.+)$/.exec(f);
  if (home) {
    const rawTokens = home[1].split(/[^a-z0-9]+/).filter(Boolean);
    if (rawTokens.length > 5 || rawTokens.some((w) => COMPOUND_TOKENS.has(w))) return null;
    // Auditoría n.º 3 de Claude a NIDO PC (F-09, compartido con el
    // móvil): «vivo en paz», «vivo
    // en tensión», «vivo en un estrés constante» o «vivo en la
    // calle» no dicen una ciudad: son un estado o una situación,
    // y con valor único desplazaban la residencia real. Si la
    // cabeza del valor (tras el artículo) es uno de esos nombres,
    // no hay clave; el hecho se guarda igual, sin firmar.
    const head = rawTokens.find((w) => !RESIDENCE_ARTICLES.has(w));
    if (head && RESIDENCE_NOT_PLACE.has(head)) return null;
    const content = rawTokens.filter((w) => !RESIDENCE_ARTICLES.has(w));
    if (content.length === 1 && RESIDENCE_STREET.has(content[0])) return null;
    const value = signature(home[1]);
    if (!value) return null;
    return { key: "residence", value, singleValued: true };
  }

  // — Lugar de trabajo (valor corto, como el extractor implícito).
  //   Lote 0.1.132 (A-5): «trabajo de» entra como en el
  //   extractor, que ya lo captura («trabajo de médico» se
  //   guardaba y no firmaba: el par de profesiones convivía).
  const job =
    /^trabajo en\s+(.+)$/.exec(f) ??
    /^trabajo de\s+(.+)$/.exec(f) ??
    /^i work at\s+(.+)$/.exec(f) ??
    /^trabalho em\s+(.+)$/.exec(f);
  if (job) {
    if (valueTokens(job[1]).length > 4) return null;
    const value = signature(job[1]);
    if (!value) return null;
    return { key: "work", value, singleValued: true };
  }

  // — Sustantivo curado: «mi coche es un…», «my car is a…», «meu carro é um…».
  const noun =
    /^mi (coche|carro|auto|telefono|celular|banco|correo|direccion|equipo|perro|gato|mascota|ciudad|pueblo|trabajo) (?:es|se llama)\s+(.+)$/.exec(f) ??
    /^my (car|phone|bank|email|address|dog|cat|team|city|job) is\s+(.+)$/.exec(f) ??
    /^(?:(?:o|a) )?(?:meu|minha) (carro|telefone|celular|banco|correio|endereco|time|cachorro|gato|cidade|trabalho) (?:e|se chama|chama-se)\s+(.+)$/.exec(f);
  if (noun) {
    const canon = NOUN_CANON[noun[1]];
    const value = signature(noun[2]);
    if (!canon || !value) return null;
    return { key: `noun:${canon}`, value, singleValued: true };
  }

  // — Lote 0.1.132 (auditoría n.º 2, A-10): la dosis vigente
  //   de una medicación. «Tomo metformina 500 mg» → «tomo
  //   metformina 850 mg» no firmaba nada y las dos dosis se
  //   servían juntas. La clave lleva la sustancia plegada y
  //   SOLO firma con dosis explícita (cifra + unidad de dosis
  //   o de comprimidos): sin dosis no hay clave, y la
  //   convivencia de fármacos distintos queda como hoy
  //   (puede ser polimedicación legítima, sospecha S-A2).
  const med =
    /^tomo\s+(.+?)\s+(\d+(?:[.,]\d+)?)\s*(mg|ml|mcg|g|comprimidos?|tabletas?|capsulas?)$/.exec(f) ??
    /^i take\s+(.+?)\s+(\d+(?:[.,]\d+)?)\s*(mg|ml|mcg|g|tablets?|capsules?|pills?)$/.exec(f);
  if (med) {
    const substance = valueTokens(med[1]).join(" ");
    if (substance && substance.split(" ").length <= 3) {
      const unit = med[3].replace(/s$/, "");
      return { key: `med:${substance}`, value: `${med[2].replace(",", ".")} ${unit}`, singleValued: true };
    }
  }

  // — Favorito por sustantivo: la clave lleva el sustantivo plegado
  //   (sin léxico entre idiomas: «plato» y «dish» no se resuelven);
  //   el valor sí usa el mini-léxico de colores.
  //   Lote 0.1.132 (A-9): la grafía británica («favourite»)
  //   entra en la pierna EN y «colour» se canoniza a «color»
  //   al firmar la clave — sin la canonización, la clave
  //   favorite:colour no casaba con favorite:color y el par
  //   entre grafías seguía conviviendo. La pierna PT admite
  //   el artículo opcional, como los demás marcos.
  const fav =
    /^mi (\w+) favorit[oa] es\s+(.+)$/.exec(f) ??
    /^my favou?rite (\w+) is\s+(.+)$/.exec(f) ??
    /^(?:(?:o|a) )?(?:meu|minha) (\w+) favorit[oa] e\s+(.+)$/.exec(f);
  if (fav) {
    const value = signature(fav[2]);
    if (!value) return null;
    const favNoun = fav[1] === "colour" ? "color" : fav[1];
    return { key: `favorite:${favNoun}`, value, singleValued: true };
  }

  return null;
}
