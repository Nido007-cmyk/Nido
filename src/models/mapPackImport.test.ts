/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { MAP_CATALOG, MODEL_CATALOG } from "./manifest";
import { MAP_IMPORT_MAX_BYTES, catalogMapForHash, classifyMapInstall } from "./mapPackImport";

/**
 * La puerta «Agregar mapa» decide por la huella: estos casos atan
 * la decisión a los pins REALES del catálogo firmado, para que un
 * cambio de pin sin querer (o un mapa nuevo sin pin) se vea aquí.
 * Los bytes reales de San Diego (398 MB) no viajan a la suite: la
 * aceptación de bytes reales la ejerce services/mapPackImporter
 * .test.ts con un catálogo de prueba, y la integridad de los packs
 * publicados se verifica fuera de la suite contra las releases.
 */

const TUCSON_SHA = "2530a72fd5073f820fca58ab2cd14e5e59ad44ccfe7bf58cdb2ad895b56138dd";
const SAN_DIEGO_SHA = "6200864c4af4557b3de0b37c8a249fce8a6d4b8e5b297b6e3ca8af292b97f808";

describe("catalogMapForHash: la huella decide contra el catálogo firmado real", () => {
  it("el pin de Tucson nombra su mapa", () => {
    expect(catalogMapForHash(TUCSON_SHA)?.id).toBe("map-tucson");
  });

  it("el pin de San Diego nombra su mapa (el caso que motivó la puerta: firmado y publicado, pero fuera de la app 0.1.154)", () => {
    expect(catalogMapForHash(SAN_DIEGO_SHA)?.id).toBe("map-san-diego");
  });

  it("la huella casa sin importar mayúsculas", () => {
    expect(catalogMapForHash(SAN_DIEGO_SHA.toUpperCase())?.id).toBe("map-san-diego");
  });

  it("un byte alterado ya no es ningún pin: el fichero se rechaza", () => {
    const altered = SAN_DIEGO_SHA.slice(0, 63) + (SAN_DIEGO_SHA.endsWith("8") ? "9" : "8");
    expect(altered).not.toBe(SAN_DIEGO_SHA);
    expect(catalogMapForHash(altered)).toBeNull();
  });

  it("la huella de un pack de conocimiento firmado no es un mapa", () => {
    // Pin real de un corpus del catálogo firmado completo: firmado
    // por nosotros, pero no es un mapa y la puerta de mapas no lo
    // acepta (su puerta es la de packs).
    const corpus = MODEL_CATALOG.find((a) => a.kind === "corpus");
    expect(corpus).toBeTruthy();
    expect(catalogMapForHash(corpus!.sha256)).toBeNull();
  });

  it("huellas mal formadas no nombran nada", () => {
    expect(catalogMapForHash("")).toBeNull();
    expect(catalogMapForHash("6200864c")).toBeNull();
    expect(catalogMapForHash("z".repeat(64))).toBeNull();
  });

  it("el tope de la puerta cubre todos los mapas del catálogo: ninguno firmado queda fuera por tamaño", () => {
    const maps = MAP_CATALOG.filter((a) => a.kind === "map");
    expect(maps.length).toBeGreaterThan(0);
    for (const m of maps) expect(MAP_IMPORT_MAX_BYTES).toBeGreaterThanOrEqual(m.sizeBytes);
  });
});

describe("classifyMapInstall: instalar, al día o actualizar", () => {
  it("sin fichero instalado es una instalación nueva", () => {
    expect(classifyMapInstall(null, SAN_DIEGO_SHA)).toBe("install");
  });

  it("los mismos bytes son «ya está al día» (sin importar mayúsculas)", () => {
    expect(classifyMapInstall(SAN_DIEGO_SHA, SAN_DIEGO_SHA.toUpperCase())).toBe("up-to-date");
  });

  it("otros bytes del mismo mapa son una actualización", () => {
    expect(classifyMapInstall(TUCSON_SHA, SAN_DIEGO_SHA)).toBe("update");
  });
});
