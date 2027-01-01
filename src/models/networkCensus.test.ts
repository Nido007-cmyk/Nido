/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.134 · A-1: el censo de red del móvil, como
 * guarda viva. La partida A-1 de la cadena (la gemela de
 * la F-03 de PC) censó todos los destinos salientes del
 * código y no halló ninguna salida fuera de lo gobernado
 * (el papel vive en la casa: A-1-CENSO-RED-MOVIL.md). El
 * censo, medido el 2026-12-05 sobre este árbol:
 *
 * - Desde el 2026-12-31, también latest-version.json (el
 *   aviso de versión nueva), con su propia prueba abajo.
 * - La ÚNICA otra salida a internet son las descargas de
 *   modelos y paquetes: dos llamadas a
 *   FileSystem.createDownloadResumable, las dos en
 *   ModelManager.ts, con URL que solo puede salir del
 *   catálogo firmado y su puerta de origen fijado
 *   (PINNED_SOURCE_REPOS: huggingface.co con sus repos,
 *   raw.githubusercontent.com y github.com para
 *   Nido007-cmyk/Nido y, desde la voz Kokoro, para la
 *   release del modelo de kokoro-onnx). Toda descarga la inicia el
 *   usuario (la instalación inicial y los paquetes).
 * - No hay otra pila HTTP en src/ ni en los módulos:
 *   cero fetch, cero XMLHttpRequest, cero WebSocket,
 *   cero axios; sin expo-updates (no hay OTA) y sin
 *   ningún SDK de analítica o telemetría en package.json.
 * - La única red local es el módulo nido-p2p (sockets
 *   ligados a la interfaz local, con guarda de subred
 *   propia): el relevo entre aparatos de la casa, sin
 *   salida a internet.
 * - Linking.openURL (6 sitios) es gesto del usuario
 *   hacia el sistema (tel:, sms:, un enlace que pidió
 *   abrir): no es tráfico de la app.
 *
 * Esta batería convierte el censo en guarda: si una
 * tanda futura añade una API de red, un segundo sitio de
 * descarga o un host nuevo al catálogo fijado, la suite
 * cae y el censo se rehace a mano, con su medición.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LATEST_VERSION_URL } from "./latestVersion";
import { MODEL_CATALOG, PINNED_SOURCE_REPOS } from "./manifest";

const SRC_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = join(SRC_ROOT, "..");

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, exts));
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

const tsFiles = walk(SRC_ROOT, [".ts", ".tsx"]).filter((p) => !p.endsWith(".test.ts") && !p.endsWith(".test.tsx"));
const srcOf = new Map(tsFiles.map((p) => [p, readFileSync(p, "utf8")]));

describe("A-1 · censo de red (guarda viva)", () => {
  it("ninguna API de red genérica vive en src/ fuera de las descargas gobernadas", () => {
    const PROHIBIDAS = [/\bfetch\s*\(/, /XMLHttpRequest/, /new\s+WebSocket/, /from\s+["']axios["']/, /rn-fetch-blob/, /from\s+["']expo-updates["']/];
    const hallazgos: string[] = [];
    for (const [p, s] of srcOf) {
      for (const re of PROHIBIDAS) if (re.test(s)) hallazgos.push(`${p} :: ${re}`);
    }
    expect(hallazgos).toEqual([]);
  });

  it("los únicos sitios de descarga son ModelManager.ts y el aviso de versión nueva", () => {
    const sitios = [...srcOf.entries()].filter(([, s]) => s.includes("createDownloadResumable")).map(([p]) => p.slice(SRC_ROOT.length + 1)).sort();
    expect(sitios).toEqual([join("models", "ModelManager.ts"), join("services", "versionNotice.ts")]);
  });

  // 2026-12-31, aprobado por el dueño: un fichero firmado dice cuál es la
  // última versión. Se pide solo con un toque, a una dirección fija, sin nada
  // del teléfono.
  it("el aviso de versión solo se pide desde un toque en Ajustes, a una dirección fija", () => {
    const quien = [...srcOf.entries()].filter(([, s]) => /\bcheckLatestVersion\(/.test(s)).map(([p]) => p.slice(SRC_ROOT.length + 1)).sort();
    expect(quien).toEqual([join("services", "versionNotice.ts"), join("ui", "ModelSetupScreen.tsx"), join("ui", "VersionNoticeCard.tsx")]);
    const servicio = srcOf.get(join(SRC_ROOT, "services", "versionNotice.ts"))!;
    expect(servicio.match(/createDownloadResumable\(LATEST_VERSION_URL, file, \{\},/g)).toHaveLength(1);
    expect(LATEST_VERSION_URL).toBe("https://raw.githubusercontent.com/Nido007-cmyk/Nido/main/latest-version.json");
    for (const doc of ["docs/NETWORK_AUDIT.md", "docs/es/NETWORK_AUDIT.md", "PRIVACY.md"]) expect(readFileSync(join(REPO_ROOT, doc), "utf8"), doc).toContain("latest-version.json");
  });

  it("los orígenes fijados del catálogo son exactamente los del censo", () => {
    expect(Object.keys(PINNED_SOURCE_REPOS).sort()).toEqual(["github.com", "huggingface.co", "raw.githubusercontent.com"]);
    // Voz Kokoro: el modelo de texto a voz es un fichero de una release de
    // kokoro-onnx, fijado por sha256 y tamaño en el catálogo firmado. Es
    // otra descarga que inicia el usuario, por el mismo sitio de descarga.
    expect(PINNED_SOURCE_REPOS["github.com"]).toEqual(["Nido007-cmyk/Nido", "thewh1teagle/kokoro-onnx"]);
    expect(PINNED_SOURCE_REPOS["raw.githubusercontent.com"]).toEqual(["Nido007-cmyk/Nido"]);
  });

  it("ningún módulo nativo fuera de nido-p2p abre sockets ni HTTP", () => {
    const kt = walk(join(REPO_ROOT, "modules"), [".kt"]).filter((p) => !p.includes("nido-p2p"));
    const hallazgos = kt.filter((p) => {
      const s = readFileSync(p, "utf8");
      return /java\.net\.(Server)?Socket|HttpURLConnection|OkHttpClient/.test(s);
    });
    expect(hallazgos).toEqual([]);
  });
});

/**
 * E-2 y E-3 (auditorías del 19 y del 23 dic): la auditoría de red escrita
 * se quedaba atrás del catálogo. Faltaban ggml-org (Gemma 4 E2B) y todo
 * el dictado (ggerganov/whisper.cpp), y las cifras de `sha256` y
 * `revision` no eran las del catálogo ni coincidían entre el inglés y el
 * español. Ahora se comprueban contra el catálogo de verdad.
 */
describe("E-2 y E-3: docs/NETWORK_AUDIT.md (en y es) dice lo que trae el catálogo", () => {
  const docs = {
    en: readFileSync(join(REPO_ROOT, "docs", "NETWORK_AUDIT.md"), "utf8"),
    es: readFileSync(join(REPO_ROOT, "docs", "es", "NETWORK_AUDIT.md"), "utf8"),
  };
  const pinned = MODEL_CATALOG.filter((m) => m.revision).length;

  it("las cifras son las del catálogo, en los dos idiomas", () => {
    expect(MODEL_CATALOG.every((m) => /^[0-9a-f]{64}$/.test(m.sha256))).toBe(true);
    const en = /today (\d+) entries,\s+each with its `sha256`, and (\d+) of them pinned/.exec(docs.en);
    const es = /hoy, (\d+) entradas, cada una con su `sha256`,\s+y (\d+) de ellas fijadas/.exec(docs.es);
    expect(en, "en").not.toBeNull();
    expect(es, "es").not.toBeNull();
    for (const m of [en!, es!]) {
      expect(Number(m[1])).toBe(MODEL_CATALOG.length);
      expect(Number(m[2])).toBe(pinned);
    }
  });

  it("nombra cada origen del catálogo: cada organización de Hugging Face y cada release de GitHub", () => {
    for (const m of MODEL_CATALOG) {
      const u = new URL(m.sourceUrl);
      const p = u.pathname.split("/").filter(Boolean);
      const needles =
        u.host === "huggingface.co"
          ? [p[0]]
          : u.host === "github.com"
            ? [`${p[0]}/${p[1]}`, p[4]]
            : [`${u.host}/${p[0]}/${p[1]}`];
      for (const [lang, doc] of Object.entries(docs)) {
        for (const n of needles) expect(doc.includes(n), `${lang}: ${m.id} (${n})`).toBe(true);
      }
    }
    // El dictado, con su repositorio entero.
    for (const doc of Object.values(docs)) expect(doc).toContain("ggerganov/whisper.cpp");
  });
});

/**
 * K-6 (auditorías del 19 y del 23 dic): PRIVACY.md decía que el modelo
 * Kokoro era «la única excepción» a «los modelos bajan de Hugging Face»,
 * pero el e5 multilingüe también baja de una release de GitHub. La guarda
 * cuenta los modelos (todo lo que no es pack, corpus ni mapa) que no bajan
 * de Hugging Face y exige que la política los nombre, en sus dos idiomas.
 */
describe("K-6: PRIVACY.md nombra cada modelo que no baja de Hugging Face", () => {
  const privacy = readFileSync(join(REPO_ROOT, "PRIVACY.md"), "utf8");
  const notHf = MODEL_CATALOG.filter((m) => m.kind !== "corpus" && m.kind !== "map" && new URL(m.sourceUrl).host !== "huggingface.co");

  it("los modelos fuera de Hugging Face son los que la política nombra", () => {
    expect(notHf.map((m) => m.id).sort()).toEqual(["kokoro-82m-fp16", "mascot-extras", "multilingual-e5-small-q8"]);
    expect(privacy).not.toMatch(/the one exception|La excepción es/);
    expect(privacy).toContain("with two exceptions that come from GitHub releases");
    expect(privacy).toContain("con dos excepciones que bajan de releases de GitHub");
    for (const name of ["kokoro-onnx", "multilingual e5", "e5 multilingüe"]) expect(privacy).toContain(name);
  });

  it("los mapas sin red también se nombran entre las descargas de GitHub", () => {
    expect(MODEL_CATALOG.some((m) => m.kind === "map")).toBe(true);
    expect(privacy).toContain("Knowledge packs, offline maps, the built-in corpus and the mascot extras");
    expect(privacy).toContain("Paquetes de conocimiento, mapas sin red, el corpus integrado y los complementos de la mascota");
  });
});
