/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los modelos de búsqueda leen 512 fichas. Con un texto que no cabe, llama.rn no
 * avisa ni recorta: no calcula nada y devuelve el vector del texto ANTERIOR
 * (`loadPrompt` sale con `context_full` y `embedding` lee el último resultado).
 * Les pasaba a 373 de los 858 textos de Wikipedia que trae la app y a los trozos
 * largos de los documentos importados: buscaban con el sentido de otro texto.
 */
export const EMBED_WINDOW = 512;

/** `tokenize` no cuenta la ficha de inicio ni la de fin, y llama.rn exige que sobre una. */
export const EMBED_MAX_TOKENS = EMBED_WINDOW - 3;

/** El principio del texto que cabe en la ventana (el título va delante). */
export async function fitToWindow(text: string, countTokens: (text: string) => Promise<number>): Promise<string> {
  let fit = text;
  // Una ficha es al menos un carácter: si no hay tantos, no hay nada que contar.
  while (fit.length > EMBED_MAX_TOKENS) {
    const n = await countTokens(fit);
    if (n <= EMBED_MAX_TOKENS) break;
    let end = Math.min(fit.length - 1, Math.floor((fit.length * EMBED_MAX_TOKENS) / n));
    // Sin partir un carácter de dos unidades (un emoji).
    if (end > 0 && fit.charCodeAt(end - 1) >= 0xd800 && fit.charCodeAt(end - 1) <= 0xdbff) end -= 1;
    fit = fit.slice(0, end);
  }
  return fit;
}
