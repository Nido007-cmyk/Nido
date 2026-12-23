/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Erratas que comete la gente al escribir o al dictar un nombre: una letra que
 * falta o sobra, dos cambiadas de sitio, una por la de al lado en el teclado,
 * una por otra que suena igual. «Khalo» es Kahlo; «Madagastar» no es
 * Madagascar. Adaptado de BOAR (rferrari/boar-app, MIT), NothingRelevant.kt,
 * con los sonidos del español y del portugués.
 */
const NO = 99;
const VOWELS = "aeiou";
const SOUNDS = ["bv", "cs", "cz", "sz", "ck", "cq", "kq", "gj", "jx", "cx", "sx", "mn", "dt", "vw", "uw", "iy"];
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

function nearKeys(a: string, b: string): boolean {
  const at = (c: string) => ROWS.map((r, y) => [y, r.indexOf(c)]).find(([, x]) => x >= 0);
  const [p, q] = [at(a), at(b)];
  return !!p && !!q && a !== b && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1;
}

const alike = (a: string, b: string): boolean => (VOWELS.includes(a) && VOWELS.includes(b)) || SOUNDS.some((s) => s.includes(a) && s.includes(b));

/** Cómo suena, a grandes rasgos: «shaquira» y «shakira», «jirafa» y «girafa». */
const sound = (w: string): string =>
  w
    .replace(/qu(?=[ei])|c(?=[^ehi]|$)|q/g, "k")
    .replace(/c(?=[ei])|z|x$/g, "s")
    .replace(/g(?=[ei])/g, "j")
    .replace(/ph/g, "f")
    .replace(/ll/g, "y")
    .replace(/v/g, "b")
    .replace(/(?<!c)h/g, "")
    .replace(/(.)\1/g, "$1");

/**
 * Cuántas erratas hay de `typed` a `name`; más de `cap`, o una que nadie comete:
 * `cap + 1`. `keys`: cuenta también la tecla de al lado. En una palabra corta y
 * sola ya da otra palabra: «paçoca» no es «pacova».
 */
export function typos(typed: string, name: string, cap: number, keys = true): number {
  if (typed === name) return 0;
  const [p, q] = [typed[0], name[0]];
  if (cap === 0 || Math.abs(typed.length - name.length) > cap + 1 || !(p === q || p === "h" || q === "h" || alike(p, q))) return cap + 1;
  if (sound(typed) === sound(name)) return 1;
  if (Math.abs(typed.length - name.length) > cap) return cap + 1;
  const d = Array.from({ length: typed.length + 1 }, () => new Array<number>(name.length + 1).fill(NO));
  d[0][0] = 0;
  // Una letra de más: una vocal, una h, una repetida o la tecla de al lado.
  const extra = (i: number): number => {
    const c = typed[i];
    const beside = [typed[i - 1], typed[i + 1]].filter(Boolean);
    return VOWELS.includes(c) || c === "h" || beside.some((x) => x === c || nearKeys(x, c)) ? 1 : NO;
  };
  for (let i = 0; i <= typed.length; i++)
    for (let j = 0; j <= name.length; j++) {
      if (i === 0 && j === 0) continue;
      let best = NO;
      if (i > 0 && j > 0) {
        const [a, b] = [typed[i - 1], name[j - 1]];
        best = Math.min(best, d[i - 1][j - 1] + (a === b ? 0 : alike(a, b) || (keys && nearKeys(a, b)) ? 1 : NO));
      }
      if (i > 0) best = Math.min(best, d[i - 1][j] + extra(i - 1));
      if (j > 0) best = Math.min(best, d[i][j - 1] + 1);
      if (i > 1 && j > 1 && typed[i - 1] === name[j - 2] && typed[i - 2] === name[j - 1]) best = Math.min(best, d[i - 2][j - 2] + 1);
      d[i][j] = Math.min(best, NO);
    }
  return Math.min(d[typed.length][name.length], cap + 1);
}

/** Las erratas que se le perdonan a una palabra: con más, ya podría ser otra. */
export const allowed = (word: string): number => (word.length < 4 ? 0 : word.length < 10 ? 1 : 2);
