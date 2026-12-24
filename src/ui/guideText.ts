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
      // Una línea entera en negrita («**2. Choose a method:**») se juzga por
      // lo de dentro: acaba en «:» y abre una lista, así que no es un título.
      // Antes el «**» final contaba como letra y salía «### **2. …:**», con los
      // asteriscos a la vista (grabación del video de la 0.1.159, 2026-12-24).
      const inner = first.replace(/^\*\*([^*]+)\*\*$/, "$1").trim();
      const isTitle = inner.length <= 80 && /(?:\.\.\.|…|[^.:;,!])$/.test(inner) && !/^(?:\d+[.)]|[-•*#])\s/.test(inner);
      return isTitle ? `### ${block}` : block;
    })
    .join("");
}

/**
 * Un título ya va en negrita: si su texto trae «**…**», se quitan las
 * marcas en vez de enseñarlas (2026-12-24, «### **2. Choose a method:**»).
 */
export function headingText(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, "$1");
}
