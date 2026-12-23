/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.128 (auditoría profunda H-1): mientras el dictado graba o transcribe,
 * el chat cierra el envío y la foto. Prueba por lectura del código de la
 * pantalla (la pantalla entera no se monta en las pruebas de vitest).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readChatScreenSource } from "./chatScreenSource.testkit";

const chat = readChatScreenSource();
const button = readFileSync(join(__dirname, "VoiceInputButton.tsx"), "utf8");

describe("0.1.128 — H-1: el chat sabe que se dicta y cierra envío y foto", () => {
  it("el botón de voz avisa de grabar o transcribir (y de dejar de hacerlo al desmontarse)", () => {
    expect(button).toContain("onBusyChange?: (busy: boolean, phase: DictationPhase) => void;");
    expect(button).toContain('const phase: DictationPhase = transcribing ? "transcribing" : listening ? "listening" : null;');
    expect(button).toContain("onBusyChangeRef.current?.(phase !== null, phase);");
    expect(button).toContain("onBusyChangeRef.current?.(false, null);\n      if (listeningRef.current) void cancelListening();");
  });

  it("la pantalla recibe el aviso en un ref síncrono", () => {
    expect(chat).toContain("onBusyChange={setDictating}");
    expect(chat).toMatch(/dictatingRef\.current = busy;/);
  });

  it("send() no entra mientras se dicta (cubre botón, teclado, chip y ejemplos)", () => {
    // El cuerpo de send() vive en ui/chat/chatSend.ts (runChatSend).
    const start = chat.indexOf("export async function runChatSend(");
    expect(start).toBeGreaterThan(-1);
    // Antes de coger el turno: lo que venga después ya ha empezado a enviarse.
    const body = chat.slice(start, chat.indexOf("sendGuardRef.current.tryAcquire()", start));
    expect(body).toContain("if (dictatingRef.current) return;");
  });

  it("handleSend y pickPhoto tampoco, y sus botones se pintan deshabilitados", () => {
    const hs = chat.slice(chat.indexOf("const handleSend = useCallback"), chat.indexOf("const handleSend = useCallback") + 900);
    expect(hs).toContain("if (dictatingRef.current) return;");
    const pp = chat.slice(chat.indexOf("const pickPhoto = useCallback"), chat.indexOf("const pickPhoto = useCallback") + 300);
    expect(pp).toContain("if (dictatingRef.current) return;");
    // La foto, la investigación y el tono viven en el «+», que se cierra entero.
    expect(chat).toContain("busy={generating || dictating}");
    expect(chat).toContain("disabled={busy}");
    expect(chat).toContain("canPhoto={ready}");
    expect(chat).toContain("disabled={!ready || dictating || (isBlankMessageText(input) && !pendingPhoto)}");
  });

  it("V-3: «Escuchar» no compite con el modo conversación", () => {
    const at = chat.indexOf("const toggleListen = useStable(");
    expect(at).toBeGreaterThan(0);
    const tl = chat.slice(at, at + 700);
    expect(tl).toContain("if (handsFreeStateRef.current !== \"idle\") return;");
    expect(chat).toContain("handsFreeActive: handsFree.state !== \"idle\"");
  });

  it("el aviso de caída por memoria es distinto del de fallo de Whisper", () => {
    expect(button).toContain('event.stage === "memory"');
    expect(button).toContain('t("voiceInputAlert.fallbackMemoryMessage")');
  });
});
