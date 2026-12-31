/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// La mitad de la computadora de la instalación por USB (usb-setup.mjs). La
// parte que habla con el teléfono se prueba con un adb de mentira hasta el
// resumen; la descarga, el cable y NIDO guardándolo, en la tablet emulada.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import * as defaults from "../src/models/defaultModel";
import * as firstRun from "../src/models/firstRunPacks";
import * as manifest from "../src/models/manifest";
import { parseUsbNote, planUsb, USB_SPACE_MARGIN } from "../src/models/usbImport";
import * as variants from "../src/rag/packVariants";
import { atLeast, choicesFor, fileOf, filesFor, FIRST_VERSION, freeBytes, installProblem, latestRelease, MARGIN, noteFor, ownStatus, parseArgs, parsePicks, roomNeeded, SIGNER, signerOf, systemLanguage, TEXT, totalRam } from "./usb-setup.mjs";

vi.mock("ram-monitor", () => ({ getAvailableMemory: () => 0, getDeviceTotalRamBytes: () => 0, getMemoryInfo: () => null, getProcessorCount: () => 0 }));

const app = { ...manifest, ...defaults, ...firstRun, ...variants };
const GB = 1024 ** 3;
const choices = (language, ram = 8 * GB) => choicesFor({ app, language, ram, names: {} });
const recommended = (language, ram) => choices(language, ram).filter((c) => c.recommended).map((c) => c.id);

describe("lo que se puede mandar", () => {
  it("recomienda el modelo que NIDO elegiría para ese teléfono", () => {
    expect(recommended("es", 8 * GB)).toContain(defaults.preselectLlmId(8 * GB));
    expect(recommended("es", 3 * GB)).toContain(defaults.preselectLlmId(3 * GB));
    expect(defaults.preselectLlmId(8 * GB)).not.toBe(defaults.preselectLlmId(3 * GB));
  });

  it("de dictado recomienda solo el modelo de serie; otro, si se pide", () => {
    const bigger = { ...manifest.MODEL_CATALOG.find((m) => m.id === "whisper-base"), id: "whisper-otro", filename: "models/otro.bin", sizeBytes: 2e8 };
    const list = choicesFor({ app: { ...app, MODEL_CATALOG: [...manifest.MODEL_CATALOG, bigger] }, language: "es", ram: 16 * GB, names: {} });
    const speech = list.filter((c) => c.assets.some((a) => a.kind === "speech"));
    expect(speech.map((c) => c.id)).toContain("whisper-otro");
    expect(speech.filter((c) => c.recommended).map((c) => c.id)).toEqual(["whisper-base"]);
  });

  it("los paquetes son los del buscador de ese idioma, y no salen los que ya trae la app", () => {
    for (const [language, e5] of [["es", true], ["pt", true], ["en", false]]) {
      const packs = choices(language).filter((c) => c.group === "corpus").map((c) => c.id);
      expect(packs.length).toBeGreaterThan(0);
      expect(packs.every((id) => id.endsWith("-e5") === e5), language).toBe(true);
      for (const base of firstRun.BUNDLED_PACK_BASE_IDS) expect(packs).not.toContain(e5 ? `${base}-e5` : base);
    }
  });

  it("una opción lleva todos sus ficheros: la voz del idioma y los ojos del modelo de fotos", () => {
    const of = (language, id) => choices(language).find((c) => c.id === id).assets.map((a) => a.id);
    expect(of("es", "kokoro-82m-fp16")).toEqual(["kokoro-82m-fp16", "kokoro-voice-es"]);
    expect(of("en", "kokoro-82m-fp16")).toEqual(["kokoro-82m-fp16", "kokoro-voice-en"]);
    expect(of("pt", "lfm2-vl-450m-q4_0")).toEqual(["lfm2-vl-450m-q4_0", "lfm2-vl-450m-mmproj-q8_0"]);
  });

  it("nada escondido en el catálogo se ofrece, y todo lo ofrecido existe y se puede bajar", () => {
    for (const c of choices("es")) for (const a of c.assets) {
      expect(a.hidden, a.id).toBeFalsy();
      expect(app.pinnedSourceUrl(a)).toMatch(/^https:/);
      expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("el teléfono acepta tal cual lo que la computadora le anuncia", () => {
    for (const language of Object.keys(TEXT)) {
      const assets = filesFor(app, language, choices(language));
      const note = parseUsbNote(JSON.stringify(noteFor({ transfer: "t", language, assets })));
      expect(note).toMatchObject({ transfer: "t", language });
      const plan = planUsb(new Map(assets.map((a) => [fileOf(a), a.sizeBytes])), note, manifest.MODEL_CATALOG, new Set());
      expect(plan.leftOut).toEqual({});
      expect(plan.items.length).toBe(assets.length);
      expect(assets[0].id).toBe(variants.defaultEmbeddingIdForLanguage(language));
      expect(assets.some((a) => a.id === note.model && a.kind === "llm")).toBe(true);
    }
    expect(MARGIN).toBe(USB_SPACE_MARGIN);
  });
});

describe("lo que cuenta el teléfono", () => {
  it("versión, memoria, espacio y firma", () => {
    expect([FIRST_VERSION, `${FIRST_VERSION}-alpha`, "0.2.0", "1.0.0"].every((v) => atLeast(v))).toBe(true);
    expect(["0.1.156-alpha", "0.1.9", "", null].some((v) => atLeast(v))).toBe(false);
    expect(totalRam("MemTotal:        3870000 kB\nMemFree: 1 kB")).toBe(3870000 * 1024);
    expect(freeBytes("Filesystem 1K-blocks Used Available Use% Mounted on\n/dev/fuse 110000 10000 100000 10% /storage/emulated")).toBe(100000 * 1024);
    expect(freeBytes("df: /sdcard: No such file")).toBeNull();
    expect(signerOf(`  team.nido.app:\n    ID: x\n    Signatures: [${SIGNER}]\n`)).toBe(SIGNER);
    expect(signerOf("Error: Unknown command: get-app-links")).toBeNull();
  });

  it("la huella de la firma es la que publica NIDO", () => {
    expect(readFileSync(new URL("../docs/SIGNING.md", import.meta.url), "utf8")).toContain(SIGNER);
  });

  it("cuenta el sitio: lo que falta por mandar, la copia más grande y un margen", () => {
    const assets = [{ id: "a", sizeBytes: 100 }, { id: "b", sizeBytes: 40 }];
    expect(roomNeeded(assets)).toBe(140 + 100 + MARGIN);
    expect(roomNeeded(assets, new Set(["a"]))).toBe(40 + 100 + MARGIN);
  });

  it("solo hace caso al estado de este envío", () => {
    expect(ownStatus('{"transfer":"a","state":"done"}', "a")).toEqual({ transfer: "a", state: "done" });
    for (const other of ['{"transfer":"b"}', "", '{"transfer":"a"', "null"]) expect(ownStatus(other, "a")).toBeNull();
  });

  it("explica por qué no se instaló", () => {
    const t = TEXT.es;
    expect(installProblem("Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: ...]", t)).toBe(t.otherSigner);
    expect(installProblem("Failure [INSTALL_FAILED_USER_RESTRICTED: Install canceled by user]", t)).toBe(t.refused);
    expect(installProblem("Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]", t)).toBe(t.noRoomApk);
    expect(installProblem("algo\nFailure [OTRA]\n", t)).toContain("Failure [OTRA]");
  });
});

describe("lo que escribe la persona", () => {
  it("números y rangos; lo que no está en la lista se dice", () => {
    expect(parsePicks("3, 1 5-6", 6)).toEqual([1, 3, 5, 6]);
    for (const bad of ["7", "0", "x", "3-1", "5-9"]) expect(() => parsePicks(bad, 6), bad).toThrow(bad);
  });

  it("opciones", () => {
    expect(parseArgs(["--yes", "--language", "pt", "--add", "a", "--add", "b"])).toMatchObject({ yes: true, language: "pt", add: ["a", "b"] });
    expect(() => parseArgs(["--language", "fr"])).toThrow();
    expect(() => parseArgs(["--nada"])).toThrow("--nada");
    expect(() => parseArgs(["--add"])).toThrow("--add");
  });

  it("el idioma del sistema, o inglés", () => {
    expect(["es-MX", "pt-BR", "en-US", "fr-FR"].map(systemLanguage)).toEqual(["es", "pt", "en", "en"]);
  });
});

it("la última versión publicada es la primera con su APK y su huella, no un borrador ni un paquete de mapas", () => {
  const apk = { name: "app-release.apk", browser_download_url: "u", size: 5 };
  const sha = { name: "app-release.apk.sha256", browser_download_url: "s" };
  const releases = [
    { tag_name: "map-packs-v4", draft: true, assets: [apk, sha] },
    { tag_name: "map-packs-v3", draft: false, assets: [{ name: "map.mbtiles" }] },
    { tag_name: "v2", draft: false, assets: [apk] },
    { tag_name: "v1", draft: false, assets: [apk, sha] },
  ];
  expect(latestRelease(releases)).toEqual({ tag: "v1", url: "u", size: 5, shaUrl: "s" });
  expect(latestRelease([])).toBeNull();
});

it("los tres idiomas dicen lo mismo: las mismas frases, con los mismos datos, ninguna vacía", () => {
  const shape = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "object" ? shape(v) : typeof v === "function" ? v.length : "texto"]));
  expect(shape(TEXT.en)).toEqual(shape(TEXT.es));
  expect(shape(TEXT.pt)).toEqual(shape(TEXT.es));
  for (const t of Object.values(TEXT)) for (const v of Object.values(t)) if (typeof v === "string") expect(v.trim()).not.toBe("");
});

describe("el programa entero, con Node a secas y un adb de mentira", () => {
  const dir = mkdtempSync(join(tmpdir(), "usb-setup-test-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  /**
   * `phone`: lo que contesta el teléfono a cada orden (por un trozo de la orden).
   * `curl` también es de mentira: con el de verdad, el caso de la firma ajena
   * bajaba un modelo entero en cada pasada (373 segundos con la red lenta).
   */
  function run(args, phone) {
    const bin = mkdtempSync(join(dir, "bin-"));
    const cases = Object.entries(phone).map(([k, v]) => `*'${k}'*) printf '%s\\n' '${v}';;`).join("\n");
    writeFileSync(join(bin, "adb"), `#!/bin/sh\ncase "$*" in\n${cases}\nesac\n`);
    writeFileSync(join(bin, "curl"), `#!/bin/sh\necho "$*" >> "${join(bin, "curl.log")}"\nexit 22\n`);
    for (const f of ["adb", "curl"]) chmodSync(join(bin, f), 0o755);
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "usb-setup.mjs"), ...args], { encoding: "utf8", env: { PATH: `${bin}:/usr/bin:/bin`, HOME: bin, LANG: "C" } });
    return { code: r.status, out: r.stdout + r.stderr, asked: existsSync(join(bin, "curl.log")) ? readFileSync(join(bin, "curl.log"), "utf8").trim().split("\n") : [] };
  }
  const phone = {
    "ro.product.model": "Tab A9",
    "version.release": "14",
    "version.sdk": "34",
    "/proc/meminfo": "MemTotal: 3870000 kB",
    "df -k": "/dev/fuse 110000000 10000 100000000 10% /storage/emulated",
    versionName: "    versionName=0.1.157-alpha",
    "get-app-links": `Signatures: [${SIGNER}]`,
    "[ -d": "si",
    devices: "List of devices attached\nABC123\tdevice",
  };

  it("lista lo que hay, en cada idioma, sin npm install ni teléfono", () => {
    for (const language of Object.keys(TEXT)) {
      const r = run(["--list", "--language", language], {});
      expect(r.code, r.out).toBe(0);
      expect(r.out).toContain(TEXT[language].groups.llm);
      expect(r.out).toContain("--add wiki-vital5");
      expect(r.out).not.toMatch(/warning/i);
    }
  }, 60_000);

  it("dice qué pasa con el teléfono, y no manda nada", () => {
    const es = (over) => run(["--yes", "--language", "es"], { ...over, ...phone, ...over });
    const stopped = (over) => {
      const r = es(over);
      expect(r.code, r.out).toBe(1);
      expect(r.asked, "paró antes de bajar nada").toEqual([]);
      return r.out;
    };
    const t = TEXT.es;
    expect(stopped({ devices: "List of devices attached" })).toContain(t.noPhone);
    expect(stopped({ devices: "List of devices attached\nABC123\tunauthorized" })).toContain(t.unauthorized);
    expect(stopped({ devices: "List of devices attached\nABC123\tdevice\nDEF456\tdevice" })).toContain(t.manyPhones);
    expect(stopped({ "version.sdk": "29", "version.release": "10" })).toContain(t.oldAndroid("10"));
    expect(stopped({ versionName: "" })).toContain(t.needsApp);
    expect(stopped({ versionName: "versionName=0.1.156-alpha" })).toContain(t.tooOld("0.1.156-alpha"));
    const full = stopped({ "df -k": "/dev/fuse 110000000 10000 1000 99% /storage/emulated" });
    expect(full).toContain(t.signed);
    // 1.575 MB por mandar (la enciclopedia completa de Cuba suma 373 MB
    // desde la 0.1.162 y EcuRed Cuba 341 MB desde la knowledge-packs-v24),
    // 398 MB de la copia más grande y 524 MB de margen.
    expect(full).toContain(t.noRoom("2,5 GB"));
  }, 90_000);

  it("un NIDO firmado por otro se avisa y se sigue; si la descarga falla, no manda nada", () => {
    const r = run(["--yes", "--language", "es"], { ...phone, "get-app-links": "Signatures: [" + "AA:".repeat(31) + "AA]" });
    expect(r.out).toContain(TEXT.es.notSigned);
    expect(r.asked).toHaveLength(1);
    expect(r.asked[0]).toMatch(/ https:\/\//);
    expect(r.out).toContain(TEXT.es.stopped);
    expect(r.out).not.toContain(TEXT.es.sending);
    expect(r.code).toBe(1);
  }, 60_000);
});
