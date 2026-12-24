/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** La Biblioteca no enseña dos veces el mismo paquete (tablet emulada, 2026-12-22). */
import { jest, describe, it, expect } from "@jest/globals";
import { act, render, screen } from "@testing-library/react-native";

jest.mock("./theme", () => {
  const { daylightTheme } = require("./theme/colors");
  const { getTypography } = require("./theme/typography");
  return { useTheme: () => ({ themeId: "daylight", colors: daylightTheme, typography: getTypography("standard") }) };
});
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: "es" } }) }));
jest.mock("./MultilingualSearchCard", () => ({ MultilingualSearchCard: () => null }));
jest.mock("./PersonalDocumentsManager", () => ({ PersonalDocumentsManager: () => null }));
jest.mock("./ImportedPacksSection", () => ({ ImportedPacksSection: () => null }));
jest.mock("./PackLicenceSection", () => ({ PackLicenceSection: () => null }));
jest.mock("./CatalogItemCard", () => ({ CatalogItemCard: ({ item }: { item: { id: string } }) => {
  const { Text } = require("react-native");
  return <Text>{item.id}</Text>;
} }));
jest.mock("./components/Pressable", () => ({ Pressable: () => null }));
jest.mock("../rag/embeddingSwitch", () => ({
  activeEmbeddingModel: async () => ({ id: "e5" }),
  embeddingIdForPack: (id: string) => (id === "corpus-standard" ? null : id.endsWith("-e5") ? "e5" : "bge"),
}));

const { CorpusSettingsTab } = require("./CorpusSettingsTab");
const IDS = ["corpus-standard", "nido-esencial", "nido-esencial-e5", "wiki-vital5", "wiki-vital5-e5", "nido-ninos", "nido-ninos-e5"];

async function listed(present: string[]) {
  await render(
    <CorpusSettingsTab
      corpusItems={IDS.map((id) => ({ id }))}
      getRow={(item: { id: string }) => ({ present: present.includes(item.id) })}
      download={() => {}}
      remove={() => {}}
    />,
  );
  await act(async () => { await Promise.resolve(); });
  return IDS.filter((id) => screen.queryByText(id));
}

describe("CorpusSettingsTab", () => {
  it("cada paquete una vez, el del buscador que se usa", async () => {
    expect(await listed(["nido-esencial-e5"])).toEqual(["corpus-standard", "nido-esencial-e5", "wiki-vital5-e5", "nido-ninos-e5"]);
  });

  it("los que trae la app para el otro buscador no se enseñan si ya está el bueno; los descargados sí, para poder borrarlos", async () => {
    expect(await listed(["nido-esencial", "nido-esencial-e5", "wiki-vital5", "wiki-vital5-e5"])).toEqual([
      "corpus-standard", "nido-esencial-e5", "wiki-vital5", "wiki-vital5-e5", "nido-ninos-e5",
    ]);
  });

  it("si solo está el del otro buscador, se enseña", async () => {
    expect(await listed(["nido-esencial"])).toContain("nido-esencial");
  });
});
