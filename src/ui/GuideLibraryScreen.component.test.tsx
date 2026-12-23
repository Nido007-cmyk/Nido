/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Lector de guías como documentos (pieza 2026-11-08): la biblioteca lista
// los packs instalados con sus guías, abrir una guía enseña su texto
// entero, y la ruta jamás toca los motores ni monta el chat. El almacén
// de packs va mockeado: lo que se prueba es la superficie y su aislamiento.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";

const mockState = {
  failPacks: false,
  packsPromise: null as Promise<Array<Record<string, unknown>>> | null,
  packs: [{ id: "pack-1", label: "Pack Uno", format: "sqlite-pack" }] as Array<Record<string, unknown>>,
  guidesByPack: {
    "pack-1": [
      { id: 1, key: "cpr", lang: "en", title: "CPR for adults", category: "first-aid", region: "", sources: "IFRC 2025", verified: "2026-11-07" },
      { id: 2, key: "burns", lang: "en", title: "Burns", category: "first-aid", region: "", sources: "IFRC 2025", verified: "2026-11-07" },
    ],
  } as Record<string, Array<Record<string, unknown>>>,
  docs: {
    "pack-1:1": { title: "CPR for adults", source: "NIDO — CPR for adults", body: "Check response first.\n\nPush in the center." },
    "pack-1:2": { title: "Burns", source: "NIDO — Burns", body: "Cool with water." },
  } as Record<string, Record<string, unknown> | null>,
};

const mockLlamaLoad = jest.fn();
const mockEmbeddingLoad = jest.fn();

jest.mock("../rag/packs", () => ({
  knowledgePacks: async () => {
    if (mockState.failPacks) throw new Error("canal de packs caído (simulado)");
    if (mockState.packsPromise) return mockState.packsPromise;
    return mockState.packs;
  },
  listPackGuides: async (packId: string) => mockState.guidesByPack[packId] ?? [],
  readPackGuide: async (packId: string, guideId: number) => mockState.docs[`${packId}:${guideId}`] ?? null,
}));
jest.mock("../inference/LlamaEngine", () => ({ llamaEngine: { load: mockLlamaLoad } }));
jest.mock("../rag/embed", () => ({ embeddingEngine: { load: mockEmbeddingLoad } }));
jest.mock("./ChatScreen", () => ({ ChatScreen: () => null }));
jest.mock("./theme", () => ({
  __esModule: true,
  useTheme: () => ({
    colors: {
      bg: { black: "#000", cardElevated: "#111" },
      text: { heading: "#fff", primary: "#eee", secondary: "#bbb", dim: "#888", accentEmerald: "#0f0" },
      border: { default: "#333" },
      emerald: { 400: "#0f0", 600: "#0a0", bgSubtle: "#021" },
    },
    typography: { ui: { title: {}, body: {}, caption: {} } },
  }),
  calmSpacing: { tight: 4, cozy: 8, comfortable: 16, generous: 48 },
  calmRadii: { soft: 12 },
}));
jest.mock("./theme/calm", () => ({
  calmSpacing: { tight: 4, cozy: 8, comfortable: 16, generous: 48 },
  calmRadii: { soft: 12 },
}));
jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../services/haptics", () => ({
  impact: () => {},
  ImpactFeedbackStyle: { Light: "light" },
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, opts?: { source?: string; defaultValue?: string }) => (opts?.source ? `${k}:${opts.source}` : (opts?.defaultValue ?? k)),
    i18n: { language: "es", resolvedLanguage: "es" },
  }),
}));
// 0.1.89: el área segura queda fijada en 24 para probar que la
// pantalla aplica el margen superior a su raíz (en el aparato la
// da el sistema). 0.1.90: el margen inferior queda fijado en 34
// para probar el de abajo en la misma raíz compartida.
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 34, left: 0, right: 0 }),
}));

describe("GuideLibraryScreen", () => {
  beforeEach(() => {
    mockLlamaLoad.mockClear();
    mockEmbeddingLoad.mockClear();
    mockState.failPacks = false;
    mockState.packsPromise = null;
    mockState.packs = [{ id: "pack-1", label: "Pack Uno", format: "sqlite-pack" }];
  });

  it("lista los packs instalados y sus guías", async () => {
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    expect(await screen.findByText("Pack Uno")).toBeTruthy();
    expect(screen.getByText("CPR for adults")).toBeTruthy();
    expect(screen.getByText("Burns")).toBeTruthy();
    expect(screen.getByText("guideLibrary.intro")).toBeTruthy();
  });

  it("abrir una guía enseña su texto entero y volver regresa a la lista", async () => {
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    await fireEvent.press(await screen.findByText("CPR for adults"));
    expect(await screen.findByText(/Check response first/)).toBeTruthy();
    expect(screen.getByText(/Push in the center/)).toBeTruthy();
    expect(screen.getByText("sourceReader.source:NIDO — CPR for adults")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("guideLibrary.back"));
    expect(await screen.findByText("Burns")).toBeTruthy();
  });

  it("abierto en una colección, enseña solo esa, con su nombre arriba", async () => {
    mockState.packs = [{ id: "pack-1", label: "Pack Uno" }, { id: "pack-2", label: "Pack Dos" }];
    mockState.guidesByPack["pack-2"] = [{ id: 5, key: "flood", lang: "es", title: "Inundación", category: "", region: "", sources: "", verified: "" }];
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} initial={{ packId: "pack-2" }} />);
    expect(await screen.findByText("Inundación")).toBeTruthy();
    expect(screen.getByText("Pack Dos")).toBeTruthy();
    expect(screen.queryByText("Burns")).toBeNull();
    expect(screen.queryByText("guideLibrary.intro")).toBeNull();
  });

  it("abierto en una guía, la enseña ya, y volver cierra: su lista nunca se vio", async () => {
    const onClose = jest.fn();
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={onClose} initial={{ packId: "pack-1", guideId: 1 }} />);
    expect(await screen.findByText(/Check response first/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("guideLibrary.back"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("sin packs con guías enseña el estado vacío honesto", async () => {
    mockState.packs = [];
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    expect(await screen.findByText("guideLibrary.noPacks")).toBeTruthy();
  });

  it("RED TEAM 2026-11-08: un texto gigante se pinta recortado y con aviso visible", async () => {
    mockState.guidesByPack["pack-1"] = [
      ...mockState.guidesByPack["pack-1"],
      { id: 3, key: "giant", lang: "en", title: "Giant guide", category: "misc", region: "", sources: "", verified: "" },
    ];
    mockState.docs["pack-1:3"] = {
      title: "Giant guide",
      source: "",
      body: "START " + "x".repeat(150_000) + " ENDMARKER",
    };
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    await fireEvent.press(await screen.findByText("Giant guide"));
    expect(await screen.findByText(/START/)).toBeTruthy();
    expect(screen.getByText("guideLibrary.truncated")).toBeTruthy();
    expect(screen.queryByText(/ENDMARKER/)).toBeNull();
  });

  it("RED TEAM 2026-11-08: una guía larga pero real (10.000 caracteres) se pinta entera y sin aviso", async () => {
    mockState.guidesByPack["pack-1"] = [
      ...mockState.guidesByPack["pack-1"],
      { id: 4, key: "long", lang: "en", title: "Long guide", category: "misc", region: "", sources: "", verified: "" },
    ];
    mockState.docs["pack-1:4"] = {
      title: "Long guide",
      source: "",
      body: "BEGIN " + "y".repeat(10_000) + " FINALWORD",
    };
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    await fireEvent.press(await screen.findByText("Long guide"));
    expect(await screen.findByText(/FINALWORD/)).toBeTruthy();
    expect(screen.queryByText("guideLibrary.truncated")).toBeNull();
  });

  it("una guía que ya no está enseña el error de lectura", async () => {
    mockState.docs["pack-1:2"] = null;
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    await fireEvent.press(await screen.findByText("Burns"));
    expect(await screen.findByText("guideLibrary.readError")).toBeTruthy();
  });

  it("0.1.89/0.1.90: la raíz lleva los márgenes del área segura (arriba y abajo) y el botón de cierre sigue cerrando", async () => {
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    const onClose = jest.fn();
    const view = await render(<GuideLibraryScreen onClose={onClose} />);
    const flatStyle = (s: any) => Object.assign({}, ...(Array.isArray(s) ? s : [s]).filter(Boolean));
    const withInset = () => {
      const tree = view.toJSON();
      const root = Array.isArray(tree) ? tree[0] : tree;
      const st = root ? flatStyle(root.props.style) : {};
      return root && st.paddingTop === 24 && st.paddingBottom === 34 ? [root] : [];
    };
    expect(withInset().length).toBe(1);
    expect(screen.getByText("guideLibrary.title")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("kit.back"));
    expect(onClose).toHaveBeenCalledTimes(1);
    // La vista de documento comparte la raíz: el margen sigue ahí.
    await fireEvent.press(await screen.findByText("CPR for adults"));
    expect(await screen.findByText(/Check response first/)).toBeTruthy();
    expect(withInset().length).toBeGreaterThanOrEqual(1);
  });

  it("paso 9-bis: el fallo de la carga pinta su palabra propia y no el vacío", async () => {
    mockState.failPacks = true;
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    expect(await screen.findByText("guideLibrary.loadFailed")).toBeTruthy();
    expect(screen.queryByText("guideLibrary.noPacks")).toBeNull();
  });

  it("paso 9-bis: durante la carga no se pinta el vacío", async () => {
    let resolvePacks: (packs: Array<Record<string, unknown>>) => void = () => {};
    mockState.packsPromise = new Promise((res) => {
      resolvePacks = res;
    });
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    expect(screen.getByText("guideLibrary.loading")).toBeTruthy();
    expect(screen.queryByText("guideLibrary.noPacks")).toBeNull();
    expect(screen.queryByText("guideLibrary.loadFailed")).toBeNull();
    resolvePacks(mockState.packs);
    expect(await screen.findByText("Pack Uno")).toBeTruthy();
  });

  it("paso 9-bis: tras un fallo, una recarga buena apaga el error y pinta la lista", async () => {
    // La «recarga» de esta pantalla es salir y volver a entrar:
    // monta nueva. Sin desmontes manuales: el desmonte manual a
    // mitad de batería corrompe el registro de montas de la
    // biblioteca y el caso siguiente renderiza un árbol nulo
    // (medido en esta tanda); la limpieza automática entre
    // casos baja las dos montas al cerrar este.
    mockState.failPacks = true;
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    expect(await screen.findByText("guideLibrary.loadFailed")).toBeTruthy();
    mockState.failPacks = false;
    await render(<GuideLibraryScreen onClose={() => {}} />);
    expect(await screen.findByText("Pack Uno")).toBeTruthy();
    expect(screen.queryByText("guideLibrary.loadFailed")).toBeNull();
  });

  it("la ruta de lectura no carga ningún motor", async () => {
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    await fireEvent.press(await screen.findByText("CPR for adults"));
    await screen.findByText(/Check response first/);
    expect(mockLlamaLoad).not.toHaveBeenCalled();
    expect(mockEmbeddingLoad).not.toHaveBeenCalled();
  });

  it("buscar mira el título y el tema, sin acentos, en todos los idiomas; sin nada, lo dice", async () => {
    mockState.guidesByPack["pack-1"] = [
      { id: 1, key: "a", lang: "es", title: "Hemorragias graves", category: "Primeros auxilios", region: "", sources: "", verified: "" },
      { id: 2, key: "b", lang: "es", title: "Quemaduras", category: "Primeros auxilios", region: "", sources: "", verified: "" },
      { id: 3, key: "b", lang: "pt", title: "Queimaduras graves", category: "Primeiros socorros", region: "", sources: "", verified: "" },
    ];
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    const box = await screen.findByLabelText("guideLibrary.search");
    expect(screen.queryByText("Queimaduras graves")).toBeNull(); // las de otro idioma, plegadas
    await fireEvent.changeText(box, "GRÁVES");
    expect(screen.getByText("Hemorragias graves")).toBeTruthy();
    expect(screen.getByText("Queimaduras graves")).toBeTruthy();
    expect(screen.queryByText("Quemaduras")).toBeNull();
    await fireEvent.changeText(box, "volcán");
    expect(screen.getByText("guideLibrary.noMatch")).toBeTruthy();
    expect(screen.queryByText("Pack Uno")).toBeNull();
  });

  it("«Escuchar» lee la guía entera; otra vez, o volver a la lista, para", async () => {
    const mockSpeak = jest.fn<(text: string, done: () => void) => Promise<void>>(async () => {});
    const mockStop = jest.fn();
    const load = jest.fn(async () => ({ speakAloud: mockSpeak, stopSpeaking: mockStop }));
    require("./useReadAloud").provideReadingVoice(load);
    mockState.guidesByPack["pack-1"] = [{ id: 1, key: "cpr", lang: "es", title: "CPR for adults", category: "", region: "", sources: "", verified: "" }];
    const { GuideLibraryScreen } = require("./GuideLibraryScreen");
    await render(<GuideLibraryScreen onClose={() => {}} />);
    await fireEvent.press(await screen.findByText("CPR for adults"));
    await screen.findByText(/Check response first/);
    expect(load).not.toHaveBeenCalled(); // abrir la guía no carga la voz
    await fireEvent.press(screen.getByLabelText("guideLibrary.listen"));
    await waitFor(() => expect(mockSpeak).toHaveBeenCalledTimes(1));
    expect(mockSpeak.mock.calls[0]![0]).toBe("CPR for adults.\n\nCheck response first.\n\nPush in the center.");
    await fireEvent.press(screen.getByLabelText("guideLibrary.stopListening"));
    await waitFor(() => expect(mockStop).toHaveBeenCalledTimes(1));
    // Al acabar sola, el botón vuelve a ofrecer escuchar.
    await fireEvent.press(screen.getByLabelText("guideLibrary.listen"));
    await waitFor(() => expect(mockSpeak).toHaveBeenCalledTimes(2));
    await act(async () => mockSpeak.mock.calls[1]![1]());
    expect(screen.getByLabelText("guideLibrary.listen")).toBeTruthy();
    // Y salir a media lectura la para.
    await fireEvent.press(screen.getByLabelText("guideLibrary.listen"));
    await fireEvent.press(screen.getByLabelText("guideLibrary.back"));
    await waitFor(() => expect(mockStop).toHaveBeenCalledTimes(2));
  });
});
