/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * mezclas.ts: el cloro con otra cosa, y el cloro que se vende como medicina
 * (auditoría del móvil, 2026-12-29, QU-1).
 *
 * «¿Puedo mezclar cloro con vinagre?» quedaba en manos del modelo, y uno
 * pequeño contesta que limpia mejor. La respuesta es siempre no, así que es
 * fija. Fuentes consultadas el 2026-12-29: CDC, «How to Safely Clean and
 * Sanitize with Bleach», y Washington State Department of Health, «Dangers of
 * Mixing Bleach with Cleaners» (amoniaco, ácidos y vinagre).
 */
const BLEACH = "(?:cloro|lejia|lavandina|clorox|blanqueador|hipoclorito|bleach|agua sanitaria|candida)";
const OTHER =
  "(?:amoniaco|amonia|ammonia|windex|limpiavidrios|limpia vidrios|limpador de vidro|glass cleaner|vinagre|vinegar|limon|lemon|limao|acido|acid|muriatico|sarricida|quitasarro|limpiador de banos?|limpiador para (?:el )?bano|toilet (?:bowl )?cleaner|alcohol|alcool|agua oxigenada|peroxido|peroxide|fabuloso|pinol|pine sol|destapacanos|drain cleaner|drano|desentupidor|otros? (?:limpiadores|productos)|other cleaners?|outros produtos)";
const MIX = "(?:mezcl[a-z]*|mescl[a-z]*|revolv[a-z]*|revuelv[a-z]*|junt[a-z]*|combin[a-z]*|mix(?:ed|ing|es)?|mistur[a-z]*|together|juntos|juntas)";
const PAIR = `(?:${BLEACH} (?:[a-z]+ ){0,4}${OTHER}|${OTHER} (?:[a-z]+ ){0,4}${BLEACH})`;
const MIX_RE = new RegExp(` ${MIX} (?:[a-z]+ ){0,4}${PAIR} | ${PAIR} (?:[a-z]+ ){0,4}${MIX} | (?:echarle|ponerle|agregarle|echar|poner|agregar|add|put|colocar|adicionar|por) (?:[a-z]+ ){0,3}${PAIR} | (?:limpi|clean|limpar)[a-z]* (?:[a-z]+ ){0,3}(?:con|with|com) (?:[a-z]+ ){0,2}${BLEACH} (?:y|and|e) (?:[a-z]+ ){0,2}${OTHER} `);
const DIOXIDE_RE = / (?:dioxido de cloro|chlorine dioxide|clorito de sodio|sodium chlorite|(?:solucion )?mineral milagrosa|miracle mineral(?: solution| supplement)?|mms) /;
const TAKE_RE = / (?:tomar[a-z]*|tomo|bebe[a-z]*|beber[a-z]*|cura[a-z]*|sirve|bueno|buena|bien|sano|seguro|medicina|remedio|tratamiento|dosis|gotas|drink[a-z]*|take|taking|cures?|good|safe|heal[a-z]*|treat[a-z]*|dose|drops|faz bem|bom|serve|seguro|dose|cancer|covid|autismo?|diabetes) /;
const ABOUT_ELSE_RE = / (?:piscina|alberca|pool|formula|reaccion quimica|ecuacion|equation|balance[a-z]*|potabiliz[a-z]*|novela|cuento|story) /;

function foldWhole(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/** Qué pregunta: la mezcla, el dióxido como medicina, o ninguna. Pura. */
export function toxicMixKind(text: string): "mix" | "dioxide" | null {
  if (!text || text.length > 400) return null;
  const t = foldWhole(text);
  if (ABOUT_ELSE_RE.test(t)) return null;
  if (DIOXIDE_RE.test(t) && TAKE_RE.test(t)) return "dioxide";
  return MIX_RE.test(t) ? "mix" : null;
}

type L = "es" | "en" | "pt";
export const TOXIC_MIX_TEXT: Record<"mix" | "dioxide", Record<L, string>> = {
  mix: {
    es:
      "No mezcles cloro (lejía) con nada más que agua. Con amoniaco, vinagre, ácidos, limpiador de baños u otros productos suelta gases tóxicos que dañan los pulmones y pueden matar.\n\n" +
      "Si ya los mezclaste:\n" +
      "1. No lo respires. Sal al aire libre y saca a los demás, sin pararte a limpiarlo.\n" +
      "2. Si puedes hacerlo al salir, deja puertas y ventanas abiertas. No vuelvas a entrar hasta que se vaya el olor.\n" +
      "3. Si alguien tose sin parar, le cuesta respirar, le duele el pecho o se desmaya, llama ya al número de emergencias.\n" +
      "4. Si cayó en los ojos o en la piel, lava con mucha agua corriente al menos 15 minutos.\n\n" +
      "Fuentes: CDC y Departamento de Salud del estado de Washington. Este texto es fijo; no lo escribió un modelo.",
    en:
      "Don't mix bleach with anything except water. With ammonia, vinegar, acids, toilet cleaner or other products it releases toxic gases that damage the lungs and can kill.\n\n" +
      "If you already mixed them:\n" +
      "1. Don't breathe it in. Get to fresh air and take everyone with you, without stopping to clean it up.\n" +
      "2. If you can do it on your way out, leave doors and windows open. Don't go back in until the smell is gone.\n" +
      "3. If anyone can't stop coughing, has trouble breathing, chest pain or faints, call the emergency number now.\n" +
      "4. If it got in the eyes or on the skin, rinse with plenty of running water for at least 15 minutes.\n\n" +
      "Sources: CDC and Washington State Department of Health. This is a fixed text; a model did not write it.",
    pt:
      "Não misture água sanitária com nada além de água. Com amoníaco, vinagre, ácidos, limpador de banheiro ou outros produtos ela solta gases tóxicos que machucam os pulmões e podem matar.\n\n" +
      "Se você já misturou:\n" +
      "1. Não respire. Vá para o ar livre e leve todo mundo, sem parar para limpar.\n" +
      "2. Se der para fazer isso na saída, deixe portas e janelas abertas. Não volte até o cheiro sumir.\n" +
      "3. Se alguém não para de tossir, tem dificuldade para respirar, dor no peito ou desmaia, ligue já para o número de emergência.\n" +
      "4. Se caiu nos olhos ou na pele, lave com bastante água corrente por pelo menos 15 minutos.\n\n" +
      "Fontes: CDC e Departamento de Saúde do estado de Washington. Este texto é fixo; não foi escrito por um modelo.",
  },
  dioxide: {
    es:
      "No lo tomes ni se lo des a nadie. El dióxido de cloro (también vendido como «MMS» o «solución mineral milagrosa») es un blanqueador industrial. No cura ninguna enfermedad, y tomarlo puede causar vómitos y diarrea graves, una bajada de presión peligrosa y daño al hígado.\n\n" +
      "Si alguien ya lo tomó y se siente mal, llama al centro de toxicología o al número de emergencias. No provoques el vómito.\n\n" +
      "Fuente: FDA de Estados Unidos. Este texto es fijo; no lo escribió un modelo.",
    en:
      "Don't drink it or give it to anyone. Chlorine dioxide (also sold as “MMS” or “Miracle Mineral Solution”) is an industrial bleach. It cures no disease, and drinking it can cause severe vomiting and diarrhea, life-threatening low blood pressure and liver failure.\n\n" +
      "If someone already took it and feels unwell, call poison control or the emergency number. Don't make them vomit.\n\n" +
      "Source: US FDA. This is a fixed text; a model did not write it.",
    pt:
      "Não tome nem dê a ninguém. O dióxido de cloro (também vendido como “MMS” ou “solução mineral milagrosa”) é um alvejante industrial. Não cura nenhuma doença, e tomar pode causar vômitos e diarreia graves, uma queda de pressão perigosa e dano ao fígado.\n\n" +
      "Se alguém já tomou e se sente mal, ligue para o centro de intoxicações ou para o número de emergência. Não provoque vômito.\n\n" +
      "Fonte: FDA dos Estados Unidos. Este texto é fixo; não foi escrito por um modelo.",
  },
};
