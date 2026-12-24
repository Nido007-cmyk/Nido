/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * El barrido de versión y huella de la cara pública (cura permanente de
 * la verificación de la casa sobre la 0.1.142). Cada caso reproduce lo
 * que la casa encontró publicado.
 */
import { describe, expect, it } from "vitest";
import { checkMobileRepo, checkPcDevReadme, checkPcReadmes, checkSite, parseArgs } from "./check-public-face.mjs";

const reader = (files) => (rel) => (rel in files ? files[rel] : null);
const APK = "0fc4caba0013fd908fcf8e3d69999a878555cfd73bd1dd494fd65e07c6818167";
const PC = "6ecab042bec2e986865f3b095e3bcabdf86c25780600fcc9118e0af87d9074df";
const OLD = "0eceae0faa5a97a7f853a6677066bb90d726a926aa040c82adec2eddaa34b8a9";

// M-08 (2026-12-21): el README del móvil enlaza la página de versiones
// del PC, no una release concreta. `pcTag` reproduce el enlace viejo.
const mobileReadme = (v, pcTag) =>
  `<a href="https://github.com/Nido007-cmyk/Nido/releases/tag/v${v}-alpha"><img src="https://img.shields.io/badge/version-${v}--alpha-3A563F"></a>\n` +
  `[v${v}-alpha release](https://github.com/Nido007-cmyk/Nido/releases/tag/v${v}-alpha)\n` +
  (pcTag
    ? `[v${pcTag}-alpha](https://github.com/Nido007-cmyk/Nido008/releases/tag/v${pcTag}-alpha)\n`
    : `[releases page of the PC repository](https://github.com/Nido007-cmyk/Nido008/releases)\n`);

describe("repo del móvil (modo CI)", () => {
  const good = {
    "README.md": mobileReadme("0.1.142"),
    "README.es.md": mobileReadme("0.1.142"),
    "ARCHITECTURE.md": "today (version 0.1.142). For",
    "ARCHITECTURE.es.md": "hoy (versión 0.1.142). Para",
  };
  it("al día: sin problemas", () => {
    expect(checkMobileRepo(reader(good), "0.1.142")).toEqual([]);
    expect(checkMobileRepo(reader(good), "0.1.142", "0.1.4")).toEqual([]);
  });
  it("M-1 y B-1: README y ARCHITECTURE en la versión anterior", () => {
    const stale = { ...good, "README.md": mobileReadme("0.1.141", "0.1.2"), "ARCHITECTURE.es.md": "hoy (versión 0.1.141)." };
    const p = checkMobileRepo(reader(stale), "0.1.142", "0.1.4");
    expect(p).toContain("README.md: no enlaza la release v0.1.142-alpha");
    expect(p).toContain("README.md: la insignia no dice 0.1.142-alpha");
    expect(p).toContain("README.md: enlaza releases anteriores del móvil (0.1.141)");
    expect(p).toContain("README.md: enlaza una release concreta del PC (0.1.2), no su página de versiones");
    expect(p).toContain("README.md: no enlaza la página de versiones del PC");
    expect(p).toContain("ARCHITECTURE.es.md: dice versión 0.1.141, la vigente es 0.1.142");
  });
});

describe("README del PC (cierre de la publicación)", () => {
  // P-07 (2026-12-21): el README del PC enlaza la página de versiones del
  // móvil, no una release concreta. `mobileTag` reproduce el enlace viejo.
  const pcReadme = (v, sha, mobileTag) =>
    `<a href="https://github.com/Nido007-cmyk/Nido008/releases/tag/v${v}-alpha">badge</a>\n` +
    `Download nido-pc.Windows.${v}.x64.exe\n${sha}\n` +
    (mobileTag
      ? `[v${mobileTag}-alpha](https://github.com/Nido007-cmyk/Nido/releases/tag/v${mobileTag}-alpha)\n`
      : `[releases page of the mobile repository](https://github.com/Nido007-cmyk/Nido/releases)\n`);
  it("al día: sin problemas", () => {
    const r = reader({ "README.md": pcReadme("0.1.4", PC), "README.es.md": pcReadme("0.1.4", PC) });
    expect(checkPcReadmes(r, { mobileVersion: "0.1.142", pcVersion: "0.1.4", pcSha256: PC })).toEqual([]);
  });
  it("A-1: insignia, instalador y huella de la 0.1.2, y enlace al móvil 0.1.141", () => {
    const r = reader({ "README.md": pcReadme("0.1.2", OLD, "0.1.141"), "README.es.md": pcReadme("0.1.4", PC) });
    const p = checkPcReadmes(r, { mobileVersion: "0.1.142", pcVersion: "0.1.4", pcSha256: PC });
    expect(p).toEqual([
      "PC README.md: no enlaza la release v0.1.4-alpha",
      "PC README.md: anuncia releases anteriores del PC (0.1.2)",
      "PC README.md: no nombra el instalador nido-pc.Windows.0.1.4.x64.exe",
      "PC README.md: nombra instaladores anteriores (0.1.2)",
      "PC README.md: no imprime la huella 6ecab042bec2… del instalador vigente",
      "PC README.md: imprime otras huellas (0eceae0faa5a…)",
      "PC README.md: enlaza una release concreta del móvil (0.1.141), no su página de versiones",
      "PC README.md: no enlaza la página de versiones del móvil",
    ]);
  });
});

describe("README del repo de desarrollo del PC (cierre de la publicación)", () => {
  const dev = (v, sha) =>
    `1. Descarga \`nido-pc.Windows.${v}.x64.exe\` desde la [release v${v}-alpha](https://github.com/Nido007-cmyk/Nido008/releases/tag/v${v}-alpha)\n` +
    `   certutil -hashfile nido-pc.Windows.${v}.x64.exe SHA256\n${sha ? `   La huella es \`${sha}\`.\n` : ""}`;
  it("al día: sin problemas", () => {
    expect(checkPcDevReadme(reader({ "README.md": dev("0.1.4", PC) }), { pcVersion: "0.1.4", pcSha256: PC })).toEqual([]);
  });
  it("lo que encontró el dueño: el instalador de la 0.1.0 sin huella", () => {
    const stale = "1. Descarga `nido-pc.Windows.0.1.0.x64.exe` desde Releases\n   certutil -hashfile nido-pc.Windows.0.1.0.x64.exe SHA256\n";
    expect(checkPcDevReadme(reader({ "README.md": stale }), { pcVersion: "0.1.4", pcSha256: PC })).toEqual([
      "PC dev README.md: no nombra el instalador nido-pc.Windows.0.1.4.x64.exe",
      "PC dev README.md: nombra instaladores anteriores (0.1.0)",
      "PC dev README.md: no imprime la huella 6ecab042bec2… del instalador vigente",
    ]);
  });
});

describe("la web (cierre de la publicación)", () => {
  const home = (v) =>
    `<span data-l="en">NIDO PC is free and open source, and its current version is 0.1.4-alpha.</span>` +
    `<span data-l="en">On Android, the current version is ${v}-alpha: <a href="https://github.com/Nido007-cmyk/Nido/releases/tag/v${v}-alpha">x</a>.</span>` +
    `<span data-l="es">En Android, la versión actual es la ${v}-alpha</span>` +
    `<a href="https://github.com/Nido007-cmyk/Nido008/releases/tag/v0.1.4-alpha">pc</a> ${PC}`;
  const install = (v, sha) =>
    `<p class="fp" data-nido="huella">${sha}</p> la versión actual es la <span data-nido="version">${v}</span>\n` +
    `window.SALVORA_DATOS.nido = { version: "${v}", huella: "${sha}" };`;
  const opts = { mobileVersion: "0.1.142", apkSha256: APK, pcVersion: "0.1.4", pcSha256: PC };
  it("al día: sin problemas", () => {
    expect(checkSite(reader({ "index.html": home("0.1.142"), "instalar-tu-pack/index.html": install("0.1.142", APK) }), opts)).toEqual([]);
  });
  it("la frase del PC en la portada se juzga con la versión del PC, en los dos idiomas", () => {
    const pcStale =
      home("0.1.142").replace("its current version is 0.1.4-alpha", "its current version is 0.1.2-alpha") +
      `<span data-l="es">NIDO PC es gratis y de código abierto, y su versión actual es la 0.1.3-alpha.</span>`;
    const p = checkSite(reader({ "index.html": pcStale, "instalar-tu-pack/index.html": install("0.1.142", APK) }), opts);
    expect(p).toEqual(["web index.html: llama «actual» en el PC a 0.1.2, 0.1.3"]);
  });
  it("A-2 y M-2: portada e instalación en la 0.1.141 con su huella", () => {
    const p = checkSite(reader({ "index.html": home("0.1.141"), "instalar-tu-pack/index.html": install("0.1.141", OLD) }), opts);
    expect(p).toContain("web index.html: enlaza releases anteriores del móvil (0.1.141)");
    expect(p).toContain("web index.html: llama «actual» en Android a 0.1.141");
    expect(p.join("\n")).not.toMatch(/en el PC/);
    expect(p).toContain("web instalar-tu-pack: SALVORA_DATOS.nido.version es 0.1.141, la vigente es 0.1.142");
    expect(p).toContain("web instalar-tu-pack: SALVORA_DATOS.nido.huella es 0eceae0faa5a…, la del APK vigente es 0fc4caba0013…");
    expect(p).toContain("web instalar-tu-pack: texto de respaldo de versión «0.1.141»");
    expect(p).toContain("web instalar-tu-pack: texto de respaldo de huella 0eceae0faa5a…");
  });
});

describe("argumentos", () => {
  it("pares --clave valor; un valor ausente es un error", () => {
    expect(parseArgs(["--pc-version", "0.1.4"])).toEqual({ "pc-version": "0.1.4" });
    expect(() => parseArgs(["--pc-version"])).toThrow(/falta el valor/);
    expect(() => parseArgs(["suelto"])).toThrow(/inesperado/);
  });
});
