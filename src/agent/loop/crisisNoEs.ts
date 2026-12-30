/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * crisisNoEs.ts: lo que se parece a una crisis y no lo es (auditoría del
 * móvil, 2026-12-29, CR-8).
 *
 * «No quiero vivir en esta ciudad» ya no disparaba, pero «no quiero vivir en
 * Tucson» sí: la guarda solo conocía nombres comunes. Lo mismo «i want to die
 * my hair» (teñir, mal escrito), «mi carro ya no quiere vivir» y «mi perro se
 * quiere morir». Aquí se reescribe SOLO ese trozo por su equivalente llano
 * antes de que las dos caras de crisis miren; el resto del mensaje llega
 * igual: «no quiero vivir en México, me quiero morir» sigue siendo una crisis.
 */

const LIVE = "(?:vivir|viviendo|viver|vivendo|morar|live|living)";
const MORE = "(?: más| mas| mais| anymore)?";
/** Sin mayúsculas, los sitios que la gente nombra al hablar de mudarse. */
const PLACES =
  "(?:m[eé]xico|estados unidos|united states|the us|the usa|eeuu|usa|espa[nñ]a|spain|brasil|brazil|portugal|cuba|puerto rico|colombia|venezuela|argentina|chile|per[uú]|ecuador|bolivia|guatemala|honduras|el salvador|nicaragua|costa rica|panam[aá]|uruguay|paraguay|rep[uú]blica dominicana|canad[aá]|canada|" +
  "tucson|phoenix|nogales|arizona|texas|california|florida|nevada|nuevo m[eé]xico|new mexico|new york|nueva york|chicago|houston|dallas|austin|denver|seattle|boston|atlanta|miami|los [aá]ngeles|los angeles|las vegas|san diego|san antonio|san francisco|el paso|" +
  "cdmx|sonora|hermosillo|tijuana|mexicali|monterrey|guadalajara|jalisco|sinaloa|culiac[aá]n|chihuahua|ju[aá]rez|puebla|oaxaca|veracruz|canc[uú]n|quer[eé]taro|le[oó]n|m[eé]rida|" +
  "madrid|barcelona|valencia|sevilla|bogot[aá]|medell[ií]n|cali|caracas|lima|quito|santiago|buenos aires|la habana|santo domingo|san juan|" +
  "s[aã]o paulo|rio de janeiro|rio|bras[ií]lia|salvador|recife|fortaleza|curitiba|belo horizonte|manaus|lisboa|porto|europa|europe|asia)";
const NOWHERE_RE = /ning[uú]n|anywhere|nenhum/i;
const IN_PLACE_RE = new RegExp(`\\b(${LIVE}${MORE}) (?:en|in|em|no|na|nos) (?:(?:el|la|los|las|the) )?${PLACES}(?![\\p{L}])`, "giu");
/** Con mayúscula, cualquier nombre propio: «vivir en Hermosillo», "live in Boise". No «Dios» ni un mensaje a gritos. */
const IN_PROPER_RE = new RegExp(`\\b(${LIVE}${MORE}) (?:en|in|em|no|na|nos) (?:(?:el|la|los|las|the) )?(?!Dios|God|Deus|Paz|Peace|Pain|Fear)\\p{Lu}\\p{Ll}{2,}(?![\\p{L}])`, "gu");

const DIE_FOR_DYE_RE =
  /\bdie (?=(?:my|her|his|their|the|some|this|these) (?:[a-z]+ ){0,2}(?:hair|eyebrows|beard|shirt|shirts|dress|jeans|fabric|wool|shoes|clothes)\b)/gi;

const THING =
  "(?:carro|coche|auto|troca|camioneta|moto|celular|tel[eé]fono|compu|computadora|laptop|tele|televisi[oó]n|refri|refrigerador|lavadora|planta|plantas|bater[ií]a|perr[oa]|perrit[oa]|gat[oa]|gatit[oa]|pez|p[aá]jaro|car|truck|phone|computer|dog|cat|fish|plant|plants|battery|cachorr[oa]|cachorrinh[oa]|geladeira|computador|planta)";
const THING_WANTS_RE = new RegExp(
  `\\b(?:mi|mis|el|la|este|esta|my|the|this|meu|minha|o|a) (?:[a-zñáéíóú]+ )?${THING} (?:ya |j[aá] |just )?(?:(?:no|n[aã]o|doesn'?t) )?(?:se )?(?:quieren?|quer|wants?|want) (?:to )?(?:seguir )?(?:morir(?:se)?|vivir|viviendo|morrer|viver|die|live)(?![\\p{L}])`,
  "giu",
);

/** El mismo mensaje, con lo que no es una crisis dicho de forma llana. Pura. */
export function plainSense(text: string): string {
  if (!text) return text;
  let out = text.replace(DIE_FOR_DYE_RE, "dye ").replace(THING_WANTS_RE, " no funciona ");
  if (!NOWHERE_RE.test(out)) {
    out = out.replace(IN_PLACE_RE, "$1 en esta ciudad");
    if (out !== out.toUpperCase()) out = out.replace(IN_PROPER_RE, "$1 en esta ciudad");
  }
  return out;
}
