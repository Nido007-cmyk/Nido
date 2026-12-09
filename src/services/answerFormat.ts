/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Small models asked for bullet points often write them inline on one line:
 * "Takeaway. - Point one. - Point two." Markdown shows that as one paragraph
 * with stray dashes, so this puts each point on its own line. It only acts on
 * two or more " - " after the end of a sentence, so an ordinary dash in a
 * sentence is left alone. Lines inside a fenced code block are the
 * code's own text and are never split (auditoría de la 0.1.143, la
 * misma regla que cleanCitations). Display only, like cleanCitations.
 */
export function splitInlineBullets(text: string): string {
  const inline = /([.!?:])[ \t]+-[ \t]+(?=\S)/g;
  let inFence = false;
  return text
    .split("\n")
    .map((line) => {
      if (/^[ \t]*```/.test(line)) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;
      return (line.match(inline) ?? []).length >= 2 ? line.replace(inline, "$1\n- ") : line;
    })
    .join("\n");
}
