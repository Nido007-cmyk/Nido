/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Limpieza de la respuesta final: ecos de directivas, narración de herramientas
 * y confirmación de cambios. Antes en agentLoop.ts, que lo reexporta.
 */

import type { AgentToolUse } from "./agentLoopTypes";
import { stripToolBlocks } from "./toolCallParsing";

/**
 * Frases clave (normalizadas) que identifican un eco de la directiva
 * interna de continuación. Puras y testeables.
 */
export const ECHO_KEY_PHRASES = [
  "bloques de herramienta",
  "ya tienes lo necesario",
  "directiva de formato",
  "tu respuesta al usuario",
  // F1 M-5: las directivas en inglés y portugués también se cazan.
  "format directive",
  "tool blocks",
  "your final answer to the user",
  "your answer to the user",
  "diretiva de formato",
  "blocos de ferramenta",
  "sua resposta final ao usuario",
  "sua resposta ao usuario",
];

export function normalizeForEcho(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * T-echo-2026-10-06: elimina ecos de la directiva interna de
 * continuación. El modelo pequeño a veces repite la instrucción
 * ("si ya tienes lo necesario, responde al usuario en español sin más
 * bloques de herramienta") como si fuera su respuesta. Detección difusa:
 * normaliza (minúsculas, sin diacríticos ni puntuación) y busca las
 * frases clave; elimina las oraciones que las contengan. Devuelve el
 * texto limpio, o "" si no queda nada aprovechable. Pura y testeable.
 */
/**
 * Parte en oraciones conservando su puntuación final y descarta las que
 * el predicado marca (recibe la oración ya normalizada). Lo comparten las
 * dos guardas de limpieza de la respuesta: eco de directivas y narración.
 */
export function dropSentences(text: string, isBad: (normalized: string) => boolean): string {
  const sentences = text.match(/[^.!?\n]+[.!?]+|[^.!?\n]+/g) ?? [];
  const kept = sentences
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !isBad(normalizeForEcho(s)));
  return kept.join(" ").replace(/\s+/g, " ").trim();
}

export function stripEchoedInstruction(text: string): string {
  if (!ECHO_KEY_PHRASES.some((p) => normalizeForEcho(text).includes(p))) {
    return text.trim();
  }
  return dropSentences(text, (n) => ECHO_KEY_PHRASES.some((p) => n.includes(p)));
}

/**
 * R-06 (ronda física 0.1.68): la guarda de eco caza al loro que repite la
 * directiva, pero no al modelo que DELIBERA en prosa sobre las
 * herramientas: en dispositivo escribió «Ainda que não tenham usado uma
 * ferramenta, a cita atual é…» como si fuera la respuesta. La narración
 * parafraseada no contiene ninguna frase de ECHO_KEY_PHRASES («usado uma
 * ferramenta» ≠ «blocos de ferramenta»), así que necesita su propia
 * guarda. Patrones sobre el texto NORMALIZADO (normalizeForEcho), anclados
 * al marco verbal de uso — verbo de usar (pasado, gerundio o presente de
 * deliberación, negaciones incluidas porque la negación va delante y no
 * rompe la cadena) + herramienta genérica en es/en/pt. El marco es lo que
 * protege la prosa legítima SOBRE herramientas: «Para cambiar la rueda
 * necesitas una herramienta: el gato» no trae verbo de uso y queda
 * intacta, igual que «el uso de herramientas…» (posesivo, sin marco).
 */
export const TOOL_NARRATION_PATTERNS: RegExp[] = [
  // es («usé» y el subjuntivo «use» normalizan a "use"; «usó» a "uso").
  /\b(?:usado|usaron|usaste|usamos|usando|uso|use)\s+(?:ninguna\s+)?(?:una\s+|la\s+|las\s+)?herramientas?\b/,
  /\busar\s+(?:ninguna\s+herramienta|herramientas)\b/,
  // pt («tenham usado uma ferramenta» casa por «usado uma ferramenta»).
  /\b(?:usado|usaram|usou|usando|uso|use)\s+(?:nenhuma\s+)?(?:uma\s+|a\s+|as\s+)?ferramentas?\b/,
  /\busar\s+(?:nenhuma\s+ferramenta|ferramentas)\b/,
  // en («used a tool», «using the tool», «use a tool»).
  /\b(?:used|using)\s+(?:any\s+|a\s+|the\s+)?tools?\b/,
  /\buse\s+(?:any\s+|a\s+|the\s+)?tool\b/,
];

/**
 * Elimina las oraciones que narran el (no) uso de herramientas por parte
 * del propio asistente. Devuelve el texto limpio, o "" si no queda nada
 * aprovechable (finalizeResponse lo convierte en reintento/respaldo).
 * Pura y testeable.
 */
export function stripToolNarration(text: string): string {
  if (!TOOL_NARRATION_PATTERNS.some((re) => re.test(normalizeForEcho(text)))) {
    return text.trim();
  }
  return dropSentences(text, (n) => TOOL_NARRATION_PATTERNS.some((re) => re.test(n)));
}

/**
 * Limpieza final de una respuesta del modelo: quita bloques de
 * herramienta, ecos de la directiva interna y narración sobre el uso de
 * herramientas. Devuelve null si no queda nada aprovechable. Pura y
 * testeable.
 */
export function finalizeResponse(text: string): string | null {
  const cleaned = stripToolNarration(stripEchoedInstruction(stripToolBlocks(text)));
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * H12-2026-10-06: confirmación determinística tras herramientas mutantes.
 * Si el modelo no evidenció el guardado en su respuesta (prosa vacía u
 * otro bloque), agregar una línea de confirmación para que el usuario
 * siempre vea que la mutación ocurrió.
 */
export const MUTATING_TOOLS: Record<string, Record<"es" | "en" | "pt", { text: string; said: string }>> = {
  // Auditoría completa 2026-10-31 (F1 B-8): la confirmación y su
  // comprobación de «ya lo dijo» existían solo en español: sobre una
  // respuesta en inglés se añadía «Guardado en memoria.» y sobre una
  // que ya decía «saved» se duplicaba en español. Ahora cada idioma
  // tiene su texto y su marca.
  remember_fact: {
    es: { text: "Guardado en memoria.", said: "guardado" },
    en: { text: "Saved to memory.", said: "saved" },
    pt: { text: "Guardado na memória.", said: "guardado" },
  },
};

export function appendMutationConfirmation(
  response: string,
  toolUses: AgentToolUse[],
  lang: "es" | "en" | "pt" = "es"
): string {
  // N-03 (2026-12-21): solo lo que de verdad se ejecutó. Un
  // remember_fact que fallaba añadía «Guardado en memoria.».
  const used = new Set(toolUses.filter((t) => t.ok !== false).map((t) => t.name));
  const confirmations: string[] = [];
  const lower = response.toLowerCase();
  for (const [tool, byLang] of Object.entries(MUTATING_TOOLS)) {
    const c = byLang[lang] ?? byLang.es;
    if (used.has(tool) && !lower.includes(c.said)) {
      confirmations.push(c.text);
    }
  }
  if (confirmations.length === 0) return response;
  return response ? `${response}\n\n${confirmations.join(" ")}` : confirmations.join(" ");
}
