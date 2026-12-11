/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lectura de las llamadas a herramientas que escribe el modelo (bloques tool y python).
 * Antes en agentLoop.ts, que lo reexporta.
 */

import { validateStructuredOutput } from "./structuredOutput";

export const TOOL_CALL_RE = /```tool\s*\n([\s\S]*?)```/g;

/** Fallback para modelos pequeños que generan llamadas estilo PYTHON en vez de ```tool.
 *  Ej: ```python\ncreate_reminder(\n    text="...",\n    at="..."\n)\n```
 *  BUG-4-2026-10-06: QWEN2.5-0.5B genera este formato; sin fallback el tool call
 *  se muestra como texto pero nunca se ejecuta. */
export const PYTHON_TOOL_CALL_RE = /```python\s*\n([\s\S]*?)```/g;
/** Nombre de función seguido de paréntesis: create_reminder(...), save_note(...) */
export const PYTHON_FN_RE = /^(\w+)\s*\(\s*([\s\S]*)\)\s*$/;
/** Argumento kwarg: name="value", name='value' o literales (número,
 *  booleano, None). Auditoría completa 2026-10-31 (F1 M-7): antes solo
 *  se capturaban las cadenas y los demás argumentos se perdían en
 *  silencio: la llamada se despachaba incompleta (day=15, hour=9
 *  desaparecían y la herramienta decidía con sus valores por defecto). */
export const PYTHON_KWARG_RE = /(\w+)\s*=\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|-?\d+(?:\.\d+)?|True|False|None|true|false|null)(?![\w])/g;

export interface ParsedToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

/** Resultado de parseToolCallsDetailed: llamadas válidas y bloques rotos. */
export interface ParsedToolCallsDetailed {
  calls: ParsedToolCall[];
  /** Bloques con forma de llamada que no se pudieron parsear (m-23). */
  malformed: number;
}

/**
 * Extrae bloques ```tool {json} del texto del modelo, contando los
 * malformados. Puro.
 *
 * m-23 (T-10, 0.1.99): antes un bloque roto se descartaba en silencio
 * y el turno seguía como si el modelo no hubiera intentado nada; el
 * conteo alimenta la traza del turno (AgentRouting.malformedToolBlocks)
 * para poder medir la clase. Qué cuenta como llamada no cambia.
 * m-22 (T-10, 0.1.99): el esquema declara `arguments` como objeto y
 * cierra las propiedades: una clave extra o un arguments que no es
 * objeto ya no pasan, ni se coercionan a {} en silencio.
 */
export function parseToolCallsDetailed(text: string): ParsedToolCallsDetailed {
  const calls: ParsedToolCall[] = [];
  let malformed = 0;
  TOOL_CALL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOOL_CALL_RE.exec(text)) !== null) {
    const v = validateStructuredOutput<Partial<ParsedToolCall>>(
      { required: ["name"], properties: { name: "string", arguments: "object" }, additionalProperties: false },
      m[1]
    );
    if (v.ok && v.value && typeof v.value.name === "string") {
      calls.push({
        name: v.value.name,
        arguments: (v.value.arguments ?? {}) as Record<string, unknown>,
      });
    } else {
      malformed++;
    }
  }
  // BUG-4-2026-10-06: fallback para bloques ```python con llamadas estilo
  // función (modelos pequeños que no siguen el formato ```tool).
  if (calls.length === 0) {
    PYTHON_TOOL_CALL_RE.lastIndex = 0;
    let pm: RegExpExecArray | null;
    while ((pm = PYTHON_TOOL_CALL_RE.exec(text)) !== null) {
      const parsed = parsePythonToolCall(pm[1]);
      if (parsed) calls.push(parsed);
      else malformed++;
    }
  }
  return { calls, malformed };
}

/** Extrae bloques ```tool {json} del texto del modelo. Puro. */
export function parseToolCalls(text: string): ParsedToolCall[] {
  return parseToolCallsDetailed(text).calls;
}

/** Parsea una llamada estilo Python: name(kwarg="v", kwarg2='v2'). Puro. */
export function parsePythonToolCall(body: string): ParsedToolCall | null {
  const fn = PYTHON_FN_RE.exec(body.trim());
  if (!fn) return null;
  const name = fn[1];
  const argsText = fn[2];
  const args: Record<string, unknown> = {};
  PYTHON_KWARG_RE.lastIndex = 0;
  let km: RegExpExecArray | null;
  while ((km = PYTHON_KWARG_RE.exec(argsText)) !== null) {
    const key = km[1];
    const raw = km[2];
    if (raw[0] === "\"" || raw[0] === "'") {
      // Quitar comillas externas y desescapar.
      const quote = raw[0];
      args[key] = raw.slice(1, -1).replace(new RegExp("\\\\" + quote, "g"), quote).replace(/\\n/g, "\n");
    } else if (raw === "True" || raw === "true") {
      args[key] = true;
    } else if (raw === "False" || raw === "false") {
      args[key] = false;
    } else if (raw === "None" || raw === "null") {
      args[key] = null;
    } else {
      args[key] = Number(raw);
    }
  }
  // m-24 (T-10, 0.1.99): si queda residuo que el escaneo de kwargs no
  // consumió (una variable, una lista, una llamada anidada, un
  // posicional no literal), la llamada va INCOMPLETA y despacharla
  // sería dejar que la herramienta decidiera con sus valores por
  // defecto en silencio: se rechaza entera. El escaneo se hace sobre
  // el texto con los literales de cadena enmascarados, para que un «=»
  // dentro de una cadena no cuente como kwarg ni como residuo.
  const masked = argsText.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
  const consumedSpans: Array<[number, number]> = [];
  PYTHON_KWARG_RE.lastIndex = 0;
  let mm: RegExpExecArray | null;
  while ((mm = PYTHON_KWARG_RE.exec(masked)) !== null) {
    consumedSpans.push([mm.index, mm.index + mm[0].length]);
  }
  let residue = "";
  let cursor = 0;
  for (const [start, end] of consumedSpans) {
    residue += masked.slice(cursor, start);
    cursor = end;
  }
  residue += masked.slice(cursor);
  if (residue.replace(/[\s,"']/g, "") !== "") return null;
  if (!name) return null;
  return { name, arguments: args };
}

/** Quita los bloques ```tool del texto visible para el usuario. Puro. */
export function stripToolBlocks(text: string): string {
  // H10-2026-10-06: también quitar bloques sin cerrar (generación cortada
  // a mitad de bloque) — antes se renderizaban visibles.
  // BUG-4-2026-10-06: también quitar bloques ```python con tool calls.
  return text
    .replace(TOOL_CALL_RE, "")
    .replace(/```tool[\s\S]*$/, "")
    .replace(PYTHON_TOOL_CALL_RE, "")
    .replace(/```python[\s\S]*$/, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
