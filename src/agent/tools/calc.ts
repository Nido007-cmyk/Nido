/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * calc.ts — NIDO: evaluador determinista de expresiones aritméticas.
 *
 * Puro y testeable. NUNCA usa eval() ni Function(): un parser propio
 * (descenso recursivo) garantiza que solo se ejecuten operaciones
 * matemáticas, sin escape al runtime.
 */

export type CalcErrorCode =
  | "sqrtNegative" | "lnNonPositive" | "logNonPositive"
  | "malformedNumber" | "invalidNumber" | "disallowedChar"
  | "incompleteExpr" | "trailingSymbols" | "divByZero" | "modByZero"
  | "unclosedParen" | "needsParens" | "unknownName" | "malformedExpr"
  | "emptyExpr" | "tooLong" | "nonFinite" | "noRealResult";

export class CalcError extends Error {
  // I-11: además del mensaje (en español, para el registro y las
  // vías que lo leen tal cual), el error lleva un código y el
  // literal que lo acompaña, para que la superficie lo traduzca:
  // antes el manejador concatenaba este mensaje fijo en español
  // tras un prefijo traducido y el error salía mezclado.
  readonly code?: CalcErrorCode;
  readonly detail?: string;
  constructor(message: string, code?: CalcErrorCode, detail?: string) {
    super(message);
    this.name = "CalcError";
    this.code = code;
    this.detail = detail;
  }
}

type Token =
  | { kind: "num"; value: number }
  | { kind: "op"; op: string }
  | { kind: "lparen" }
  | { kind: "rparen" }
  | { kind: "ident"; name: string }
  | { kind: "comma" };

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: (x) => {
    if (x < 0) throw new CalcError("sqrt de número negativo", "sqrtNegative");
    return Math.sqrt(x);
  },
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  ln: (x) => {
    if (x <= 0) throw new CalcError("ln de número no positivo", "lnNonPositive");
    return Math.log(x);
  },
  log: (x) => {
    if (x <= 0) throw new CalcError("log de número no positivo", "logNonPositive");
    return Math.log10(x);
  },
  exp: Math.exp,
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      let dots = 0;
      while (j < input.length && /[0-9.]/.test(input[j])) {
        if (input[j] === ".") dots++;
        j++;
      }
      if (dots > 1) throw new CalcError(`número malformado cerca de «${input.slice(i, j)}»`, "malformedNumber", input.slice(i, j));
      const value = Number(input.slice(i, j));
      if (!Number.isFinite(value)) throw new CalcError(`número inválido «${input.slice(i, j)}»`, "invalidNumber", input.slice(i, j));
      tokens.push({ kind: "num", value });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < input.length && /[a-zA-Z0-9_]/.test(input[j])) j++;
      tokens.push({ kind: "ident", name: input.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ("+-*/%^".includes(ch)) {
      tokens.push({ kind: "op", op: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "rparen" });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ kind: "comma" });
      i++;
      continue;
    }
    throw new CalcError(`carácter no permitido: «${ch}»`, "disallowedChar", ch);
  }
  return tokens;
}

class Parser {
  private pos = 0;
  /**
   * ROMPER F2-4 (2026-12-21): valor crudo de un término que es SOLO
   * un porcentaje suelto («10%» → 10), para que parseExpr aplique la
   * semántica de la calculadora de teléfono en «A ± B%» (el B% DE A),
   * la misma que la vía rápida del router ya aplicaba: las dos rutas
   * daban 110 y 100,1 para la misma cuenta. Lo fija parsePostfix al
   * consumir el «%» de cierre y lo anula cualquier otra forma
   * (paréntesis, potencia, signo, producto): ahí el % vale /100.
   */
  private lonePercent: number | null = null;
  constructor(private readonly tokens: Token[]) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private next(): Token {
    const t = this.tokens[this.pos++];
    if (!t) throw new CalcError("expresión incompleta", "incompleteExpr");
    return t;
  }

  parse(): number {
    const value = this.parseExpr();
    if (this.pos < this.tokens.length) {
      throw new CalcError("sobran símbolos al final de la expresión", "trailingSymbols");
    }
    return value;
  }

  // expr := term (("+"|"-") term)*
  private parseExpr(): number {
    let value = this.parseTerm();
    // Si la base misma es un % suelto («15%+8%»), no hay base sobre
    // la que aplicar el porcentaje: cada % vale /100, como siempre.
    let leftLonePercent = this.lonePercent !== null;
    for (;;) {
      const t = this.peek();
      if (t?.kind === "op" && (t.op === "+" || t.op === "-")) {
        this.next();
        this.lonePercent = null;
        const rhs = this.parseTerm();
        const pct = this.lonePercent;
        this.lonePercent = null;
        // ROMPER F2-4: «100+10%» = 110 y «100-30%» = 70 (el % de la
        // base), igual que la vía rápida; no 100,1 ni 99,7.
        value =
          pct !== null && !leftLonePercent
            ? t.op === "+"
              ? value + (value * pct) / 100
              : value - (value * pct) / 100
            : t.op === "+"
              ? value + rhs
              : value - rhs;
        leftLonePercent = false;
      } else return value;
    }
  }

  // term := factor (("*"|"/"|"%") factor)*
  private parseTerm(): number {
    let value = this.parseFactor();
    let combined = false;
    for (;;) {
      const t = this.peek();
      if (t?.kind === "op" && (t.op === "*" || t.op === "/" || t.op === "%")) {
        combined = true;
        this.next();
        const rhs = this.parseFactor();
        if (t.op === "*") value *= rhs;
        else if (t.op === "/") {
          if (rhs === 0) throw new CalcError("división entre cero", "divByZero");
          value /= rhs;
        } else {
          if (rhs === 0) throw new CalcError("módulo entre cero", "modByZero");
          value %= rhs;
        }
      } else break;
    }
    // Un término compuesto («10%*2») ya no es un % suelto.
    if (combined) this.lonePercent = null;
    return value;
  }

  // factor := unary
  // Auditoría ofensiva (0.1.18): antes el signo ligaba más fuerte que ^ y
  // "-2^2" daba 4. En matemáticas (y en cualquier calculadora científica)
  // es -(2^2) = -4. El exponente sí puede llevar signo: 2^-2 = 0.25.
  private parseFactor(): number {
    return this.parseUnary();
  }

  // unary := ("-"|"+") unary | power
  private parseUnary(): number {
    const t = this.peek();
    if (t?.kind === "op" && (t.op === "-" || t.op === "+")) {
      this.next();
      const value = this.parseUnary();
      // «-10%» con signo ya no es el % suelto de parseExpr (F2-4).
      this.lonePercent = null;
      return t.op === "-" ? -value : value;
    }
    return this.parsePower();
  }

  // power := postfix ("^" unary)?   — ^ asocia a la derecha
  private parsePower(): number {
    const base = this.parsePostfix();
    const t = this.peek();
    if (t?.kind === "op" && t.op === "^") {
      this.next();
      const result = Math.pow(base, this.parseUnary());
      this.lonePercent = null;
      return result;
    }
    return base;
  }

  // postfix := primary "%"?   — "15%" es 0.15 cuando el % no va seguido de
  // un operando (si lo va, "10%3", sigue siendo el módulo de siempre).
  private parsePostfix(): number {
    this.lonePercent = null;
    const value = this.parsePrimary();
    const t = this.peek();
    if (t?.kind === "op" && t.op === "%") {
      const after = this.tokens[this.pos + 1];
      const operandFollows = after !== undefined && (after.kind === "num" || after.kind === "lparen" || after.kind === "ident");
      if (!operandFollows) {
        this.next();
        // F2-4: se anota el % suelto; parseExpr decide su semántica.
        this.lonePercent = value;
        return value / 100;
      }
    }
    return value;
  }

  private parsePrimary(): number {
    const t = this.next();
    if (t.kind === "num") return t.value;
    if (t.kind === "lparen") {
      const value = this.parseExpr();
      const closing = this.next();
      if (closing.kind !== "rparen") throw new CalcError("falta cerrar un paréntesis", "unclosedParen");
      // «(10%)» es un valor, no el % suelto de parseExpr (F2-4).
      this.lonePercent = null;
      return value;
    }
    if (t.kind === "ident") {
      const fn = FUNCTIONS[t.name];
      const constant = CONSTANTS[t.name];
      if (fn) {
        const open = this.next();
        if (open.kind !== "lparen") throw new CalcError(`«${t.name}» necesita paréntesis: ${t.name}(x)`, "needsParens", t.name);
        const arg = this.parseExpr();
        const close = this.next();
        if (close.kind !== "rparen") throw new CalcError("falta cerrar un paréntesis", "unclosedParen");
        // Una llamada tampoco es el % suelto de parseExpr (F2-4).
        this.lonePercent = null;
        return fn(arg);
      }
      if (constant !== undefined) return constant;
      throw new CalcError(`función o constante desconocida: «${t.name}»`, "unknownName", t.name);
    }
    throw new CalcError("expresión malformada", "malformedExpr");
  }
}

/**
 * Evalúa una expresión aritmética. Lanza CalcError con mensaje en español
 * si la expresión es inválida. Ejemplos: "2+3*4", "(15%+8%)*1200",
 * "sqrt(16)", "2^10", "sin(pi/2)".
 */
export function evaluateExpression(input: string): number {
  const expr = input.trim();
  if (!expr) throw new CalcError("expresión vacía", "emptyExpr");
  if (expr.length > 200) throw new CalcError("expresión demasiado larga", "tooLong");
  const value = new Parser(tokenize(expr)).parse();
  // ROMPER F2-5 (2026-12-21): NaN no es «demasiado grande»: es que la
  // cuenta no tiene resultado real (la raíz cúbica de un negativo por
  // la vía de Math.pow, «(-8)^(1/3)»). tooLarge/nonFinite queda solo
  // para los infinitos («10^1000»).
  if (Number.isNaN(value)) throw new CalcError("sin resultado real", "noRealResult");
  if (!Number.isFinite(value)) throw new CalcError("resultado no finito", "nonFinite");
  return value;
}

/**
 * true si lo que se muestra no es el valor exacto: un entero demasiado
 * grande para ser exacto, o un decimal que formatNumber recorta
 * (1/3 → 0,3333333333; √2). El ruido de coma flotante (0,1 + 0,2 =
 * 0,30000000000000004 → 0,3) no cuenta: el resultado real es 0,3.
 * Antes «1/3 = 0,3333333333» se presentaba como exacto.
 */
export function isApproximate(value: number): boolean {
  if (Number.isInteger(value)) return !Number.isSafeInteger(value);
  if (!Number.isFinite(value)) return false;
  // La misma regla de recorte que formatNumber para los no enteros.
  const fixed = Number(value.toFixed(10));
  const shown = fixed === 0 ? Number(value.toPrecision(6)) : fixed;
  return Math.abs(shown - value) > 1e-12 * Math.max(1, Math.abs(value));
}

/** Formatea un número para mostrarlo: recorta decimales flotantes. */
export function formatNumber(value: number): string {
  // Más allá de 2^53 un double ya no representa cada entero: se muestran 15
  // cifras significativas (las que sí son exactas) en vez de unas últimas
  // cifras inventadas. isApproximate() dice cuándo usar "≈".
  if (isApproximate(value)) return String(Number(value.toPrecision(15)));
  if (Number.isInteger(value)) return String(value);
  // 10 decimales significativos como máximo, sin ceros de relleno.
  const fixed = String(Number(value.toFixed(10)));
  // Auditoría completa 2026-10-31 (F1 B-1): por debajo de 1e-10 el
  // redondeo a 10 decimales colapsa a «0» y la calculadora afirmaba
  // que el resultado era cero. Se cae a notación con cifras
  // significativas (1e-11 se muestra como 1e-11), nunca a cero falso.
  if (fixed === "0" && value !== 0) return String(Number(value.toPrecision(6)));
  return fixed;
}
