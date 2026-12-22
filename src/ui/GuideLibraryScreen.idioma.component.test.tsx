/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La biblioteca de guías habla el idioma de la app. Un pack trae cada guía en
 * tres idiomas: en español salían primero las 58 en inglés (tablet emulada,
 * 2026-12-21).
 */
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { PackGuideEntry } from "../rag/packs";

const g = (id: number, lang: string, title: string, category: string): PackGuideEntry => ({ id, key: `k${id}`, lang, title, category, region: "", sources: "", verified: "" });
const GUIDES: PackGuideEntry[] = [
  g(1, "en", "Burns", "First aid"),
  g(2, "en", "Earthquake", "Disasters"),
  g(3, "es", "Quemaduras", "Primeros auxilios"),
  g(4, "es", "Terremoto", "Desastres"),
  g(5, "es", "Atragantamiento", "Primeros auxilios"),
  g(6, "pt", "Queimaduras", "Primeiros socorros"),
];
const mockState = { guides: GUIDES };

jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../services/haptics", () => ({ impact: () => {}, ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("../rag/packs", () => ({
  isCatalogPack: () => true,
  knowledgePacks: async () => [{ id: "nido-esencial-e5", label: "NIDO Essentials (multilingual search)" }],
  listPackGuides: async () => mockState.guides,
  readPackGuide: async () => null,
}));

import i18n from "../i18n";
import es from "../i18n/locales/es.json";
import { byLanguage, GuideLibraryScreen } from "./GuideLibraryScreen";

const texts = () => {
  const out: string[] = [];
  const walk = (n: unknown) => {
    if (typeof n === "string") out.push(n);
    else if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object") walk((n as { children?: unknown }).children);
  };
  walk(screen.toJSON());
  return out;
};

describe("GuideLibraryScreen · idioma", () => {
  beforeEach(async () => {
    mockState.guides = GUIDES;
    await i18n.changeLanguage("es");
  });

  it("primero las de tu idioma, juntas por tema; las demás, plegadas y con su cuenta", async () => {
    await render(<GuideLibraryScreen onClose={() => {}} />);
    await screen.findByText("Quemaduras");
    const t = texts();
    const at = (s: string) => t.indexOf(s);
    expect(at("Primeros auxilios")).toBeLessThan(at("Quemaduras"));
    expect(at("Quemaduras")).toBeLessThan(at("Atragantamiento"));
    expect(at("Atragantamiento")).toBeLessThan(at("Desastres"));
    expect(at("Desastres")).toBeLessThan(at("Terremoto"));
    // Cada tema se nombra una vez.
    expect(t.filter((x) => x === "Primeros auxilios")).toHaveLength(1);
    expect(screen.queryByText("Burns")).toBeNull();
    expect(screen.queryByText(/NIDO Essentials/)).toBeNull();
    expect(screen.getByText(es.guideLibrary.packs["nido-esencial"])).toBeTruthy();
    await fireEvent.press(screen.getByText("También en inglés, 2 guías"));
    expect(screen.getByText("Burns")).toBeTruthy();
    expect(screen.getByText("También en portugués, 1 guía")).toBeTruthy();
    await fireEvent.press(screen.getByText("También en inglés, 2 guías"));
    expect(screen.queryByText("Burns")).toBeNull();
  });

  it("si no hay ninguna en tu idioma, se enseñan todas", () => {
    const only = GUIDES.filter((x) => x.lang === "en");
    expect(byLanguage(only, "es")).toEqual({ mine: only, others: [] });
  });

  it("una guía sin idioma cuenta como de todos, y no se pierde ninguna", () => {
    const list = [...GUIDES, g(7, "", "Mapa", "")];
    const r = byLanguage(list, "es");
    expect(r.mine.map((x) => x.title)).toContain("Mapa");
    expect([...r.mine, ...r.others.flatMap(([, x]) => x)].map((x) => x.id).sort()).toEqual(list.map((x) => x.id).sort());
  });
});
