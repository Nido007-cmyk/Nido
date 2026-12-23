/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El texto de una guía con sus apartados marcados como títulos. En los
 * paquetes un apartado es una línea corta que abre un bloque («Pasos», «Llama
 * al número de emergencias si...»), escrita igual que lo demás: se leía todo
 * seguido. Solo añade la marca; ninguna palabra cambia.
 */
export function guideMarkdown(text: string): string {
  return text
    .split(/(\n{2,})/)
    .map((block) => {
      const cut = block.indexOf("\n");
      if (cut <= 0) return block;
      const first = block.slice(0, cut).trim();
      const isTitle = first.length <= 80 && /(?:\.\.\.|…|[^.:;,!])$/.test(first) && !/^(?:\d+[.)]|[-•*#])\s/.test(first);
      return isTitle ? `### ${block}` : block;
    })
    .join("");
}
