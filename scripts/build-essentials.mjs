#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// La enciclopedia que trae NIDO (assets/essentials): el principio de cada
// artículo de Wikipedia de topics.txt, en español, inglés y portugués, con los
// otros nombres por los que se le conoce (sus redirecciones). Se corre en un
// ordenador con internet; la app nunca lo hace.
//
//   node scripts/build-essentials.mjs            escribe es.json, en.json y pt.json
//   node scripts/build-essentials.mjs --vital    añade a topics.txt los que falten del nivel 3 de artículos vitales
//
// Texto de Wikipedia, CC BY-SA 4.0. Cada entrada: {q, t, b, a}: su número en
// Wikidata, título, texto y otros nombres. La fuente se compone con el idioma
// y el título (src/rag/essentials.ts).
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanIntro, fold, pickAliases } from "./lib/essentials-lib.mjs";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "essentials");
const TOPICS = path.join(DIR, "topics.txt");
const LANGS = ["es", "en", "pt"];
/** Con menos, no hay artículo que contar. */
const MIN_BODY = 60;
const UA = { "User-Agent": "NIDO-essentials/1.0 (https://github.com/Nido007-cmyk/Nido)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(host, params, attempt = 1) {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  try {
    const res = await fetch(url, { headers: UA });
    const data = res.ok ? await res.json() : null;
    if (data && !data.error) return data;
    throw new Error(data?.error?.code ?? `HTTP ${res.status}`);
  } catch (e) {
    if (attempt > 7) throw e;
    await sleep(1500 * attempt);
    return api(host, params, attempt + 1);
  }
}
const chunk = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const readTopics = () => readFileSync(TOPICS, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

/** Título → número de Wikidata, siguiendo redirecciones. En topics.txt van en inglés; «es:» y «pt:» son de esa Wikipedia. */
async function wikidataIds(topics) {
  const out = new Map();
  for (const lang of LANGS) {
    const own = topics.filter((t) => (/^(es|pt):/.exec(t)?.[1] ?? "en") === lang);
    for (const [t, q] of await idsIn(lang, own.map((t) => t.replace(/^(?:es|pt):/, "")))) out.set(lang === "en" ? t : `${lang}:${t}`, q);
  }
  return out;
}

async function idsIn(lang, titles) {
  const out = new Map();
  for (const part of chunk(titles, 50)) {
    const { query } = await api(`${lang}.wikipedia.org`, { action: "query", titles: part.join("|"), redirects: "1", prop: "pageprops", ppprop: "wikibase_item|disambiguation" });
    const to = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((r) => [r.from, r.to]));
    const page = new Map(query.pages.map((p) => [p.title, p]));
    for (const t of part) {
      let name = t;
      for (let i = 0; i < 4 && to.has(name); i++) name = to.get(name);
      const p = page.get(name);
      if (!p?.pageprops?.wikibase_item) console.log(`sin artículo: ${lang}:${t}`);
      else if ("disambiguation" in p.pageprops) console.log(`desambiguación: ${lang}:${t}`);
      else out.set(t, p.pageprops.wikibase_item);
    }
  }
  return out;
}

async function siteTitles(ids) {
  const out = new Map();
  for (const part of chunk(ids, 50)) {
    const { entities } = await api("www.wikidata.org", { action: "wbgetentities", ids: part.join("|"), props: "sitelinks", sitefilter: LANGS.map((l) => `${l}wiki`).join("|") });
    for (const [q, e] of Object.entries(entities)) out.set(q, Object.fromEntries(LANGS.map((l) => [l, e.sitelinks?.[`${l}wiki`]?.title])));
  }
  return out;
}

async function intros(lang, titles) {
  const out = new Map();
  for (const part of chunk(titles, 20)) {
    let cont = {};
    do {
      const data = await api(`${lang}.wikipedia.org`, { action: "query", titles: part.join("|"), prop: "extracts|redirects", exintro: "1", explaintext: "1", exlimit: "20", rdlimit: "max", rdnamespace: "0", ...cont });
      for (const p of data.query.pages) {
        const e = out.get(p.title) ?? { text: "", names: [] };
        if (p.extract) e.text = p.extract;
        for (const r of p.redirects ?? []) e.names.push(r.title);
        out.set(p.title, e);
      }
      cont = data.continue ?? null;
    } while (cont);
    await sleep(60);
  }
  // A unas pocas páginas el primer servicio les devuelve el texto vacío: el resumen sí lo trae.
  for (const [title, e] of out) {
    if (e.text.trim().length >= MIN_BODY) continue;
    const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, { headers: UA }).catch(() => null);
    const page = res?.ok ? await res.json().catch(() => null) : null;
    if (page?.type === "standard" && page.extract) e.text = page.extract;
    await sleep(120);
  }
  return out;
}

async function vital() {
  const have = new Set(readTopics());
  const found = [];
  for (const page of ["Wikipedia:Vital articles/Level/3", "Wikipedia:Vital articles/Level 3", "Wikipedia:Vital articles"]) {
    const data = await api("en.wikipedia.org", { action: "parse", page, prop: "links", redirects: "1" }).catch(() => null);
    const links = (data?.parse?.links ?? []).filter((l) => l.ns === 0 && l.exists).map((l) => l.title);
    console.log(page, links.length);
    if (links.length > 800) {
      found.push(...links);
      break;
    }
  }
  const more = [...new Set(found)].filter((t) => !have.has(t)).sort();
  if (more.length) writeFileSync(TOPICS, `${readFileSync(TOPICS, "utf8").trimEnd()}\n\n# Artículos vitales de Wikipedia, nivel 3\n${more.join("\n")}\n`);
  console.log(`vitales añadidos: ${more.length}`);
}

async function main() {
  if (process.argv.includes("--vital")) await vital();
  const topics = readTopics();
  const ids = await wikidataIds(topics);
  const extra = JSON.parse(readFileSync(path.join(DIR, "names.json"), "utf8"));
  const order = [...new Set(topics.map((t) => ids.get(t)).filter(Boolean))];
  const titles = await siteTitles(order);
  // «es:Vela (iluminación)» en topics.txt es también un nombre de ese tema.
  const typed = new Map();
  for (const [t, q] of ids) {
    const m = /^(es|pt):(.+)$/.exec(t);
    if (m) typed.set(`${m[1]}:${q}`, [...(typed.get(`${m[1]}:${q}`) ?? []), m[2].replace(/\s*\([^)]*\)$/, "")]);
  }
  for (const lang of LANGS) {
    const of = order.filter((q) => titles.get(q)?.[lang]);
    const texts = await intros(lang, of.map((q) => titles.get(q)[lang]));
    // --raw: también los textos sin limpiar, para afinar la limpieza sin volver a bajarlos.
    if (process.argv.includes("--raw")) writeFileSync(`${lang}.raw.json`, JSON.stringify(of.map((q) => [q, titles.get(q)[lang], texts.get(titles.get(q)[lang])])));
    const taken = new Set(of.map((q) => titles.get(q)[lang].toLowerCase()));
    const rows = [];
    for (const q of of) {
      const t = titles.get(q)[lang];
      const e = texts.get(t);
      const b = cleanIntro(e?.text ?? "");
      if (b.length < MIN_BODY) {
        console.log(`${lang}: texto corto: ${t} (${b.length})`);
        continue;
      }
      // Los nombres de la calle que Wikipedia no tiene como redirección van delante.
      const mine = [...(extra[lang]?.[t] ?? []), ...(typed.get(`${lang}:${q}`) ?? [])].filter((n) => fold(n) !== fold(t));
      delete extra[lang]?.[t];
      rows.push({ q, t, b, a: [...mine, ...pickAliases(t, e.names, taken).filter((n) => !mine.some((m) => fold(m) === fold(n)))] });
    }
    for (const t of Object.keys(extra[lang] ?? {})) console.log(`${lang}: names.json nombra «${t}», que no está`);
    const json = `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`;
    writeFileSync(path.join(DIR, `${lang}.json`), json);
    console.log(`${lang}: ${rows.length} artículos de ${order.length}, ${(json.length / 1e6).toFixed(2)} MB`);
  }
}

await main();
