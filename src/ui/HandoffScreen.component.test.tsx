/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import i18n from "../i18n";
import es from "../i18n/locales/es.json";
import { MODEL_CATALOG } from "../models/manifest";
import { HandoffScreen } from "./HandoffScreen";

const t = es.handoff;
const LIGHT = MODEL_CATALOG.find((m) => m.id === "qwen2.5-0.5b-instruct-q4km")!;
const E5 = MODEL_CATALOG.find((m) => m.id === "multilingual-e5-small-q8")!;

/* eslint-disable @typescript-eslint/no-explicit-any */
const mockAsk = jest.fn<(...a: any[]) => Promise<any>>();
const mockStart = jest.fn<(...a: any[]) => Promise<any>>();
const mockStop = jest.fn(async () => {});
const mockFind = jest.fn<(...a: any[]) => Promise<any>>();
const mockReceive = jest.fn<(...a: any[]) => Promise<any>>();
const mockStopReceiving = jest.fn();
const mockDrop = jest.fn(async (_f: unknown) => {});
const mockFree = jest.fn<(...a: any[]) => Promise<any>>();
let mockWatch: { sent: (n: string, b: number) => void; stopped: () => void };
class mockError extends Error {
  constructor(readonly why: string) {
    super(why);
  }
}
jest.mock("../utils/systemDialogs", () => ({ askPermissions: (p: string[]) => mockAsk(p), openAndExpectReturn: async (f: () => unknown) => void f() }));
jest.mock("../inference/ramBudget", () => ({ ...jest.requireActual<object>("../inference/ramBudget"), readRamSnapshot: () => ({ totalRamBytes: 3e9 }) }));
jest.mock("../models/settings", () => ({ ...jest.requireActual<object>("../models/settings"), getActiveModelId: async () => null }));
jest.mock("expo-keep-awake", () => ({ activateKeepAwake: jest.fn(async () => {}), deactivateKeepAwake: jest.fn(async () => {}) }));
jest.mock("../services/haptics", () => ({ selection: jest.fn(), impact: jest.fn(), notification: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("../models/handoffSession", () => ({
  get HandoffError() {
    return mockError;
  },
  whatToGive: async () => {
    const { MODEL_CATALOG: all } = jest.requireActual<any>("../models/manifest");
    const { buildIndex } = jest.requireActual<any>("../models/handoff");
    const assets = all.filter((a: { id: string }) => a.id === "qwen2.5-0.5b-instruct-q4km");
    return { assets, index: buildIndex("0.1.161", 90e6, assets) };
  },
  startGiving: (...a: unknown[]) => mockStart(...a),
  stopGiving: () => mockStop(),
  watchGiving: (sent: (n: string, b: number) => void, stopped: () => void) => {
    mockWatch = { sent, stopped };
    return () => {};
  },
  findGiver: (a: unknown) => mockFind(a),
  receive: (...a: unknown[]) => mockReceive(...a),
  stopReceiving: () => mockStopReceiving(),
  dropReceived: (f: unknown) => mockDrop(f),
  freeSpace: () => mockFree(),
}));

const found = { address: "192.168.49.1", port: 8765, assets: [LIGHT, E5], have: 2, other: 1, hasLlm: false };
const press = (id: string) => act(async () => void fireEvent.press(screen.getByTestId(id)));

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage("es");
  mockAsk.mockImplementation(async (p: string[]) => Object.fromEntries(p.map((x) => [x, "granted"])));
  mockStart.mockResolvedValue({ hotspot: { name: "AndroidShare_1", password: "abcd1234", address: "192.168.49.1" }, url: "http://192.168.49.1:8765/" });
  mockFind.mockResolvedValue(found);
  mockFree.mockResolvedValue(50e9);
  mockReceive.mockResolvedValue(undefined);
});

describe("dar NIDO", () => {
  it("no empieza sola; con un toque enseña la red, la página y lo que se va llevando, y al salir se apaga", async () => {
    const { unmount } = await render(<HandoffScreen onClose={jest.fn()} onReceived={jest.fn()} />);
    await press("handoff-give");
    await waitFor(() => expect(screen.getByTestId("handoff-start")).toBeTruthy());
    expect(mockStart).not.toHaveBeenCalled();
    expect(screen.getAllByText(t.nothingYours).length).toBeGreaterThan(0);
    await press("handoff-start");
    expect(screen.getByTestId("handoff-wifi")).toHaveTextContent(/AndroidShare_1.*abcd1234/s);
    expect(screen.getByTestId("handoff-url")).toHaveTextContent("http://192.168.49.1:8765/");
    // La página se ofrece en los tres idiomas, con el de quien da primero.
    expect(Object.keys(mockStart.mock.calls[0]![2] as object)).toEqual(["es", "en", "pt"]);
    await act(async () => mockWatch.sent("NIDO-0.1.161.apk", 45e6));
    expect(screen.getByTestId("handoff-sent").props.accessibilityValue).toEqual({ min: 0, max: 100, now: 50 });
    mockStop.mockClear();
    await act(async () => unmount());
    expect(mockStop).toHaveBeenCalled();
  });

  it("sin el permiso no crea nada, y dice la otra manera", async () => {
    mockAsk.mockImplementation(async (p: string[]) => Object.fromEntries(p.map((x) => [x, "denied"])));
    await render(<HandoffScreen onClose={jest.fn()} onReceived={jest.fn()} />);
    await press("handoff-give");
    await waitFor(() => expect(screen.getByTestId("handoff-start")).toBeTruthy());
    await press("handoff-start");
    expect(mockStart).not.toHaveBeenCalled();
    expect(screen.getByText(t.errors.permission)).toBeTruthy();
    // En la misma Wi-Fi no hace falta permiso.
    mockStart.mockRejectedValue(new mockError("no-wifi"));
    await press("handoff-same");
    expect(screen.getByText(t.errors["no-wifi"])).toBeTruthy();
  });

  it("si la red se apaga sola, lo dice", async () => {
    await render(<HandoffScreen onClose={jest.fn()} onReceived={jest.fn()} />);
    await press("handoff-give");
    await waitFor(() => expect(screen.getByTestId("handoff-start")).toBeTruthy());
    await press("handoff-start");
    await act(async () => mockWatch.stopped());
    expect(screen.queryByTestId("handoff-url")).toBeNull();
    expect(screen.getByText(t.errors.failed)).toBeTruthy();
  });
});

describe("recibir de otro NIDO", () => {
  const open = async (onReceived = jest.fn()) => {
    await render(<HandoffScreen receiveOnly onClose={jest.fn()} onReceived={onReceived} />);
    await press("handoff-look");
    await waitFor(() => expect(screen.getByTestId("handoff-get")).toBeTruthy());
    return onReceived;
  };

  it("sale marcado lo que le va a este teléfono, y solo se pide lo marcado", async () => {
    const done = await open();
    expect(screen.getByTestId(`handoff-pick-${LIGHT.id}`).props.accessibilityState.checked).toBe(true);
    await press(`handoff-pick-${E5.id}`);
    await press("handoff-get");
    expect((mockReceive.mock.calls[0]![1] as { id: string }[]).map((a) => a.id)).toEqual([LIGHT.id]);
    expect(mockReceive.mock.calls[0]![2]).toBe(LIGHT.id);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("a quien ya tiene modelo no se le cambia", async () => {
    mockFind.mockResolvedValue({ ...found, hasLlm: true });
    await open();
    expect(screen.getByTestId(`handoff-pick-${LIGHT.id}`).props.accessibilityState.checked).toBe(false);
    await press(`handoff-pick-${LIGHT.id}`);
    await press("handoff-get");
    expect(mockReceive.mock.calls[0]![2]).toBeNull();
  });

  it("si no cabe lo dice antes de empezar", async () => {
    mockFree.mockResolvedValue(1e8);
    await open();
    expect(screen.getByTestId("handoff-no-room")).toBeTruthy();
    expect(screen.getByTestId("handoff-get").props.accessibilityState.disabled).toBe(true);
  });

  it("si se corta se puede seguir, o dejarlo y borrar", async () => {
    mockReceive.mockRejectedValueOnce(new mockError("cut")).mockRejectedValueOnce(new mockError("stopped"));
    const done = await open();
    await press("handoff-get");
    expect(screen.getByTestId("handoff-cut")).toBeTruthy();
    await press("handoff-go-on");
    expect(screen.queryByTestId("handoff-cut")).toBeNull();
    await press("handoff-drop");
    expect(mockDrop).toHaveBeenCalledWith([LIGHT, E5].map((a) => a.filename.split("/").pop()));
    expect(done).not.toHaveBeenCalled();
    expect(screen.getByTestId("handoff-look")).toBeTruthy();
  });

  it("una dirección de internet escrita a mano no se prueba", async () => {
    await render(<HandoffScreen receiveOnly onClose={jest.fn()} onReceived={jest.fn()} />);
    await fireEvent.changeText(screen.getByTestId("handoff-address"), "8.8.8.8");
    await press("handoff-look");
    expect(mockFind).not.toHaveBeenCalled();
    expect(screen.getByText(t.errors["bad-address"])).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("handoff-address"), "192.168.1.20");
    await press("handoff-look");
    expect(mockFind).toHaveBeenCalledWith("192.168.1.20");
  });
});
