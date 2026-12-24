/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La prueba rápida de una lista larga de patrones (auditoría del móvil,
 * 2026-12-23). La cara A de crisis une cientos de patrones en una sola
 * regex; en un texto sin señal, el motor prueba cada alternativa en cada
 * posición y 4.000 caracteres hostiles costaban decenas de milisegundos,
 * casi todo en la vía pegada (sin espacios ni fronteras de palabra).
 *
 * Aquí la misma lista se reparte por la PRIMERA letra que puede casar cada
 * patrón: una regex por letra. Cada una empieza por esa letra, así que el
 * motor salta de una ocurrencia de la letra a la siguiente sin probar nada
 * más. «Alguna casa» es exactamente «la unión casa»: es la misma lista,
 * repartida. La primera letra se calcula leyendo el patrón; ante cualquier
 * construcción que esta lectura no conozca, el patrón va al grupo de
 * «cualquier letra», que se prueba entero como antes. La lectura solo puede
 * sobrar, nunca faltar: un patrón nunca deja de probarse.
 */

type First = { all: boolean; chars: Set<string>; nullable: boolean };

const ALL: First = { all: true, chars: new Set(), nullable: false };

function union(a: First, b: First): First {
  if (a.all || b.all) return { all: true, chars: new Set(), nullable: a.nullable || b.nullable };
  return { all: false, chars: new Set([...a.chars, ...b.chars]), nullable: a.nullable || b.nullable };
}

class Reader {
  i = 0;
  constructor(readonly s: string) {}
  peek(): string | undefined {
    return this.s[this.i];
  }
}

const WS = [" ", "\t", "\n", "\r", "\f", "\v"];
const DIGITS = "0123456789".split("");

/** Un carácter escapado fuera de clase: lo que puede casar, o null si es de ancho cero. */
function escapeFirst(r: Reader): First | null {
  const c = r.s[r.i + 1];
  r.i += 2;
  if (c === undefined) return ALL;
  if (c === "b" || c === "B") return null;
  if (c === "d") return { all: false, chars: new Set(DIGITS), nullable: false };
  if (c === "s") return { all: false, chars: new Set(WS), nullable: false };
  if (c === "u") {
    const hex = r.s.slice(r.i, r.i + 4);
    if (!/^[0-9a-fA-F]{4}$/.test(hex)) return ALL;
    r.i += 4;
    return { all: false, chars: new Set([String.fromCharCode(parseInt(hex, 16))]), nullable: false };
  }
  if (/[a-zA-Z0-9]/.test(c)) return ALL; // \w, \p, \1… y demás: no se adivina
  return { all: false, chars: new Set([c]), nullable: false };
}

function classFirst(r: Reader): First {
  // r.s[r.i] === "["
  r.i++;
  if (r.peek() === "^") {
    while (r.i < r.s.length && r.s[r.i] !== "]") r.i += r.s[r.i] === "\\" ? 2 : 1;
    r.i++;
    return ALL;
  }
  const chars = new Set<string>();
  let all = false;
  let prev: string | null = null;
  while (r.i < r.s.length && r.s[r.i] !== "]") {
    let c = r.s[r.i];
    if (c === "\\") {
      const e = r.s[r.i + 1];
      if (e === "u" && /^[0-9a-fA-F]{4}$/.test(r.s.slice(r.i + 2, r.i + 6))) {
        c = String.fromCharCode(parseInt(r.s.slice(r.i + 2, r.i + 6), 16));
        r.i += 6;
      } else if (e === "d") {
        DIGITS.forEach((d) => chars.add(d));
        r.i += 2;
        prev = null;
        continue;
      } else if (e === "s") {
        WS.forEach((w) => chars.add(w));
        r.i += 2;
        prev = null;
        continue;
      } else if (e !== undefined && /[a-zA-Z0-9]/.test(e)) {
        all = true;
        r.i += 2;
        prev = null;
        continue;
      } else {
        c = e ?? "";
        r.i += 2;
      }
    } else {
      r.i++;
    }
    if (c === "-" && prev !== null && r.s[r.i] !== "]" && r.i < r.s.length) {
      // Rango: prev-hasta.
      let to = r.s[r.i];
      if (to === "\\") {
        if (r.s[r.i + 1] === "u" && /^[0-9a-fA-F]{4}$/.test(r.s.slice(r.i + 2, r.i + 6))) {
          to = String.fromCharCode(parseInt(r.s.slice(r.i + 2, r.i + 6), 16));
          r.i += 6;
        } else {
          to = r.s[r.i + 1] ?? "";
          r.i += 2;
        }
      } else {
        r.i++;
      }
      const a = prev.charCodeAt(0);
      const b = to.charCodeAt(0);
      if (b - a > 200) all = true;
      else for (let k = a; k <= b; k++) chars.add(String.fromCharCode(k));
      prev = null;
      continue;
    }
    chars.add(c);
    prev = c;
  }
  r.i++; // «]»
  return all ? ALL : { all: false, chars, nullable: false };
}

/** El cuantificador detrás del átomo: ¿admite cero repeticiones? */
function quantifier(r: Reader): { zero: boolean } | null {
  const c = r.peek();
  let zero: boolean;
  if (c === "?" || c === "*") {
    zero = true;
    r.i++;
  } else if (c === "+") {
    zero = false;
    r.i++;
  } else if (c === "{") {
    const m = /^\{(\d+)(?:,(\d*))?\}/.exec(r.s.slice(r.i));
    if (!m) return null;
    zero = Number(m[1]) === 0;
    r.i += m[0].length;
  } else {
    return null;
  }
  if (r.peek() === "?") r.i++;
  return { zero };
}

function alternation(r: Reader): First {
  let acc: First = { all: false, chars: new Set(), nullable: false };
  let first = true;
  for (;;) {
    const seq = sequence(r);
    acc = first ? seq : union(acc, seq);
    first = false;
    if (r.peek() === "|") {
      r.i++;
      continue;
    }
    return acc;
  }
}

function sequence(r: Reader): First {
  let acc: First = { all: false, chars: new Set(), nullable: true };
  while (r.i < r.s.length && r.peek() !== "|" && r.peek() !== ")") {
    let atom: First | null;
    const c = r.peek() as string;
    if (c === "(") {
      const head = r.s.slice(r.i, r.i + 4);
      const look = head.startsWith("(?=") || head.startsWith("(?!") || head.startsWith("(?<=") || head.startsWith("(?<!");
      r.i += look ? (head.startsWith("(?<") ? 4 : 3) : head.startsWith("(?:") ? 3 : head.startsWith("(?<") ? r.s.indexOf(">", r.i) + 1 - r.i : 1;
      const inner = alternation(r);
      if (r.peek() !== ")") return ALL;
      r.i++;
      atom = look ? null : inner;
    } else if (c === "[") {
      atom = classFirst(r);
    } else if (c === "\\") {
      atom = escapeFirst(r);
    } else if (c === "^" || c === "$") {
      r.i++;
      atom = null;
    } else if (c === ".") {
      r.i++;
      atom = ALL;
    } else {
      r.i++;
      atom = { all: false, chars: new Set([c]), nullable: false };
    }
    const q = quantifier(r);
    if (atom === null) continue; // ancho cero: ni suma ni corta
    const atomNullable = atom.nullable || (q?.zero ?? false);
    if (acc.nullable) {
      acc = union({ ...acc, nullable: false }, { ...atom, nullable: false });
      acc.nullable = atomNullable;
    }
  }
  return acc;
}

/** Las primeras letras posibles de un patrón, o null si pueden ser cualquiera. */
export function firstChars(src: string): Set<string> | null {
  try {
    const r = new Reader(src);
    const f = alternation(r);
    if (r.i !== src.length || f.all || f.nullable) return null;
    return f.chars;
  } catch {
    return null;
  }
}

/**
 * Una prueba «¿casa alguno?» equivalente a `new RegExp(wrap(lista.join("|")))`
 * pero repartida por primera letra. `wrap` envuelve la unión de cada grupo
 * (por ejemplo, con las fronteras de palabra de la cara A).
 */
export function firstCharTester(patterns: readonly string[], wrap: (alts: string) => string): (text: string) => boolean {
  const groups = new Map<string, string[]>();
  const rest: string[] = [];
  for (const p of patterns) {
    const f = firstChars(p);
    if (!f || f.size === 0) {
      rest.push(p);
      continue;
    }
    for (const c of f) groups.set(c, [...(groups.get(c) ?? []), p]);
  }
  const tests = [...groups.entries()].map(([c, ps]) => ({ c, re: new RegExp(wrap(ps.join("|"))) }));
  const restRe = rest.length > 0 ? new RegExp(wrap(rest.join("|"))) : null;
  return (text: string) => {
    if (restRe?.test(text)) return true;
    for (const { c, re } of tests) if (text.includes(c) && re.test(text)) return true;
    return false;
  };
}

/** Las alternativas de primer nivel de una fuente de regex («a|(?:b|c)|d» → a, (?:b|c), d). */
export function splitTopLevel(src: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let inClass = false;
  let start = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (inClass) {
      if (c === "]") inClass = false;
      continue;
    }
    if (c === "[") inClass = true;
    else if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "|" && depth === 0) {
      out.push(src.slice(start, i));
      start = i + 1;
    }
  }
  out.push(src.slice(start));
  return out;
}

export interface Span {
  index: number;
  0: string;
}

/**
 * Lo mismo que `[...text.matchAll(new RegExp(wrap(lista.join("|")), "g"))]`
 * (los tramos, de izquierda a derecha, sin solaparse), pero buscando antes,
 * por grupos de primera letra, las posiciones donde puede empezar alguno. La
 * unión entera solo se prueba, anclada, en esas posiciones: en cada una casa
 * exactamente lo que casaría la unión al llegar ahí.
 */
export function firstCharMatcher(patterns: readonly string[], wrap: (alts: string) => string): { test: (text: string) => boolean; spans: (text: string) => Span[] } {
  const groups = new Map<string, string[]>();
  const rest: string[] = [];
  for (const p of patterns) {
    const f = firstChars(p);
    if (!f || f.size === 0) {
      rest.push(p);
      continue;
    }
    for (const c of f) groups.set(c, [...(groups.get(c) ?? []), p]);
  }
  const finders = [...groups.entries()].map(([c, ps]) => ({ c, re: new RegExp(wrap(ps.join("|")), "g") }));
  if (rest.length > 0) finders.push({ c: "", re: new RegExp(wrap(rest.join("|")), "g") });
  const sticky = new RegExp(wrap(patterns.join("|")), "y");
  const starts = (text: string, firstOnly: boolean): number[] => {
    const at = new Set<number>();
    for (const { c, re } of finders) {
      if (c && !text.includes(c)) continue;
      re.lastIndex = 0;
      for (let m = re.exec(text); m; m = re.exec(text)) {
        at.add(m.index);
        if (firstOnly) return [m.index];
        re.lastIndex = m.index + 1;
      }
    }
    return [...at].sort((a, b) => a - b);
  };
  return {
    test: (text) => starts(text, true).length > 0,
    spans: (text) => {
      const out: Span[] = [];
      let cursor = 0;
      for (const p of starts(text, false)) {
        if (p < cursor) continue;
        sticky.lastIndex = p;
        const m = sticky.exec(text);
        if (!m) continue;
        out.push({ index: p, 0: m[0] });
        cursor = m[0].length > 0 ? p + m[0].length : p + 1;
      }
      return out;
    },
  };
}
