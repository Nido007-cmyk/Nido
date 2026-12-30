/**
 * «Hablar» tiene que comprobar el dictado en el momento, siempre.
 * voiceAvailable vale true al montar el chat, hasta que se mira; con el
 * atajo viejo, en un Android 8 sin dictado la voz se abría un segundo y
 * se cerraba callada, sin enseñar el aviso de canTalkOrSayWhy (receta
 * w7 del relevo extremo a extremo, 2026-12-29). Escudo de la PR 893.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const chatScreen = readFileSync(join(__dirname, "ChatScreen.tsx"), "utf8");
const startTalking = chatScreen.match(/const startTalking = useStable\(\(\) => \{([\s\S]*?)\}\);/)?.[1] ?? "";

describe("startTalking comprueba el dictado en el momento", () => {
  it("existe el bloque", () => {
    expect(startTalking).not.toBe("");
  });

  it("sin dictado en Ajustes se escribe, y con dictado se pasa por canTalkOrSayWhy", () => {
    expect(startTalking).toContain("if (!voiceInputEnabled) inputRef.current?.focus();");
    expect(startTalking).toContain("canTalkOrSayWhy(t, openVoiceSettings)");
    expect(startTalking).toMatch(/\.then\(\(can\) => can && handsFree\.start\(\)\)/);
  });

  it("no hay atajo que arranque la voz fiándose de voiceAvailable", () => {
    expect(startTalking).not.toMatch(/voiceAvailable\)\s*handsFree\.start\(\)/);
    expect(startTalking).not.toMatch(/else if \(voiceAvailable\)/);
  });
});
