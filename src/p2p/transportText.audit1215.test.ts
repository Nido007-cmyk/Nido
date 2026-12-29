/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MA3): todo lo que el transporte nativo manda a la
 * pantalla por onError / onInfo se traduce a una clave de nido.* con texto
 * en los tres idiomas. Antes llegaba en español técnico a cualquier usuario.
 * Lee los literales del fuente para que un mensaje nuevo sin traducción
 * haga fallar esta prueba.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describeP2PError, describeP2PInfo } from "./p2pErrorText";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";

const SRC = readFileSync(join(__dirname, "nativeTransport.ts"), "utf8");

/** Primer argumento literal de cada llamada `name(`…`)`, con ${…} → «x». */
function literalArgs(name: string): string[] {
  const out: string[] = [];
  let i = 0;
  while ((i = SRC.indexOf(name, i)) !== -1) {
    i += name.length;
    const rest = SRC.slice(i).trimStart();
    const q = rest[0];
    if (q !== '"' && q !== "`") continue;
    const end = rest.indexOf(q, 1);
    out.push(rest.slice(1, end).replace(/\$\{[^}]*\}/g, "x"));
  }
  return out;
}

function lookup(dict: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);
}

const INFO = [...literalArgs("this.info(").filter((m) => !m.startsWith("x ")), "El servidor Bluetooth no quedó escuchando (accept loop inactivo). Reabre la pantalla de enlace. Se usará Wi-Fi local mientras tanto."];
const ERRORS = [...literalArgs("this.events?.onError?.("), ...literalArgs("this.linkError(")];

describe("MA3: avisos y errores del transporte, traducidos", () => {
  it("encuentra los avisos y errores literales del transporte", () => {
    expect(INFO.length).toBeGreaterThanOrEqual(4);
    expect(ERRORS.length).toBeGreaterThanOrEqual(4);
  });

  it.each(INFO)("aviso «%s» → nido.info.* o nido.errors.* conocido", (msg) => {
    const d = describeP2PInfo(msg);
    expect(d.key).not.toBe("nido.errors.generic");
    for (const dict of [en, es, pt]) expect(typeof lookup(dict, d.key)).toBe("string");
  });

  it.each(ERRORS)("error «%s» → clave propia, no el genérico con el texto crudo", (msg) => {
    const d = describeP2PError(msg);
    expect(d.key).not.toBe("nido.errors.generic");
    for (const dict of [en, es, pt]) expect(typeof lookup(dict, d.key)).toBe("string");
  });

  it("la pantalla de NIDO traduce onError y onInfo antes de enseñarlos", () => {
    const screen = readFileSync(join(__dirname, "..", "ui", "NidoScreen.tsx"), "utf8");
    expect(screen).toMatch(/onError: \(msg\) => \{\s*if \(!cancelled\) setLinkError\(p2pErr\(msg\)\);/);
    expect(screen).toMatch(/onInfo: \(msg\) => \{\s*if \(!cancelled\) setNotice\(p2pInfo\(msg\)\);/);
  });

  it("lo desconocido en un aviso cae en el mapeo de errores", () => {
    expect(describeP2PInfo("Algo raro").key).toBe("nido.errors.generic");
    expect(describeP2PInfo("Wi-Fi local no disponible: x").key).toBe("nido.errors.lanUnavailable");
  });
});
