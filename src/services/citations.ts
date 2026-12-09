/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Removes citations a model invented: the literal "[n]", numbers that don't
 * match a retrieved source, and a trailing "References:"/"Sources:" list
 * (the app shows the real sources under each answer). Display only; the
 * stored message keeps the model's text as generated.
 *
 * `sourceCount` is how many sources were retrieved for this answer, or
 * undefined when unknown (e.g. a reopened chat), in which case numbered
 * citations are left alone.
 */
/**
 * Drops a citation marker that repeats the one just before it: side by
 * side ("[2] [2]"), across a full stop ("[1]. [1]"), with the space before
 * the stop ("[1] . [1]") or carrying its own stop ("[1]. [1]."). Only
 * whitespace and at most one sentence stop may sit between the pair, and
 * the numbers must match — a different number, or a lone marker after a
 * number in the text ("1934. [1]"), is not a repeat and stays.
 */
function dropRepeatedMarkers(text: string): string {
  const markers = [...text.matchAll(/\[(\d+)\]/g)];
  if (markers.length < 2) return text;
  const drops: Array<[number, number]> = [];
  let prevNum: string | null = null;
  let prevEnd = -1;
  for (const m of markers) {
    const start = m.index;
    if (prevNum !== null && m[1] === prevNum) {
      const gap = text.slice(prevEnd, start);
      if (/^\s*[.!?]?\s*$/.test(gap)) {
        let end = start + m[0].length;
        // The repeat's own stop goes too when the pair already has one.
        if (/[.!?]/.test(gap) && /[.!?]/.test(text[end] ?? "")) end += 1;
        drops.push([start, end]);
        continue; // prev stays the kept marker for a possible third repeat
      }
    }
    prevNum = m[1];
    prevEnd = start + m[0].length;
  }
  if (drops.length === 0) return text;
  let out = "";
  let cursor = 0;
  for (const [s, e] of drops) {
    out += text.slice(cursor, s);
    cursor = e;
  }
  return out + text.slice(cursor);
}

/**
 * Moves citation markers stranded after the answer's last full stop
 * inside it ("…menu [3]. [2]" -> "…menu [3][2]."), so the sentence keeps
 * all its citations. Only at the very end of the text, and only when the
 * sentence already ends in a marker: a lone marker after a plain sentence
 * ("He arrived in 1934. [1]") is left where the model put it.
 */
function moveTrailingMarkersInside(text: string): string {
  const m = /(\[\d+\])[ \t]*([.!?])((?:[ \t]*\[\d+\])+)[ \t]*$/.exec(text);
  if (!m) return text;
  const moved = m[3].replace(/[ \t]/g, "");
  return text.slice(0, m.index) + m[1] + moved + m[2];
}

export function cleanCitations(text: string, sourceCount: number | undefined): string {
  let out = text;

  // A trailing reference list: a "References:"/"Sources:" line and everything after it.
  const list = /\n[ \t]*(?:\*\*|__)?(?:references?|sources?)(?:\*\*|__)?[ \t]*:(?:\*\*|__)?[^\n]*(?:\n[\s\S]*)?$/i.exec(out);
  if (list && list.index > 0) out = out.slice(0, list.index);

  out = out.replace(/(?<![ \t])[ \t]*\[n\]/gi, "");
  if (sourceCount !== undefined) {
    out = out.replace(/(?<![ \t])[ \t]*\[(\d+)\]/g, (match, n) => {
      const i = Number(n);
      return i >= 1 && i <= sourceCount ? match : "";
    });
  }
  out = dropRepeatedMarkers(out);
  if (sourceCount !== undefined) out = moveTrailingMarkersInside(out);

  // Tidy what the removals leave behind: "text ." -> "text.", ", ," -> ",".
  return out
    .replace(/(?<![ \t])[ \t]+([.,;:!?])/g, "$1")
    .replace(/([,;])(\s*[,;])+/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
