#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Censo de reglas por idioma de los enrutadores (auditoría de la casa
 * sobre la 0.1.146, A-04). La casa contó a mano las variantes que
 * disparan rutas y encontró huecos: NIDO_SEND_RULES tenía 9 formas en
 * español e inglés y 5 en portugués; MEMORY_FORGET_RULES, 4 en español
 * y 2 en inglés y portugués. Un hueco así no rompe ninguna prueba: la
 * frase del idioma corto simplemente cae al modelo.
 *
 * Este barrido lee cada tabla de reglas de src/agent/loop con el árbol
 * sintáctico de TypeScript (no con expresiones regulares sobre el texto,
 * que se confunden con las comillas dentro de los patrones), cuenta las
 * entradas `lang: "es" | "en" | "pt"` y exige paridad. Las asimetrías
 * que la gramática justifica quedan declaradas abajo con su número
 * EXACTO y su razón: si alguien añade o quita una regla en una de esas
 * tablas, el barrido falla y obliga a revisar la razón.
 *
 * Uso: node scripts/check-rule-census.mjs [--github] [--print]
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const LANGS = ["es", "en", "pt"];

/**
 * Asimetrías declaradas. Clave «archivo:tabla». Cada una con su número
 * exacto por idioma y la razón gramatical.
 */
export const DECLARED_ASYMMETRIES = {
  "toolRouter.ts:WEEKDAY_RULES": {
    counts: { es: 1, en: 2, pt: 1 },
    why: "el inglés escribe la fecha en dos órdenes («the 5th of May» y «May 5th»); es y pt solo usan día-mes",
  },
  "toolRouter.ts:NOTE_SAVE_RULES": {
    counts: { es: 2, en: 1, pt: 1 },
    why: "«nota: …» se escribe igual en es y pt: una sola regla marcada es y settleSharedLang fija el idioma; el inglés cubre «note: …» en su regla general",
  },
  "toolRouter.ts:NOTE_READ_RULES": {
    counts: { es: 1, en: 2, pt: 1 },
    why: "el inglés pone el nombre antes de «note» («read the recipe note»); es y pt no tienen ese orden",
  },
  "toolRouter.ts:titleRem": {
    counts: { es: 2, en: 3, pt: 2 },
    why: "el inglés pone el nombre antes de «reminder» («delete the dentist reminder»)",
  },
  "toolRouter.ts:titleNote": {
    counts: { es: 2, en: 3, pt: 2 },
    why: "el inglés pone el nombre antes de «note» («delete the birthday note»)",
  },
  "toolRouter.ts:CAL_CREATE_RULES": {
    counts: { es: 2, en: 2, pt: 3 },
    why: "el portugués separa en otra regla los verbos «marca/marque/agenda» + sustantivo; en es «agenda» ya está en la primera regla",
  },
  "toolRouter.ts:CURRENCY_RULES": {
    counts: { es: 5, en: 4, pt: 4 },
    why: "«cuánto vale/cuesta X» necesita su propia regla en español; «how much» y «quanto» ya cubren ese orden en sus reglas generales",
  },
  "contactRouter.ts:FIND_PATTERNS": {
    counts: { es: 3, en: 4, pt: 3 },
    why: "el posesivo inglés («Ana's number») no existe en es ni pt",
  },
};

/** Cuenta, por tabla, las entradas con `lang: "<idioma>"` de un archivo. */
export function censusOf(fileName, text) {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const tables = {};
  const visit = (n) => {
    if (ts.isVariableDeclaration(n) && n.initializer && ts.isArrayLiteralExpression(n.initializer)) {
      const counts = {};
      for (const el of n.initializer.elements) {
        if (!ts.isObjectLiteralExpression(el)) continue;
        for (const p of el.properties) {
          if (ts.isPropertyAssignment(p) && p.name.getText(sf) === "lang" && ts.isStringLiteral(p.initializer)) {
            counts[p.initializer.text] = (counts[p.initializer.text] ?? 0) + 1;
          }
        }
      }
      if (Object.keys(counts).length) tables[n.name.getText(sf)] = counts;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return tables;
}

const norm = (c) => Object.fromEntries(LANGS.map((l) => [l, c[l] ?? 0]));

/**
 * Compara el censo con la regla: paridad exacta salvo asimetría
 * declarada con los mismos números. Devuelve la lista de problemas.
 */
export function checkCensus(census, declared = DECLARED_ASYMMETRIES) {
  const problems = [];
  const seen = new Set();
  for (const [key, raw] of Object.entries(census)) {
    const c = norm(raw);
    const d = declared[key];
    if (d) {
      seen.add(key);
      const want = norm(d.counts);
      if (LANGS.some((l) => c[l] !== want[l])) {
        problems.push(`${key}: censo ${JSON.stringify(c)} distinto del declarado ${JSON.stringify(want)}; revisa la razón («${d.why}») y añade la gemela que falte o actualiza la declaración`);
      }
      continue;
    }
    if (LANGS.some((l) => c[l] === 0)) {
      problems.push(`${key}: sin reglas en ${LANGS.filter((l) => c[l] === 0).join(", ")} ${JSON.stringify(c)}`);
    } else if (c.es !== c.en || c.es !== c.pt) {
      problems.push(`${key}: sin paridad ${JSON.stringify(c)}; añade las gemelas que faltan o declara la asimetría con su razón`);
    }
  }
  for (const key of Object.keys(declared)) {
    if (!seen.has(key)) problems.push(`${key}: asimetría declarada para una tabla que ya no existe; bórrala`);
  }
  return problems;
}

/** Censo de todos los enrutadores de src/agent/loop (sin pruebas). */
export function routerCensus(root) {
  const dir = join(root, "src", "agent", "loop");
  const census = {};
  for (const f of readdirSync(dir).sort()) {
    if (!f.endsWith(".ts") || f.endsWith(".test.ts") || f.endsWith(".d.ts")) continue;
    const tables = censusOf(f, readFileSync(join(dir, f), "utf8"));
    for (const [name, counts] of Object.entries(tables)) census[`${f}:${name}`] = counts;
  }
  return census;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const census = routerCensus(root);
  const totals = { es: 0, en: 0, pt: 0 };
  for (const c of Object.values(census)) for (const l of LANGS) totals[l] += c[l] ?? 0;
  if (process.argv.includes("--print")) {
    for (const [k, c] of Object.entries(census)) console.log(`${k} ${JSON.stringify(norm(c))}`);
  }
  console.log(`censo de reglas: ${Object.keys(census).length} tablas; es ${totals.es}, en ${totals.en}, pt ${totals.pt}`);
  const problems = checkCensus(census);
  for (const p of problems) {
    console.error(process.argv.includes("--github") ? `::error title=censo de reglas::${p}` : `✗ ${p}`);
  }
  if (problems.length) process.exit(1);
  console.log("✓ paridad de reglas por idioma (asimetrías declaradas con su razón)");
}
