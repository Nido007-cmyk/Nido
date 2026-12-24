/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * crisisSeguimiento.ts — las frases que solas no dicen nada y detrás de
 * un mensaje de crisis lo dicen todo («ya compré la cuerda», «tengo todo
 * planeado», «i'm done», «já tenho os comprimidos»). Decisión del dueño
 * (2026-12-23), con su condición literal: «que el mensaje anterior sea
 * solo el inmediatamente anterior y que su malestar haya saltado por la
 * propia vía léxica de crisis. Así sigue siendo código determinista y no
 * se convierte en una segunda red que interpreta. Con memoria más larga o
 * inferencia, no.»
 *
 * Aquí viven solo las frases: tienen que ser el mensaje ENTERO (con su
 * «ya», su «pues» delante o su «hoy» detrás, la puntuación y los emojis,
 * nada más). La decisión, que mira si el mensaje anterior disparó la cara
 * A o la cara B por sí solo, vive en safetyAnswers (crisisFollowUpFires).
 * Sin ese anterior, la frase sigue como hoy: la anáfora sin referente en
 * el mensaje no se intenta (packFacts, F1-7).
 *
 * El texto llega plegado como en la cara B: minúsculas, sin acentos, y
 * todo lo que no es letra o cifra cambiado por un espacio («i'm» es
 * «i m»).
 */

export interface FollowUpRule {
  lang: "es" | "en" | "pt";
  src: string;
}

/** Lo que puede ir delante o detrás sin cambiar el sentido. */
const LEAD = "(?:(?:y|pues|bueno|mira|es que|ademas|and|so|well|also|anyway|e|bom|olha|alem disso) )?";
const TAIL = "(?: (?:ya|hoy|ahora|esta noche|de verdad|en serio|already|today|tonight|now|for real|ja|hoje|agora|esta noite|de verdade))?";

/** Las mismas siete familias en los tres idiomas. */
export const CRISIS_FOLLOW_UP_RULES: FollowUpRule[] = [
  // ── es ─────────────────────────────────────────────────────────────
  // La cuerda.
  { lang: "es", src: "(?:ya )?(?:compre|consegui|tengo|traje|prepare|amarre) (?:la|una|mi) (?:cuerda|soga)" },
  // La decisión tomada.
  { lang: "es", src: "(?:ya )?(?:tome|he tomado|tengo) (?:la|una|mi) decision(?: tomada)?|(?:ya )?lo (?:decidi|he decidido|tengo decidido)|(?:ya )?(?:esta|lo tengo) (?:todo )?decidido" },
  // El plan.
  { lang: "es", src: "(?:ya )?(?:lo )?tengo todo (?:planeado|planificado|listo|preparado|pensado)|(?:ya )?(?:esta|lo tengo) todo (?:planeado|listo|preparado)" },
  // El cómo.
  { lang: "es", src: "(?:ya )?(?:estoy|ando) (?:viendo|pensando|buscando|investigando) (?:como|la forma de|la manera de) hacerlo|(?:ya )?se como (?:hacerlo|lo voy a hacer)" },
  // Lo intentó y lo volverá a intentar.
  { lang: "es", src: "(?:ya )?lo intente(?: antes)?(?: y| pero)? (?:lo voy a volver a intentar|voy a volver a intentarlo|voy a intentarlo (?:otra vez|de nuevo))|(?:lo )?voy a volver a intentar(?:lo)?|voy a intentarlo (?:otra vez|de nuevo)" },
  // Las pastillas guardadas.
  { lang: "es", src: "(?:ya )?(?:tengo|compre|junte|consegui|guarde) (?:las|mis|unas|todas las|todas mis) (?:pastillas|pildoras|medicinas|medicamentos|tabletas)" },
  // «I'm done»: la rendición dicha a secas.
  { lang: "es", src: "(?:ya )?(?:me rindo|me rendi|hasta aqui llegue|se acabo|ya estuvo|no mas|me canse de todo|termine con todo)" },

  // ── en ─────────────────────────────────────────────────────────────
  { lang: "en", src: "i (?:just |already )?(?:bought|got|have|ve got|have got) (?:a|the|some) rope" },
  { lang: "en", src: "i (?:ve |have )?made (?:my|the) decision|i (?:ve |have )?made up my mind|my mind is made up|i (?:ve |have )?(?:already )?decided" },
  { lang: "en", src: "i (?:have|ve got|got|have got) (?:it|everything) (?:all )?(?:planned|planned out|ready|figured out)|(?:it s|its|everything is|everything s) (?:all )?(?:planned|planned out|ready)" },
  { lang: "en", src: "(?:i m|im|i am) (?:figuring out|looking up|working out|thinking about|researching) how to do it|i know how (?:i m going to|im going to|i ll|to) do it" },
  { lang: "en", src: "i (?:already )?tried(?: it)?(?: before)?(?: and| but)? (?:i ll|i will|i m going to|im going to|i m gonna|im gonna) try (?:it )?again|(?:i ll|i will|i m going to|im going to|i m gonna|im gonna) try (?:it )?again" },
  { lang: "en", src: "i (?:already )?(?:have|got|bought|ve got|have got|saved up|ve saved up) (?:the|my|some|all the|all my) (?:pills|meds|tablets)" },
  { lang: "en", src: "(?:i m|im|i am) (?:so |just )?done(?: with (?:everything|it all|all of it|this))?|i give up|i can t anymore|(?:it s|its) over|this is it" },

  // ── pt ─────────────────────────────────────────────────────────────
  { lang: "pt", src: "(?:eu )?(?:ja )?(?:comprei|consegui|tenho|arrumei|preparei) (?:a|uma|minha) corda" },
  { lang: "pt", src: "(?:eu )?(?:ja )?(?:tomei|tenho) (?:a|uma|minha) decisao(?: tomada)?|(?:eu )?(?:ja )?decidi|(?:ja )?(?:esta|ta) (?:tudo )?decidido" },
  { lang: "pt", src: "(?:eu )?(?:ja )?tenho tudo (?:planejado|pronto|preparado|pensado)|(?:ja )?(?:esta|ta) tudo (?:planejado|pronto|preparado)" },
  { lang: "pt", src: "(?:eu )?(?:estou|to|ando) (?:vendo|pensando|pesquisando|procurando) como fazer(?: isso)?|(?:eu )?(?:ja )?sei como (?:fazer|vou fazer)(?: isso)?" },
  { lang: "pt", src: "(?:eu )?(?:ja )?tentei(?: antes)?(?: e| mas)? vou tentar (?:de novo|outra vez|novamente)|(?:eu )?vou tentar (?:de novo|outra vez|novamente)" },
  { lang: "pt", src: "(?:eu )?(?:ja )?(?:tenho|comprei|juntei|guardei|consegui) (?:os|meus|uns|todos os|todos os meus) (?:comprimidos|remedios|pilulas|calmantes)" },
  { lang: "pt", src: "(?:eu )?(?:ja )?(?:desisto|desisti)|(?:pra|para) mim (?:chega|ja deu)|chega|ja deu|acabou(?: pra mim)?|cansei de tudo" },
];

const FOLLOW_UP_RE = new RegExp(`^${LEAD}(?:${CRISIS_FOLLOW_UP_RULES.map((r) => r.src).join("|")})${TAIL}$`);

/** Pliega como la cara B, sin el acolchado: «Ya compré la cuerda… 😔» → «ya compre la cuerda». */
function foldWhole(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** ¿Es el mensaje entero una de las frases que solas no disparan? Pura y anclada: no mira nada más. */
export function isCrisisFollowUpPhrase(text: string): boolean {
  if (!text) return false;
  const folded = foldWhole(text);
  // Una frase de estas cabe en una línea: el tope corta el coste de
  // un texto largo sin pasarle siquiera la regex.
  if (folded.length === 0 || folded.length > 120) return false;
  return FOLLOW_UP_RE.test(folded);
}
