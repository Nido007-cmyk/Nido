/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * lengthAsk.ts (respuestas al momento): «Why is the sky blue? Answer in two
 * sentences.» no casaba con la respuesta escrita de «¿por qué el cielo es
 * azul?», porque la coletilla sobraba. La pregunta se iba al modelo y tardaba
 * 253 s en la tablet emulada (2026-12-24), cuando sin coletilla salía en 6 s.
 *
 * Aquí se separa una petición de LARGO puesta al final («en dos frases»,
 * «keep it short», «seja breve») del resto de la pregunta, y se dice cuántas
 * frases pide: un número exacto, o «corto» (como mucho dos).
 */

const NUM: Record<string, number> = {
  "1": 1, "2": 2, "3": 3, "4": 4, "5": 5,
  one: 1, two: 2, three: 3, four: 4, five: 5, a: 1, single: 1,
  una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  uma: 1, um: 1, duas: 2, dois: 2, "três": 3, quatro: 4,
};
const N = "(1|2|3|4|5|one|two|three|four|five|a single|a|una|un|dos|tres|cuatro|cinco|uma|um|duas|dois|tr[eê]s|quatro)";

// Petición con número de frases o líneas.
const COUNTED = new RegExp(
  "[\\s,.;:?!¿¡]*(?:" +
    // en
    "(?:please\\s+)?(?:answer|reply|respond|explain(?: it)?|tell me|say it)?\\s*(?:in|with|using)\\s+(?:just\\s+|only\\s+)?" + N + "\\s+(?:short\\s+)?(?:sentences?|lines?)(?:\\s+please)?" +
    "|" +
    // es
    "(?:por favor\\s+)?(?:responde(?:me)?|contesta(?:me)?|expl[ií]ca(?:lo|me)?|d[ií]melo)?\\s*(?:en|con)\\s+(?:solo\\s+)?" + N + "\\s+(?:frases?|oraciones?|l[ií]neas?)(?:\\s+por favor)?" +
    "|" +
    // pt
    "(?:por favor\\s+)?(?:responda|responde|explique|explica|me diga)?\\s*(?:em|com)\\s+(?:s[oó]\\s+|apenas\\s+)?" + N + "\\s+(?:frases?|linhas?)(?:\\s+por favor)?" +
  ")[\\s.!?]*$",
  "iu",
);

// Petición de brevedad sin número.
const SHORT = new RegExp(
  "[\\s,.;:?!¿¡]*(?:" +
    "(?:please\\s+)?(?:keep it|make it|be)\\s+(?:short|brief|quick)(?:\\s+please)?|briefly|in short|short answer(?: please)?|(?:answer|explain)\\s+briefly" +
    "|(?:por favor\\s+)?(?:s[eé] breve|en pocas palabras|en resumen|brevemente|resumido|(?:responde|contesta|expl[ií]calo)\\s+(?:en corto|brevemente|corto))(?:\\s+por favor)?" +
    "|(?:por favor\\s+)?(?:seja breve|em poucas palavras|resumidamente|brevemente|(?:responda|explique)\\s+(?:rapidamente|brevemente))(?:\\s+por favor)?" +
  ")[\\s.!?]*$",
  "iu",
);

export interface LengthAsk {
  /** La pregunta sin la petición de largo, con su signo de cierre. */
  rest: string;
  /** Cuántas frases como mucho. */
  sentences: number;
}

export function splitLengthAsk(text: string): LengthAsk | null {
  const t = (text ?? "").trim();
  const c = COUNTED.exec(t);
  if (c && c.index > 0) {
    const word = (c[1] ?? c[2] ?? c[3] ?? "").toLowerCase().replace(/^a single$/, "single");
    const n = NUM[word];
    if (n) return { rest: t.slice(0, c.index).trim(), sentences: n };
  }
  const s = SHORT.exec(t);
  if (s && s.index > 0) return { rest: t.slice(0, s.index).trim(), sentences: 2 };
  return null;
}

/** Las primeras `n` frases de un texto escrito. */
export function firstSentences(text: string, n: number): string {
  const parts = text.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑÂÊÔÃÕÇ¿¡"«])/u);
  return parts.length <= n ? text : parts.slice(0, n).join(" ");
}
