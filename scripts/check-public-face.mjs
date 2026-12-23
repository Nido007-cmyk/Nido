#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * check-public-face.mjs — barrido de versión y huella de la cara pública.
 *
 * Verificación de la casa sobre la 0.1.142 (A-1, A-2, M-1, M-2, B-1): la
 * versión salió con los README del móvil, ARCHITECTURE, los README del PC
 * y la web anunciando versiones anteriores y sus huellas. Quien siguiera
 * el README descargaba un instalador viejo y su comprobación de huella
 * «pasaba» contra el archivo viejo. Este barrido es la cura permanente
 * (AGENTS.md, «Publishing a version», punto 9).
 *
 * Dos modos:
 *
 *  1. Sin argumentos (CI, en cada PR): lo que vive en este repo debe
 *     anunciar la versión de package.json. README.md y README.es.md
 *     (insignia y enlace de descarga, y ningún otro enlace a una release
 *     del móvil), ARCHITECTURE.md y ARCHITECTURE.es.md («(version X)»).
 *
 *  2. Cierre de la publicación (a mano, con los otros repos clonados al
 *     lado y la release ya publicada):
 *       node scripts/check-public-face.mjs \
 *         --apk-sha256 <hex del app-release.apk.sha256 de la release> \
 *         --pc-dir ../Nido008 --pc-dev-dir ../nido-pc-dev \
 *         --pc-version 0.1.4 \
 *         --pc-sha256 <hex del .exe.sha256 de la release del PC> \
 *         --site-dir ../salvorapacks-site
 *     Además de lo anterior comprueba: los README del PC (insignia,
 *     portada, instalador nombrado, huella y el enlace a la página de
 *     versiones del móvil, nunca a una release concreta), el
 *     README del repo de desarrollo del PC en su rama viva (instalador,
 *     release y huella), el
 *     enlace del móvil a la página de versiones del PC, la portada de la web (versión actual de
 *     Android y del PC) y la página de instalación (versión y huella del
 *     APK, también en el texto de respaldo sin JavaScript).
 *     Las huellas se copian del .sha256 de cada release, nunca de memoria.
 *
 * Sale 1 con la lista de lo que no cuadra; 0 si todo anuncia lo vigente.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) throw new Error(`argumento inesperado: ${a}`);
    const key = a.slice(2);
    const val = argv[i + 1];
    if (val === undefined || val.startsWith("--")) throw new Error(`falta el valor de --${key}`);
    out[key] = val;
    i++;
  }
  return out;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Enlaces a releases del móvil que no son la vigente. */
function staleMobileReleaseLinks(text, version) {
  const re = /Nido007-cmyk\/Nido\/releases\/tag\/v(\d+\.\d+\.\d+)-alpha/g;
  const bad = new Set();
  for (const m of text.matchAll(re)) if (m[1] !== version) bad.add(m[1]);
  return [...bad];
}

/** Enlaces a releases del PC que no son la vigente. */
function stalePcReleaseLinks(text, pcVersion) {
  const re = /Nido007-cmyk\/Nido008\/releases\/tag\/v(\d+\.\d+\.\d+)-alpha/g;
  const bad = new Set();
  for (const m of text.matchAll(re)) if (m[1] !== pcVersion) bad.add(m[1]);
  return [...bad];
}

/**
 * Las dos apps se enlazan por su página de versiones, no por una release
 * concreta (M-08 y P-07, 2026-12-21): una versión nombrada de la otra app
 * queda en falso en cuanto esa app publica.
 */
const SIBLING_PAGE = {
  pc: "https://github.com/Nido007-cmyk/Nido008/releases",
  mobile: "https://github.com/Nido007-cmyk/Nido/releases",
};

/** Enlaza la página de versiones misma, no una release que cuelga de ella. */
function linksReleasesPage(text, page) {
  return new RegExp(`${esc(page)}(?!/tag/)`).test(text);
}

/** Versiones de las releases concretas de `repo` que enlaza el texto. */
function releaseTags(text, repo) {
  const re = new RegExp(`Nido007-cmyk/${esc(repo)}/releases/tag/v(\\d+\\.\\d+\\.\\d+)-alpha`, "g");
  return [...new Set([...text.matchAll(re)].map((m) => m[1]))];
}

/**
 * Lo que vive en este repo. `read(rel)` devuelve el texto o null; así se
 * prueba sin disco.
 */
export function checkMobileRepo(read, version, pcVersion) {
  const problems = [];
  const badge = `${version.replace(/-/g, "--")}--alpha`;
  for (const file of ["README.md", "README.es.md"]) {
    const t = read(file);
    if (t === null) {
      problems.push(`${file}: no existe`);
      continue;
    }
    if (!t.includes(`releases/tag/v${version}-alpha`)) problems.push(`${file}: no enlaza la release v${version}-alpha`);
    if (!t.includes(badge)) problems.push(`${file}: la insignia no dice ${version}-alpha`);
    const stale = staleMobileReleaseLinks(t, version);
    if (stale.length) problems.push(`${file}: enlaza releases anteriores del móvil (${stale.join(", ")})`);
    if (pcVersion) {
      // M-08 (2026-12-21): el README no fija la versión del PC; enlaza su
      // página de versiones (lo guarda src/config/readmeHermana.test.ts).
      const pcTags = releaseTags(t, "Nido008");
      if (pcTags.length) problems.push(`${file}: enlaza una release concreta del PC (${pcTags.join(", ")}), no su página de versiones`);
      if (!linksReleasesPage(t, SIBLING_PAGE.pc)) problems.push(`${file}: no enlaza la página de versiones del PC`);
    }
  }
  for (const [file, label] of [
    ["ARCHITECTURE.md", "version"],
    ["ARCHITECTURE.es.md", "versión"],
  ]) {
    const t = read(file);
    if (t === null) {
      problems.push(`${file}: no existe`);
      continue;
    }
    const m = new RegExp(`\\(${label} (\\d+\\.\\d+\\.\\d+)\\)`).exec(t);
    if (!m) problems.push(`${file}: no dice «(${label} X)»`);
    else if (m[1] !== version) problems.push(`${file}: dice ${label} ${m[1]}, la vigente es ${version}`);
  }
  return problems;
}

/** README del PC (en el repo público del PC). */
export function checkPcReadmes(read, { mobileVersion, pcVersion, pcSha256 }) {
  const problems = [];
  const installer = `nido-pc.Windows.${pcVersion}.x64.exe`;
  for (const file of ["README.md", "README.es.md"]) {
    const t = read(file);
    if (t === null) {
      problems.push(`PC ${file}: no existe`);
      continue;
    }
    if (!t.includes(`releases/tag/v${pcVersion}-alpha`)) problems.push(`PC ${file}: no enlaza la release v${pcVersion}-alpha`);
    const stalePc = stalePcReleaseLinks(t, pcVersion);
    if (stalePc.length) problems.push(`PC ${file}: anuncia releases anteriores del PC (${stalePc.join(", ")})`);
    const installers = [...t.matchAll(/nido-pc\.Windows\.(\d+\.\d+\.\d+)\.x64\.exe/g)].map((m) => m[1]);
    if (!installers.includes(pcVersion)) problems.push(`PC ${file}: no nombra el instalador ${installer}`);
    const oldInstallers = [...new Set(installers.filter((v) => v !== pcVersion))];
    if (oldInstallers.length) problems.push(`PC ${file}: nombra instaladores anteriores (${oldInstallers.join(", ")})`);
    if (pcSha256 && !t.toLowerCase().includes(pcSha256.toLowerCase())) problems.push(`PC ${file}: no imprime la huella ${pcSha256.slice(0, 12)}… del instalador vigente`);
    const hashes = [...t.matchAll(/\b[0-9a-f]{64}\b/gi)].map((m) => m[0].toLowerCase());
    const otherHashes = [...new Set(hashes.filter((h) => !pcSha256 || h !== pcSha256.toLowerCase()))];
    if (pcSha256 && otherHashes.length) problems.push(`PC ${file}: imprime otras huellas (${otherHashes.map((h) => `${h.slice(0, 12)}…`).join(", ")})`);
    // P-07 (2026-12-21): el README del PC no fija la versión del móvil;
    // enlaza su página de versiones.
    const mobileTags = releaseTags(t, "Nido");
    if (mobileTags.length) problems.push(`PC ${file}: enlaza una release concreta del móvil (${mobileTags.join(", ")}), no su página de versiones`);
    if (!linksReleasesPage(t, SIBLING_PAGE.mobile)) problems.push(`PC ${file}: no enlaza la página de versiones del móvil`);
  }
  return problems;
}

/**
 * README del repo de desarrollo del PC (rama viva). Difiere del público
 * por diseño en su estructura, no en la versión: nombra el instalador
 * vigente, enlaza su release y su huella (orden del dueño, 2026-12-08;
 * nombraba el instalador de la 0.1.0).
 */
export function checkPcDevReadme(read, { pcVersion, pcSha256 }) {
  const problems = [];
  const t = read("README.md");
  if (t === null) return ["PC dev README.md: no existe"];
  const installers = [...t.matchAll(/nido-pc\.Windows\.(\d+\.\d+\.\d+)\.x64\.exe/g)].map((m) => m[1]);
  if (!installers.includes(pcVersion)) problems.push(`PC dev README.md: no nombra el instalador nido-pc.Windows.${pcVersion}.x64.exe`);
  const oldInstallers = [...new Set(installers.filter((v) => v !== pcVersion))];
  if (oldInstallers.length) problems.push(`PC dev README.md: nombra instaladores anteriores (${oldInstallers.join(", ")})`);
  const stale = stalePcReleaseLinks(t, pcVersion);
  if (stale.length) problems.push(`PC dev README.md: enlaza releases anteriores del PC (${stale.join(", ")})`);
  const hashes = [...new Set([...t.matchAll(/\b[0-9a-f]{64}\b/gi)].map((m) => m[0].toLowerCase()))];
  const other = hashes.filter((h) => h !== pcSha256.toLowerCase());
  if (other.length) problems.push(`PC dev README.md: imprime otras huellas (${other.map((h) => `${h.slice(0, 12)}…`).join(", ")})`);
  if (!hashes.includes(pcSha256.toLowerCase())) problems.push(`PC dev README.md: no imprime la huella ${pcSha256.slice(0, 12)}… del instalador vigente`);
  return problems;
}

/** La web: portada e instalación. */
export function checkSite(read, { mobileVersion, apkSha256, pcVersion, pcSha256 }) {
  const problems = [];
  const home = read("index.html");
  if (home === null) problems.push("web index.html: no existe");
  else {
    const stale = staleMobileReleaseLinks(home, mobileVersion);
    if (stale.length) problems.push(`web index.html: enlaza releases anteriores del móvil (${stale.join(", ")})`);
    if (!home.includes(`Nido007-cmyk/Nido/releases/tag/v${mobileVersion}-alpha`)) problems.push(`web index.html: no anuncia la release del móvil v${mobileVersion}-alpha`);
    // «La actual» de Android (la frase del PC lleva su propia versión).
    const oldCurrent = [...home.matchAll(/On Android, the current version is (\d+\.\d+\.\d+)-alpha|En Android, la versión actual es la (\d+\.\d+\.\d+)-alpha/g)]
      .map((m) => m[1] ?? m[2])
      .filter((v) => v !== mobileVersion);
    if (oldCurrent.length) problems.push(`web index.html: llama «actual» en Android a ${[...new Set(oldCurrent)].join(", ")}`);
    if (pcVersion) {
      const oldPc = [...home.matchAll(/NIDO PC is free and open source, and its current version is (\d+\.\d+\.\d+)-alpha|NIDO PC es gratis[^<]*?versión actual es la (\d+\.\d+\.\d+)-alpha/g)]
        .map((m) => m[1] ?? m[2])
        .filter((v) => v !== pcVersion);
      if (oldPc.length) problems.push(`web index.html: llama «actual» en el PC a ${[...new Set(oldPc)].join(", ")}`);
      const stalePc = stalePcReleaseLinks(home, pcVersion);
      if (stalePc.length) problems.push(`web index.html: enlaza releases anteriores del PC (${stalePc.join(", ")})`);
      if (pcSha256 && !home.toLowerCase().includes(pcSha256.toLowerCase())) problems.push(`web index.html: no imprime la huella del instalador del PC vigente`);
    }
  }
  const install = read("instalar-tu-pack/index.html");
  if (install === null) problems.push("web instalar-tu-pack/index.html: no existe");
  else {
    const data = /SALVORA_DATOS\.nido\s*=\s*\{\s*version:\s*"([^"]+)",\s*huella:\s*"([0-9a-f]{64})"/i.exec(install);
    if (!data) problems.push("web instalar-tu-pack: no encuentro window.SALVORA_DATOS.nido");
    else {
      if (data[1] !== mobileVersion) problems.push(`web instalar-tu-pack: SALVORA_DATOS.nido.version es ${data[1]}, la vigente es ${mobileVersion}`);
      if (apkSha256 && data[2].toLowerCase() !== apkSha256.toLowerCase()) problems.push(`web instalar-tu-pack: SALVORA_DATOS.nido.huella es ${data[2].slice(0, 12)}…, la del APK vigente es ${apkSha256.slice(0, 12)}…`);
    }
    for (const m of install.matchAll(/data-nido="version">([^<]*)</g)) {
      if (m[1] !== mobileVersion) problems.push(`web instalar-tu-pack: texto de respaldo de versión «${m[1]}»`);
    }
    for (const m of install.matchAll(/data-nido="huella">([^<]*)</g)) {
      if (apkSha256 && m[1].trim().toLowerCase() !== apkSha256.toLowerCase()) problems.push(`web instalar-tu-pack: texto de respaldo de huella ${m[1].trim().slice(0, 12)}…`);
    }
  }
  return problems;
}

const fileReader = (dir) => (rel) => {
  const p = join(dir, rel);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
};

function main(argv) {
  const opts = parseArgs(argv);
  const version = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
  const closing = Boolean(opts["pc-dir"] || opts["site-dir"] || opts["apk-sha256"]);
  if (closing) {
    for (const k of ["apk-sha256", "pc-dir", "pc-dev-dir", "pc-version", "pc-sha256", "site-dir"]) {
      if (!opts[k]) throw new Error(`el barrido de cierre necesita --${k}`);
    }
    for (const k of ["apk-sha256", "pc-sha256"]) {
      if (!/^[0-9a-f]{64}$/i.test(opts[k])) throw new Error(`--${k} no es una huella SHA-256`);
    }
  }
  const problems = checkMobileRepo(fileReader(ROOT), version, opts["pc-version"]);
  if (closing) {
    problems.push(
      ...checkPcReadmes(fileReader(resolve(opts["pc-dir"])), {
        mobileVersion: version,
        pcVersion: opts["pc-version"],
        pcSha256: opts["pc-sha256"],
      }),
      ...checkPcDevReadme(fileReader(resolve(opts["pc-dev-dir"])), {
        pcVersion: opts["pc-version"],
        pcSha256: opts["pc-sha256"],
      }),
      ...checkSite(fileReader(resolve(opts["site-dir"])), {
        mobileVersion: version,
        apkSha256: opts["apk-sha256"],
        pcVersion: opts["pc-version"],
        pcSha256: opts["pc-sha256"],
      }),
    );
  }
  if (problems.length) {
    console.error(`Cara pública desactualizada (vigente: móvil ${version}${opts["pc-version"] ? `, PC ${opts["pc-version"]}` : ""}):`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(
    closing
      ? `Cara pública al día: móvil ${version} y PC ${opts["pc-version"]} en los README, ARCHITECTURE y la web, con sus huellas.`
      : `Cara pública del repo al día: README y ARCHITECTURE anuncian ${version}.`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}
