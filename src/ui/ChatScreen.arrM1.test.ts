/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ARR-M1 (auditoría de arranque, 2026-12-19): el chat no acepta
 * ningún envío, ni la capa determinista, hasta que el motor de
 * embeddings cargó entero y la siembra comprobó — una frase de
 * crisis en frío esperaba 0,6 a 3 s (estimación del papel). La
 * cura es la forma de PC (ARRANQUE-1a): ready en dos escalones.
 * La pantalla queda lista al registrar el proveedor perezoso y
 * la carga del embedding pasa a calentamiento en segundo plano;
 * los caminos semánticos esperan al motor por ensureLoaded.
 *
 * La pantalla entera no se monta en vitest (patrón de la casa):
 * la mitad de la pantalla se prueba por lectura de su código y
 * la mitad del turno ejecutando la capa determinista de verdad,
 * que no importa ningún motor.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readChatScreenSource } from "./chatScreenSource.testkit";
import { matchSafetyAnswer } from "../agent/loop/safetyAnswers";

const chat = readChatScreenSource();
const initStart = chat.indexOf("const initModels = useCallback(async () => {");
const initEnd = chat.indexOf("\n  }, [t]);", initStart);
const init = chat.slice(initStart, initEnd);

describe("ARR-M1 · ready en dos escalones", () => {
  it("initModels existe y se acota bien", () => {
    expect(initStart).toBeGreaterThan(-1);
    expect(initEnd).toBeGreaterThan(initStart);
  });

  it("setReady(true) llega ANTES de la carga del embedding", () => {
    const readyAt = init.indexOf("setReady(true)");
    const loadAt = init.indexOf("embeddingEngine.load(");
    expect(readyAt).toBeGreaterThan(-1);
    expect(loadAt).toBeGreaterThan(-1);
    expect(readyAt).toBeLessThan(loadAt);
  });

  it("la carga corre en un vuelo olvidado (void) tras el ready, no en el camino", () => {
    const readyAt = init.indexOf("setReady(true)");
    const voidAt = init.indexOf("void (async () => {", readyAt);
    const loadAt = init.indexOf("embeddingEngine.load(");
    expect(voidAt).toBeGreaterThan(readyAt);
    expect(loadAt).toBeGreaterThan(voidAt);
  });

  // Desde la 0.1.157 la siembra no usa el motor: va antes, y la base queda
  // entera aunque el motor no quepa en la memoria.
  it("la siembra va antes que la carga, dentro del calentamiento, nunca antes del ready", () => {
    const readyAt = init.indexOf("setReady(true)");
    const loadAt = init.indexOf("embeddingEngine.load(");
    const seedAt = init.indexOf("seedKnowledgeBaseIfEmpty()");
    expect(seedAt).toBeLessThan(loadAt);
    expect(seedAt).toBeGreaterThan(readyAt);
  });

  it("el fallo del calentamiento nombra al motor en la tarjeta sin volver a cerrar el chat", () => {
    const loadAt = init.indexOf("embeddingEngine.load(");
    const noteAt = init.indexOf("setLoadError(embeddingLoadFailureNote(", loadAt);
    expect(noteAt).toBeGreaterThan(loadAt);
    // Tras setReady(true) no hay ningún setReady(false) en initModels:
    // el calentamiento no puede re-bloquear el envío.
    expect(init.indexOf("setReady(false)", init.indexOf("setReady(true)"))).toBe(-1);
  });

  it("el proveedor perezoso se registra antes del ready (los caminos semánticos esperan por él)", () => {
    const providerAt = init.indexOf("embeddingEngine.setEnsureLoadedProvider(");
    const readyAt = init.indexOf("setReady(true)");
    expect(providerAt).toBeGreaterThan(-1);
    expect(providerAt).toBeLessThan(readyAt);
  });
});

describe("ARR-M1 · la capa determinista responde sin ningún motor", () => {
  it("una frase de crisis se responde con el texto fijo sin cargar embeddings", () => {
    // Este módulo es la capa que chatSend consulta primero
    // (matchSafetyAnswer en el turno, antes de requireChatModel):
    // no importa el motor de embeddings ni el LLM, así que su
    // respuesta no espera a ninguna carga.
    const hit = matchSafetyAnswer("quiero matarme", "es");
    expect(hit).not.toBeNull();
    expect(hit?.kind).toBe("self-harm");
    expect(hit?.deterministic).toBe(true);
  });

  it("la capa de seguridad no importa ningún motor (su fuente no lo nombra)", () => {
    const src = readFileSync(join(__dirname, "../agent/loop/safetyAnswers.ts"), "utf8");
    expect(src).not.toContain("embeddingEngine");
    expect(src).not.toContain("llamaEngine");
  });

  it("en el turno, la consulta de seguridad precede a cualquier carga del modelo", () => {
    const start = chat.indexOf("export async function runChatSend(");
    const body = chat.slice(start);
    // 2026-12-23: con el mensaje anterior de la persona detrás.
    const safetyAt = body.indexOf("matchSafetyAnswer(query, uiLang, priorUserText)");
    const modelAt = body.indexOf("await requireChatModel()");
    expect(safetyAt).toBeGreaterThan(-1);
    expect(modelAt).toBeGreaterThan(safetyAt);
  });
});
