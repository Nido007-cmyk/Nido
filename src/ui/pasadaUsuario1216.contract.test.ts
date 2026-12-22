/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pasada como usuario del 2026-12-16 sobre el modo conversación y los
 * mapas: contratos sobre el código de las pantallas, que no se montan
 * enteras en estas baterías.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { at } from "../testing/at";

const read = (p: string) => readFileSync(join(__dirname, p), "utf8");
const chat = read("ChatScreen.tsx");
const map = read("MapScreen.tsx");
const telemetry = read("ExecutionTelemetryScreen.tsx");

describe("modo conversación en la pantalla del chat", () => {
  it("se cierra al salir del chat (mapa, guía, Ajustes…), donde ya no se ve «Terminar»", () => {
    const at = chat.indexOf("const chatOnScreen =");
    expect(at).toBeGreaterThan(0);
    const block = chat.slice(at, at + 600);
    for (const flag of ["showGuide", "showExecutionTelemetry", "showKnowledgeBase", "showMap", "showMemoryManager", "showAbout"]) {
      expect(block).toContain(flag);
    }
    expect(block).toContain('effectiveTab === "chat"');
    expect(block).toMatch(/if \(!chatOnScreen\) endHandsFreeSession\("unmount"\)/);
  });

  it("el borrador a medio escribir se aparta al abrir y vuelve al cerrar", () => {
    expect(chat).toContain("handsFreeDraftRef.current = { text: inputValueRef.current, segments: segmentsRef.current, staged: stagedRef.current }");
    expect(chat).toMatch(/left !== "" && left !== said/);
    expect(chat).toContain("segmentsRef.current = saved.segments");
  });

  it("los ganchos nuevos van antes de cualquier retorno temprano de la pantalla", () => {
    const firstEarlyReturn = chat.indexOf("  if (deviceEvalRequest) {");
    expect(firstEarlyReturn).toBeGreaterThan(0);
    expect(at(chat, "const chatOnScreen =")).toBeLessThan(firstEarlyReturn);
    expect(at(chat, "const handsFreeDraftRef")).toBeLessThan(firstEarlyReturn);
  });
});

describe("el punto que llega en un mensaje", () => {
  it("abre el mapa sin desmontar la conversación, y nada lo deja puesto para la próxima vez", () => {
    const nido = chat.slice(chat.indexOf("  if (showNido) {"), chat.indexOf('  if (activeTab === "emergency") {'));
    expect(nido).toContain("<View style={map ? styles.hidden : styles.flex}>");
    expect(at(nido, "<NidoScreen")).toBeLessThan(at(nido, "{map}"));
    expect(nido).toContain("onOpenMap={openPointOnMap}");
    // El punto y el mapa abierto son un solo estado: cerrarlo por cualquier
    // camino (Hecho, Atrás o las pestañas) se lleva también el punto.
    expect(chat).toContain("const openPointOnMap = useStable((at: Place) => setOpenMap({ at }))");
    expect(chat).toContain("onPress: () => setOpenMap({ at: null })");
    expect(chat.match(/setOpenMap\(null\)/g)).toHaveLength(3);
  });
});

describe("mapas: borrar un pack", () => {
  it("pregunta antes de borrar, con el tamaño, como las tarjetas del catálogo", () => {
    expect(map).toContain("onPress={() => confirmRemove(asset)}");
    expect(map).not.toContain("onPress={() => void remove(asset)}");
    expect(map).toMatch(/Alert\.alert\(t\("mapScreen\.packs\.removeTitle"\), t\("mapScreen\.packs\.removeMessage", \{ size:/);
    expect(map).toMatch(/style: "destructive", onPress: \(\) => void remove\(asset\)/);
  });

  it("las cadenas nuevas existen en los tres idiomas", () => {
    for (const lang of ["es", "en", "pt"]) {
      const j = JSON.parse(read(`../i18n/locales/${lang}.json`)) as { mapScreen: { packs: Record<string, string> } };
      expect(j.mapScreen.packs.removeTitle).toBeTruthy();
      expect(j.mapScreen.packs.removeMessage).toContain("{{size}}");
    }
  });

  it("las coordenadas se copian como secreto, no en plano (P-04)", () => {
    expect(map).toContain("await copySecret(formatLatLon(geo.fix.latitude, geo.fix.longitude))");
    expect(map).not.toContain("Clipboard.setStringAsync");
    expect(map).not.toContain("expo-clipboard");
  });
});

describe("telemetría: copiar las frases del registro", () => {
  it("las frases literales se copian como secreto, no en plano (P-04)", () => {
    expect(telemetry).toContain("await copySecret(formatMissedForCopy(missed))");
    expect(telemetry).not.toContain("Clipboard.setStringAsync");
    expect(telemetry).not.toContain("expo-clipboard");
  });
});
