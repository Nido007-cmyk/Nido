/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * build-tokens.mjs: el generador del sistema visual común de NIDO.
 *
 * Lee tokens/nido.tokens.json (idéntico en los repos Nido y
 * nido-pc-dev) y escribe lo que consume cada app:
 *
 *   móvil  → src/ui/theme/tokens.generated.ts
 *   PC     → la zona marcada de los dos bloques de tema de
 *            app/src/index.css (entre «tokens:inicio» y «tokens:fin»)
 *
 * El fichero es el mismo en los dos repos: detecta cuál es por lo que
 * encuentra en disco. Sin dependencias, para que corra con Node solo.
 *
 *   node scripts/build-tokens.mjs           escribe lo generado
 *   node scripts/build-tokens.mjs --check   falla si lo generado no coincide
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const TOKENS_PATH = join(ROOT, "tokens", "nido.tokens.json");
export const RN_OUT = join(ROOT, "src", "ui", "theme", "tokens.generated.ts");
export const CSS_OUT = join(ROOT, "app", "src", "index.css");

export const CSS_BEGIN = "/* tokens:inicio (generado desde tokens/nido.tokens.json con scripts/build-tokens.mjs; no se edita a mano) */";
export const CSS_END = "/* tokens:fin */";

/** Huella sha256 del texto del JSON, tal cual está en disco. */
export function tokensHash(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function readTokens() {
  const text = readFileSync(TOKENS_PATH, "utf8");
  return { text, json: JSON.parse(text), hash: tokensHash(text) };
}

const REF = /^\{([^}]+)\}$/;

/**
 * Resuelve las tres capas para un tema: base → con significado →
 * componente. Cada referencia {x} se busca primero entre los tokens con
 * significado del tema y después entre los colores base.
 */
export function resolveTheme(json, mode) {
  const semantic = json.semantic[mode];
  if (!semantic) throw new Error(`tema desconocido: ${mode}`);
  const out = {};
  const lookup = (name, seen = new Set()) => {
    if (seen.has(name)) throw new Error(`referencia circular en ${name}`);
    seen.add(name);
    let raw;
    if (name in json.component) raw = json.component[name];
    else if (name in semantic) raw = semantic[name];
    else if (name in json.primitive) raw = json.primitive[name];
    else throw new Error(`token desconocido: ${name}`);
    const m = REF.exec(raw);
    return m ? lookup(m[1], seen) : raw;
  };
  for (const name of Object.keys(semantic)) out[name] = lookup(name);
  for (const name of Object.keys(json.component)) out[name] = lookup(name);
  for (const [name, value] of Object.entries(out)) {
    if (!/^#[0-9A-F]{6}$/.test(value)) throw new Error(`${mode}.${name} no es un color #RRGGBB en mayúsculas: ${value}`);
  }
  return out;
}

// ------------------------------------------------------------------
// Contraste (fórmula WCAG 2.x)
// ------------------------------------------------------------------

function channel(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex) {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(h.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Cada pareja declarada en json.contrast, medida en los dos temas. */
export function contrastReport(json) {
  const rows = [];
  for (const mode of ["light", "dark"]) {
    const t = resolveTheme(json, mode);
    for (const pair of json.contrast) {
      for (const bg of pair.on) {
        if (!(pair.fg in t) || !(bg in t)) throw new Error(`pareja con token desconocido: ${pair.fg} / ${bg}`);
        const ratio = contrastRatio(t[pair.fg], t[bg]);
        rows.push({ mode, fg: pair.fg, bg, ratio, min: pair.min, ok: ratio >= pair.min });
      }
    }
  }
  return rows;
}

// ------------------------------------------------------------------
// Salida del móvil (React Native)
// ------------------------------------------------------------------

function toCamel(name) {
  return name.replace(/\.([a-zA-Z0-9])/g, (_, c) => c.toUpperCase());
}

function themeObject(theme) {
  const o = {};
  for (const [k, v] of Object.entries(theme)) o[toCamel(k)] = v;
  return o;
}

export function buildRn(json, hash) {
  const { type, space, radius, elevation, motion, touch } = json;
  const data = {
    light: themeObject(resolveTheme(json, "light")),
    dark: themeObject(resolveTheme(json, "dark")),
    type,
    space,
    radius,
    elevation,
    motion,
    touch,
  };
  return [
    "/**",
    " * MIT License",
    " * Copyright (c) 2026 NIDO contributors",
    " * See LICENSE file for details.",
    " */",
    "",
    "/*",
    " * GENERADO por scripts/build-tokens.mjs desde tokens/nido.tokens.json.",
    " * No se edita a mano: se cambia el JSON (en los dos repos) y se regenera.",
    " */",
    "",
    `export const TOKENS_SHA256 = ${JSON.stringify(hash)};`,
    "",
    `export const nidoTokens = ${JSON.stringify(data, null, 2)} as const;`,
    "",
    "export type NidoThemeTokens = typeof nidoTokens.light;",
    "",
  ].join("\n");
}

// ------------------------------------------------------------------
// Salida de PC (variables CSS dentro de index.css)
// ------------------------------------------------------------------

/**
 * Los nombres de PC que ya consume la hoja se conservan (la hoja y su
 * guarda los usan); cada uno sale de un token con significado.
 */
export const CSS_COLOR_MAP = [
  ["--bg", "bg.page"],
  ["--card", "bg.surface"],
  ["--raised", "bg.raised"],
  ["--surface", "bg.raised"],
  ["--sunken", "bg.sunken"],
  ["--text", "text.primary"],
  ["--text-secondary", "text.secondary"],
  ["--muted", "text.tertiary"],
  ["--accent", "accent"],
  ["--accent-text", "accent.text"],
  ["--accent-ink", "text.onAccent"],
  ["--accent-soft", "accent.soft"],
  ["--amber", "warning.icon"],
  ["--amber-ink", "warning.text"],
  ["--warning-soft", "warning.soft"],
  ["--danger", "danger"],
  ["--danger-ink", "text.onDanger"],
  ["--danger-text", "danger.text"],
  ["--danger-soft", "danger.soft"],
  ["--border-subtle", "border.subtle"],
  ["--border", "border.default"],
  ["--border-elevated", "border.elevated"],
  ["--border-strong", "border.strong"],
  ["--focus-ring", "focus.ring"],
  ["--nido-ink", "icon.ink"],
  ["--nido-gold", "icon.gold"],
  ["--gold", "accent.gold"],
];

function shadow(e, rgb) {
  return e.opacity === 0 ? "none" : `0 ${e.y}px ${e.blur}px rgba(${rgb}, ${e.opacity})`;
}

// La escala de letra en CSS: el tamaño sigue a --font-scale (la escala
// de Ajustes, que App pone en :root), la interlínea va sin unidad para
// que crezca con él, y PC usa el cuerpo 16/24 de type.body.pc.
function typeLines(type) {
  const kebab = (k) => k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
  const lines = [];
  for (const [k, v] of Object.entries(type)) {
    if (!v || typeof v !== "object" || typeof v.size !== "number") continue;
    const size = v.pc?.size ?? v.size;
    const line = v.pc?.line ?? v.line;
    const name = kebab(k);
    lines.push(
      `    --type-${name}-size: calc(${size}px * var(--font-scale, 1));`,
      `    --type-${name}-line: ${Number((line / size).toFixed(3))};`,
      `    --type-${name}-weight: ${v.weight};`,
      `    --type-${name}-family: var(--font-${v.family});`,
    );
  }
  lines.push(`    --type-min-size: calc(${type.minSize}px * var(--font-scale, 1));`);
  return lines;
}

export function buildCssBlocks(json) {
  const light = resolveTheme(json, "light");
  const dark = resolveTheme(json, "dark");
  const colorLines = (t) => CSS_COLOR_MAP.map(([css, tok]) => `    ${css}: ${t[tok]};`);
  const { space, radius, elevation, motion, type } = json;
  const spaceKeys = Object.keys(space).filter((k) => /^\d+$/.test(k)).sort((a, b) => Number(a) - Number(b));
  const ink = light["text.primary"];
  const inkRgb = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)).join(", ");
  const day = [
    ...colorLines(light),
    ...spaceKeys.map((k) => `    --space-${k}: ${space[k]}px;`),
    `    --screen-gutter: ${space["screen.pc"]}px;`,
    ...Object.entries(radius).map(([k, v]) => `    --radius-${k}: ${v}px;`),
    `    --shadow-raised: ${shadow(elevation.raised, inkRgb)};`,
    `    --shadow-overlay: ${shadow(elevation.overlay, inkRgb)};`,
    `    --motion-hover: ${motion.fast}ms;`,
    `    --motion-surface: ${motion.base}ms;`,
    `    --motion-ceiling: ${motion.slow}ms;`,
    `    --motion-reduced: ${motion.reduced}ms;`,
    `    --motion-curve: ${motion.curve};`,
    `    --font-sans: "${type["family.sans"]}", system-ui, sans-serif;`,
    `    --font-serif: "${type["family.serif"]}", Georgia, serif;`,
    `    --font-mono: ui-monospace, "Cascadia Mono", "DejaVu Sans Mono", monospace;`,
    ...typeLines(type),
    `    --touch-target: ${json.touch.pc}px;`,
    `    --touch-target-narrow: ${json.touch.pcNarrow}px;`,
  ];
  const night = [
    ...colorLines(dark),
    // En oscuro no hay sombras: sube el tono de la superficie.
    ...(elevation.darkShadows ? [] : ["    --shadow-raised: none;", "    --shadow-overlay: none;"]),
  ];
  return { day, night };
}

/** Sustituye la zona marcada n-ésima (0 = :root, 1 = noche) de la hoja. */
export function applyCss(css, json) {
  const { day, night } = buildCssBlocks(json);
  const blocks = [day, night];
  let out = "";
  let rest = css;
  for (let i = 0; i < blocks.length; i++) {
    const b = rest.indexOf(CSS_BEGIN);
    const e = rest.indexOf(CSS_END, b);
    if (b < 0 || e < 0) throw new Error(`index.css no tiene la zona marcada ${i + 1} de 2`);
    out += rest.slice(0, b) + CSS_BEGIN + "\n" + blocks[i].join("\n") + "\n    ";
    rest = rest.slice(e);
  }
  if (rest.indexOf(CSS_BEGIN) >= 0) throw new Error("index.css tiene más de dos zonas marcadas");
  return out + rest;
}

// ------------------------------------------------------------------
// Ejecución
// ------------------------------------------------------------------

export function targets() {
  const out = [];
  // El móvil es el proyecto Expo (app.json en la raíz) con su tema.
  if (existsSync(join(ROOT, "app.json")) && existsSync(join(ROOT, "src", "ui", "theme", "colors.ts"))) out.push("rn");
  if (existsSync(CSS_OUT)) out.push("css");
  return out;
}

export function expected(target) {
  const { json, hash } = readTokens();
  if (target === "rn") return { path: RN_OUT, text: buildRn(json, hash) };
  return { path: CSS_OUT, text: applyCss(readFileSync(CSS_OUT, "utf8"), json) };
}

function main() {
  const check = process.argv.includes("--check");
  const { json } = readTokens();
  const failing = contrastReport(json).filter((r) => !r.ok);
  for (const r of failing) console.error(`contraste: ${r.mode} ${r.fg} sobre ${r.bg} = ${r.ratio.toFixed(2)} < ${r.min}`);
  if (failing.length) process.exit(1);
  let stale = 0;
  for (const t of targets()) {
    const { path, text } = expected(t);
    const now = existsSync(path) ? readFileSync(path, "utf8") : "";
    if (now === text) continue;
    if (check) {
      console.error(`desfasado: ${path}`);
      stale++;
    } else {
      writeFileSync(path, text);
      console.log(`escrito: ${path}`);
    }
  }
  if (stale) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
