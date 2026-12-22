// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

/**
 * El escudo de publicación (scripts/check-release-apk.py) con APK de mentira:
 * uno completo pasa, y a cada cosa que se le quita o se le cambia, para.
 * aapt2 y apksigner son dos guiones que dicen lo que cada prueba necesita.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { version, android } = JSON.parse(readFileSync(path.join(ROOT, "app.json"), "utf8")).expo;
const census = JSON.parse(readFileSync(path.join(ROOT, "scripts/apk-contents.json"), "utf8"));
const NIDO = /`((?:[0-9A-F]{2}:){31}[0-9A-F]{2})`/.exec(readFileSync(path.join(ROOT, "docs/SIGNING.md"), "utf8"))[1].replace(/:/g, "").toLowerCase();
const LIB = `lib/${census.abi}/`;
const PACKS = readdirSync(path.join(ROOT, "assets/bundled-packs")).filter((f) => f.endsWith(".sqlite"));

/** Lo que lleva un APK completo: nombre → contenido («@ruta»: el fichero del repo). */
function complete() {
  const files = { "assets/index.android.bundle": `hermes ${version}` };
  for (const pattern of Object.values(census.libs).flat()) files[LIB + pattern.replace("*", "_v8")] = "elf";
  for (const f of Object.values(census.assets).flat()) files[`assets/${f}`] = "algo";
  for (const f of PACKS) files[`assets/packs/${f}`] = `@assets/bundled-packs/${f}`;
  const classes = readdirSync(path.join(ROOT, "modules")).flatMap((m) => JSON.parse(readFileSync(path.join(ROOT, "modules", m, "expo-module.config.json"), "utf8")).android?.modules ?? []);
  files["classes.dex"] = "dex L" + classes.map((c) => c.replace(/\./g, "/")).join("; L") + ";";
  return files;
}

function run(change = () => {}, { badging, signer = NIDO, args = ["--signed"], env = {} } = {}) {
  const files = complete();
  change(files);
  const dir = mkdtempSync(path.join(tmpdir(), "escudo-"));
  const apk = path.join(dir, "app.apk");
  execFileSync("python3", ["-c", `
import json,sys,zipfile
root,out=sys.argv[1],sys.argv[2]
with zipfile.ZipFile(out,"w") as z:
    for n,b in json.load(sys.stdin).items():
        d=open(root+"/"+b[1:],"rb").read() if b.startswith("@") else b"\\x7fELF"+b"0"*9 if b=="elf" else bytes.fromhex("c61fbc03c103191f")+b[7:].encode() if b.startswith("hermes ") else b.encode()
        z.writestr(n,d)`, ROOT, apk], { input: JSON.stringify(files) });
  const tools = path.join(dir, "build-tools", "36.0.0");
  mkdirSync(tools, { recursive: true });
  const says = { aapt2: badging ?? `package: name='team.nido.app' versionCode='${android.versionCode}' versionName='${version}'`, apksigner: signer ? `Signer #1 certificate SHA-256 digest: ${signer}` : "DOES NOT VERIFY" };
  for (const [name, text] of Object.entries(says)) {
    writeFileSync(path.join(tools, name), `#!/bin/sh\ncat <<'X'\n${text}\nX\nexit ${name === "apksigner" && !signer ? 1 : 0}\n`);
    chmodSync(path.join(tools, name), 0o755);
  }
  const r = spawnSync("python3", [path.join(ROOT, "scripts/check-release-apk.py"), apk, ...args], { encoding: "utf8", env: { ...process.env, ANDROID_HOME: dir, ...env } });
  return { ok: r.status === 0, says: r.stdout + r.stderr };
}

describe("el escudo de publicación", () => {
  it("un APK completo y firmado por NIDO pasa", () => {
    const r = run();
    expect(r.says).toContain("con la firma de NIDO");
    expect(r.ok).toBe(true);
  });

  it("para sin cada una de las librerías que promete", () => {
    for (const lib of Object.values(census.libs).flat().map((p) => p.replace("*", "_v8"))) {
      const r = run((f) => delete f[LIB + lib]);
      expect(r.ok, lib).toBe(false);
      expect(r.says, lib).toContain("falta");
    }
  }, 60_000);

  it.each([
    ["un fichero vacío con el nombre de una librería", (f) => (f[`${LIB}librnwhisper.so`] = "nada"), "no es una librería"],
    ["una librería que nadie apuntó", (f) => (f[`${LIB}libsorpresa.so`] = "elf"), "sin apuntar en scripts/apk-contents.json: libsorpresa.so"],
    ["librerías de otro procesador", (f) => (f["lib/x86_64/librnwhisper.so"] = "elf"), "x86_64"],
    ["un módulo propio que se quedó fuera", (f) => (f["classes.dex"] = f["classes.dex"].replace("Lexpo/modules/nidolaunch/NidoLaunchModule;", "")), "nido-launch (NidoLaunchModule)"],
    ["un pack que falta", (f) => delete f[`assets/packs/${PACKS[0]}`], `falta el pack ${PACKS[0]}`],
    ["un pack que no es el firmado", (f) => (f[`assets/packs/${PACKS[0]}`] = "otro"), "no es el del catálogo firmado"],
    ["los ficheros de lectura vacíos", (f) => (f["assets/tessdata/spa.traineddata"] = ""), "spa.traineddata está vacío"],
    ["el JavaScript de otra versión", (f) => (f["assets/index.android.bundle"] = "hermes 0.0.1"), "es de otra compilación"],
    ["el JavaScript sin compilar", (f) => (f["assets/index.android.bundle"] = `var v = "${version}"`), "no es bytecode de Hermes"],
    ["sin JavaScript", (f) => delete f["assets/index.android.bundle"], "falta el JavaScript"],
  ])("para con %s", (_, change, why) => {
    const r = run(change);
    expect(r.says).toContain(why);
    expect(r.ok).toBe(false);
  });

  it.each([
    ["otra versión", `package: name='team.nido.app' versionCode='${android.versionCode}' versionName='0.0.1'`, "la versión es «0.0.1»"],
    ["un versionCode viejo", `package: name='team.nido.app' versionCode='1' versionName='${version}'`, "el versionCode es «1»"],
    ["otro paquete", `package: name='otra.app' versionCode='${android.versionCode}' versionName='${version}'`, "el paquete es «otra.app»"],
    ["una compilación de depuración", `package: name='team.nido.app' versionCode='${android.versionCode}' versionName='${version}'\napplication-debuggable`, "es una compilación de depuración"],
  ])("para con %s", (_, badging, why) => {
    const r = run(undefined, { badging });
    expect(r.says).toContain(why);
    expect(r.ok).toBe(false);
  });

  it("para con otra firma o sin firma; un fork pone la suya", () => {
    const other = "ab".repeat(32);
    expect(run(undefined, { signer: other }).says).toContain("no es la llave de NIDO");
    expect(run(undefined, { signer: null }).says).toContain("no está firmado");
    expect(run(undefined, { signer: other, env: { NIDO_RELEASE_SIGNER: other } }).ok).toBe(true);
    expect(run(undefined, { signer: null, args: [] }).ok).toBe(true); // sin --signed no se mira
  });
});

describe("dónde actúa", () => {
  const yml = readFileSync(path.join(ROOT, ".github/workflows/android-apk.yml"), "utf8");
  const at = (text) => {
    const i = yml.indexOf(text);
    expect(i, text).toBeGreaterThan(-1);
    return i;
  };

  it("en CI: sobre el APK antes de subirlo, y sobre los bytes que se publican antes de publicarlos", () => {
    expect(at("check-release-apk.py android/app/build/outputs/apk/release/app-release.apk --signed")).toBeLessThan(at("- name: Upload APK\n"));
    expect(at("check-release-apk.py dist/app-release.apk --signed")).toBeLessThan(at("- name: Upload APK to release"));
    for (const needed of ["scripts/check-release-apk.py", "scripts/apk-contents.json", "docs/SIGNING.md", "src/models/manifest.ts", "modules/*/expo-module.config.json", "assets/bundled-packs/"]) {
      expect(yml.slice(at("sparse-checkout: |"), at("sparse-checkout-cone-mode")), needed).toContain(`            ${needed}\n`);
    }
  });

  it("y dentro de Gradle, solo con la llave de publicar", () => {
    const require = createRequire(import.meta.url);
    const { SHIELD } = require("../plugins/withReleaseShield.js");
    expect(SHIELD).toMatch(/if \(project\.hasProperty\('NIDO_UPLOAD_STORE_FILE'\)\)[\s\S]*assembleRelease[\s\S]*check-release-apk\.py[\s\S]*'--signed'[\s\S]*throw new GradleException/);
  });
});
