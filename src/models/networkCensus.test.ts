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
 * - La ÚNICA salida a internet son las descargas de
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
import { PINNED_SOURCE_REPOS } from "./manifest";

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

  it("el único sitio de descarga es ModelManager.ts", () => {
    const sitios = [...srcOf.entries()].filter(([, s]) => s.includes("createDownloadResumable")).map(([p]) => p);
    expect(sitios).toHaveLength(1);
    expect(sitios[0]).toContain(join("models", "ModelManager.ts"));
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
