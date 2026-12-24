#!/usr/bin/env node
// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// En el teléfono, las rutas y los nombres de calle los busca el motor en
// Kotlin (modules/nido-geo, StreetGraph.kt y StreetEngine.kt), fuera del hilo
// de la pantalla. Las reglas, sus pruebas y los textos de cada paso están en
// TypeScript (src/maps/routing.ts y search.ts). Este script comprueba que los
// dos dicen lo mismo:
//   1. inventa una ciudad con calles torcidas, sentidos únicos, sendas solo a
//      pie, patios cerrados, carreteras largas y rectas y nombres con tildes;
//   2. pide cientos de rutas y de búsquedas a los dos;
//   3. exige la misma ruta, paso a paso y punto a punto.
//
// Necesita kotlinc y java. Uso:
//   KOTLINC=/ruta/a/kotlinc node scripts/check-streets-parity.mjs [carpeta]
// Con una carpeta (v.bin, e.bin, el.bin, g.bin y names.bin de un mapa de
// verdad) usa esa red en vez de la inventada.
// Sin kotlinc: dice SKIP y sale con 0 (el CI lo descarga y lo corre).

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const kotlinc = process.env.KOTLINC || "kotlinc";
try {
  execFileSync(kotlinc, ["-version"], { stdio: "ignore" });
} catch {
  console.log("check-streets-parity: SKIP (no hay kotlinc; define KOTLINC)");
  process.exit(0);
}

// Los módulos de la app se importan sin extensión.
registerHooks({
  resolve: (specifier, context, next) => next(/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier) ? `${specifier}.ts` : specifier, context),
});
const load = (p) => import(pathToFileURL(join(ROOT, p)).href);
const { buildNetwork, decodeGraph, routeBetween, routeFromNative, withTail, ROUTE_CLASSES, FLAG_FOOT, FLAG_CAR_FWD, FLAG_CAR_BWD } = await load("src/maps/routing.ts");
const { fold, orderHits, searchScored, streetIndex } = await load("src/maps/search.ts");

/** Números al azar, siempre los mismos. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = seeded(20261221);
const LAT0 = 32.6;
const LON0 = -117.2;
const N = 46;
const STEP = 0.0013;
const ISLE = { lat: LAT0 - 0.06, lon: LON0 };

function city() {
  const v = [];
  const e = [];
  const el = [];
  const g = [];
  const names = [];
  const nameId = (n) => (names.includes(n) ? names.indexOf(n) : names.push(n) - 1);
  const e7 = (x) => Math.round(x * 1e7);
  const vertex = (la, lo) => v.push(e7(la), e7(lo)) / 2 - 1;
  const meters = (a, b) => {
    const r = Math.PI / 180;
    const h = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
    return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
  };
  const at = (i) => [v[2 * i] / 1e7, v[2 * i + 1] / 1e7];
  const edge = (a, b, name, cls, flags, bends = 0) => {
    const [p, q] = [at(a), at(b)];
    const pts = [];
    for (let k = 1; k <= bends; k++) {
      const t = k / (bends + 1);
      pts.push([p[0] + t * (q[0] - p[0]) + (rnd() - 0.5) * STEP * 0.3, p[1] + t * (q[1] - p[1]) + (rnd() - 0.5) * STEP * 0.3]);
    }
    e.push(a, b, name ? nameId(name) : -1, g.length / 2, pts.length, (ROUTE_CLASSES.indexOf(cls) << 8) | flags);
    let len = 0;
    let last = p;
    for (const x of [...pts.map(([la, lo]) => [e7(la) / 1e7, e7(lo) / 1e7]), q]) {
      len += meters(last, x);
      last = x;
    }
    el.push(len);
    for (const [la, lo] of pts) g.push(e7(la), e7(lo));
  };
  const BOTH = FLAG_FOOT | FLAG_CAR_FWD | FLAG_CAR_BWD;
  const id = (i, j) => i * N + j;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) vertex(LAT0 + (i + (rnd() - 0.5) * 0.5) * STEP, LON0 + (j + (rnd() - 0.5) * 0.5) * STEP);
  const kinds = ["residential", "residential", "residential", "tertiary", "secondary", "primary", "service", "footway", "path", "steps", "living_street"];
  const words = ["Peñasco", "Única", "Ñandú", "São João", "Straße", "Mission", "Balboa", "El Cajón", "Río", "Über", "Coração", "Island"];
  const street = (axis, k) => `${axis} ${words[k % words.length]} ${k}`;
  const add = (a, b, name) => {
    if (rnd() < 0.08) return; // calles que faltan
    const cls = kinds[Math.floor(rnd() * kinds.length)];
    const onlyFoot = ["footway", "path", "steps"].includes(cls);
    const oneWay = rnd() < 0.2;
    edge(a, b, rnd() < 0.15 ? "" : name, cls, onlyFoot ? FLAG_FOOT : oneWay ? FLAG_FOOT | FLAG_CAR_FWD : BOTH, Math.floor(rnd() * 4));
  };
  for (let i = 0; i < N; i++) for (let j = 0; j + 1 < N; j++) add(id(i, j), id(i, j + 1), street("Calle", i));
  for (let j = 0; j < N; j++) for (let i = 0; i + 1 < N; i++) add(id(i, j), id(i + 1, j), street("Avenida", j));
  // Patios cerrados: un tramo suelto en medio de una manzana.
  for (let k = 0; k < 60; k++) {
    const la = LAT0 + rnd() * N * STEP;
    const lo = LON0 + rnd() * N * STEP;
    edge(vertex(la, lo), vertex(la + STEP * 0.2, lo), "", "service", BOTH);
  }
  // Una autopista que cruza la ciudad con entradas, y una recta de 30 km hacia el desierto.
  let last = -1;
  for (let j = 0; j < N; j += 5) {
    const here = vertex(LAT0 + (N / 2) * STEP + 0.0004, LON0 + j * STEP);
    if (last >= 0) edge(last, here, "Autopista 5", "motorway", FLAG_CAR_FWD | FLAG_CAR_BWD, 2);
    edge(here, id(Math.floor(N / 2), j), "", "motorway_link", FLAG_CAR_FWD | FLAG_CAR_BWD);
    last = here;
  }
  const far = vertex(LAT0 + 0.02, LON0 + N * STEP + 0.32);
  edge(id(15, N - 1), far, "Carretera del Desierto", "secondary", BOTH);
  // Una isla con sus calles y sin puente: ahí no hay ruta que valga.
  const isle = [0, 1, 2].map((k) => vertex(ISLE.lat + k * STEP, ISLE.lon));
  edge(isle[0], isle[1], "Calle de la Isla", "residential", BOTH);
  edge(isle[1], isle[2], "Calle de la Isla", "residential", BOTH);
  const bytes = (a, C) => Buffer.from(new C(a).buffer);
  return { v: bytes(v, Int32Array), e: bytes(e, Int32Array), el: bytes(el, Float32Array), g: bytes(g, Int32Array), names: Buffer.from(JSON.stringify(names)) };
}

const real = process.argv[2];
const PARTS = ["v", "e", "el", "g", "names"];
const parts = real ? Object.fromEntries(PARTS.map((p) => [p, readFileSync(join(real, `${p}.bin`))])) : city();
const dir = mkdtempSync(join(tmpdir(), "streets-parity-"));
for (const p of PARTS) {
  if (real) copyFileSync(join(real, `${p}.bin`), join(dir, `${p}.bin`));
  else writeFileSync(join(dir, `${p}.bin`), parts[p]);
}
const net = buildNetwork(decodeGraph(Object.fromEntries(PARTS.map((p) => [p, new Uint8Array(parts[p])]))));
const { vLat, vLon } = net.graph;

const asks = [];
const anywhere = () => {
  // Cerca de un cruce cualquiera, y de vez en cuando lejos de todo.
  const k = Math.floor(rnd() * vLat.length);
  const off = rnd() < 0.05 ? 0.05 : 0.003;
  return { lat: vLat[k] + (rnd() - 0.5) * off, lon: vLon[k] + (rnd() - 0.5) * off };
};
const ROUTES = real ? 60 : 400;
for (let k = 0; k < ROUTES; k++) asks.push({ kind: "route", from: anywhere(), to: anywhere(), mode: k % 2 ? "car" : "foot" });
if (!real) {
  asks.push({ kind: "route", from: { lat: LAT0 + 0.0215, lon: LON0 + N * STEP + 0.16 }, to: { lat: LAT0 + 0.03, lon: LON0 + 0.03 }, mode: "foot" });
  for (const mode of ["foot", "car"]) asks.push({ kind: "route", from: { lat: LAT0 + 0.03, lon: LON0 + 0.03 }, to: ISLE, mode });
}
const QUERIES = real
  ? ["mission", "el cajon", "calle", "avenida", "5th", "san", "camino del rio", "zz", "x"]
  : ["penasco", "UNICA", "nandu 2", "sao joao", "strasse", "Straße", "mission", "balb", "cajón", "rio", "uber", "coracao", "ala", "5", "calle", "av", "autopista", "¡!", "zzz"];
for (const q of QUERIES) asks.push({ kind: "search", q, from: anywhere() });
const TRICKY = ["", "  Calle   Única, 12-B ", "ÅNGSTRÖM", "Große Straße", "नमस्ते दुनिया", "شَارِع", "東京都 １２", "I\u0307stanbul", "🚒 Bomberos №5", "½ Milla", "e\u0301", "Ⅳ Ejército", "O’Farrell", "a\u200bb"];
for (const s of TRICKY) asks.push({ kind: "fold", s });
writeFileSync(
  join(dir, "ask.txt"),
  asks
    .map((a) =>
      a.kind === "route"
        ? ["route", a.from.lat, a.from.lon, a.to.lat, a.to.lon, a.mode].join("\t")
        : a.kind === "search"
          ? ["search", a.q, a.from.lat, a.from.lon].join("\t")
          : ["fold", a.s].join("\t"),
    )
    .join("\n"),
);

const jar = join(dir, "parity.jar");
const KT = join(ROOT, "modules/nido-geo/android/src/main/java/expo/modules/nidogeo");
execFileSync(kotlinc, [join(KT, "StreetGraph.kt"), join(KT, "StreetEngine.kt"), join(ROOT, "scripts/streets-parity/ParityMain.kt"), "-include-runtime", "-d", jar], { stdio: "inherit" });
execFileSync("java", ["-Dfile.encoding=UTF-8", "-cp", jar, "expo.modules.nidogeo.ParityMainKt", dir], { stdio: "inherit" });
const answers = readFileSync(join(dir, "answers.jsonl"), "utf8").trimEnd().split("\n").map((l) => JSON.parse(l));
if (answers.length !== asks.length) throw new Error(`${answers.length} respuestas para ${asks.length} preguntas`);

const near = (what, a, b, tol) => {
  if (!(Math.abs(a - b) <= tol)) throw new Error(`${what}: TypeScript ${a}, Kotlin ${b}`);
};
const same = (what, a, b) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}:\n  TypeScript ${JSON.stringify(a)}\n  Kotlin     ${JSON.stringify(b)}`);
};
const count = {};
let points = 0;
const streets = streetIndex(net.graph);
for (let k = 0; k < asks.length; k++) {
  const a = asks[k];
  const b = answers[k];
  if (a.kind === "fold") {
    same(`fold ${JSON.stringify(a.s)}`, fold(a.s), b);
  } else if (a.kind === "search") {
    const mine = orderHits(searchScored(a.q, [], streets, (x) => x), a.from, 8);
    same(`buscar «${a.q}»`, mine.map((h) => [h.name, h.lat, h.lon]), b.map((h) => [h.name, h.lat, h.lon]));
    count[mine.length > 0 ? "búsquedas con aciertos" : "búsquedas sin aciertos"] = (count[mine.length > 0 ? "búsquedas con aciertos" : "búsquedas sin aciertos"] ?? 0) + 1;
  } else {
    const what = `ruta ${k} ${a.mode} ${JSON.stringify([a.from, a.to])}`;
    const mine = await routeBetween(net, a.from, a.to, a.mode);
    // MN-7: la app pone a la ruta nativa el mismo trozo final en recto que
    // routeBetween (packRouter.ts); aquí igual, para comparar lo mismo.
    const raw = b.status === "ok" ? routeFromNative(a.mode, b.legs, b.points, b.names) : null;
    const theirs = raw ? withTail(raw, a.to) : null;
    same(`${what}, resultado`, mine.status, theirs ? "ready" : b.status === "ok" ? "no-route" : b.status);
    count[mine.status] = (count[mine.status] ?? 0) + 1;
    if (mine.status !== "ready") continue;
    near(`${what}, metros`, mine.route.meters, theirs.meters, 1e-6);
    near(`${what}, segundos`, mine.route.seconds, theirs.seconds, 1e-6);
    same(`${what}, pasos`, mine.route.steps.map((s) => [s.kind, s.street]), theirs.steps.map((s) => [s.kind, s.street]));
    if (mine.route.points.length !== theirs.points.length) throw new Error(`${what}: ${mine.route.points.length} y ${theirs.points.length} puntos`);
    mine.route.points.forEach((p, i) => {
      near(`${what}, punto ${i}`, p.lat, theirs.points[i].lat, 1e-9);
      near(`${what}, punto ${i}`, p.lon, theirs.points[i].lon, 1e-9);
    });
    points += mine.route.points.length;
  }
}
if (!real) for (const must of ["ready", "off-network", "no-route"]) if (!count[must]) throw new Error(`la ciudad inventada no dio ningún caso «${must}»`);
console.log(`PASS: StreetEngine.kt = routing.ts en ${asks.length} preguntas (${Object.entries(count).map(([s, n]) => `${n} ${s}`).join(", ")}; ${points} puntos)`);
