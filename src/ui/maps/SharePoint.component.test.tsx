/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Mandar un punto del mapa a un contacto (2026-12-21). */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("react-i18next", () => {
  const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k);
  return { useTranslation: () => ({ t, i18n: { language: "es" } }) };
});
jest.mock("../theme", () => ({
  useTheme: () => ({
    colors: { id: "daylight", bg: { cardElevated: "#fff" }, text: { heading: "#000", primary: "#111", secondary: "#555" }, border: { default: "#ccc" } },
    typography: { ui: { title: {}, body: {}, caption: {} } },
  }),
}));
jest.mock("../kit/colors", () => ({ kitColors: () => ({ accentSoft: "#eee", accentText: "#063" }) }));

const mockContacts = { list: [] as Array<{ pkHex: string; name: string; verified: boolean; blockedAt?: number | null }>, fail: false };
jest.mock("../../p2p/store", () => ({
  listContacts: async () => {
    if (mockContacts.fail) throw new Error("base cerrada");
    return mockContacts.list;
  },
}));
const mockSend = jest.fn(async (_name: string, _text: string): Promise<{ id: string; queued: boolean }> => ({ id: "1", queued: false }));
jest.mock("../../services/nidoMessenger", () => ({
  getSharedNidoMessenger: () => ({ ensureIdentity: async () => undefined, sendChat: mockSend }),
}));

const { SharePoint } = require("./SharePoint");
const { meetingPointIn } = require("../../p2p/meetingPoint");

const hospital = { kind: "hospital", name: "Banner", lat: 32.2405, lon: -110.9459 };
const press = (label: string) =>
  act(async () => {
    fireEvent.press(screen.getByLabelText(label));
  });
const show = async (what: unknown, onClose: () => void = () => undefined) => {
  await render(<SharePoint what={what} onClose={onClose} />);
  for (let i = 0; i < 4; i++) await act(async () => {});
};

beforeEach(() => {
  mockContacts.list = [
    { pkHex: "a", name: "Ana", verified: true },
    { pkHex: "b", name: "Beto", verified: true, blockedAt: 5 },
  ];
  mockContacts.fail = false;
  mockSend.mockReset();
  mockSend.mockImplementation(async () => ({ id: "1", queued: false }));
});

describe("SharePoint", () => {
  it("manda el lugar, y nada de dónde estás; a un bloqueado ni se le ofrece", async () => {
    await show({ place: hospital });
    expect(screen.getByText("mapScreen.share.what")).toBeTruthy();
    expect(screen.queryByText("Beto")).toBeNull();
    await press('mapScreen.share.to:{"name":"Ana"}');
    expect(mockSend).toHaveBeenCalledTimes(1);
    const [name, text] = mockSend.mock.calls[0];
    expect(name).toBe("Ana");
    expect(meetingPointIn(text)).toEqual({ lat: 32.2405, lon: -110.9459, name: "Banner", note: 'mapScreen.share.meet:{"name":"Banner"}' });
    expect(screen.getByText('mapScreen.share.sent:{"name":"Ana"}')).toBeTruthy();
  });

  const here = (lat: number, live = true) => ({ place: { kind: "pin", name: "", lat, lon: -110.9 }, mine: { accuracyM: 7.6, live } });

  it("mi ubicación dice su margen y su hora: quien la lea más tarde sabe de cuándo es", async () => {
    jest.spyOn(Date, "now").mockReturnValue(new Date(2026, 11, 21, 21, 52).getTime());
    await show(here(32.1));
    expect(screen.getByText("mapScreen.share.whatMine")).toBeTruthy();
    await press('mapScreen.share.to:{"name":"Ana"}');
    expect(meetingPointIn(mockSend.mock.calls[0][1])).toMatchObject({
      lat: 32.1,
      name: "",
      note: 'mapScreen.share.here:{"length":"8 m","when":"21/12/2026 21:52"}',
    });
    jest.restoreAllMocks();
  });

  it("se manda la posición del momento de enviar; si ya no es la de ahora, se espera", async () => {
    const ui = await render(<SharePoint what={here(32.1)} onClose={() => undefined} />);
    for (let i = 0; i < 4; i++) await act(async () => {});
    await ui.rerender(<SharePoint what={here(32.2, false)} onClose={() => undefined} />);
    expect(screen.getByText("mapScreen.share.wait")).toBeTruthy();
    await press('mapScreen.share.to:{"name":"Ana"}');
    expect(mockSend).not.toHaveBeenCalled();
    await ui.rerender(<SharePoint what={here(32.3)} onClose={() => undefined} />);
    await press('mapScreen.share.to:{"name":"Ana"}');
    expect(meetingPointIn(mockSend.mock.calls[0][1])).toMatchObject({ lat: 32.3 });
  });

  it("a un contacto sin verificar se le distingue antes de mandarle nada", async () => {
    mockContacts.list = [{ pkHex: "c", name: "Caro", verified: false }];
    await show(here(32.1));
    expect(screen.getByLabelText('mapScreen.share.to:{"name":"Caro"}nido.unverifiedSuffix')).toBeTruthy();
  });

  it("un punto sin nombre, y un lugar sin nombre con el de su clase", async () => {
    await show({ place: { kind: "pin", name: "mapScreen.search.pin", lat: 1, lon: 2 } });
    await press('mapScreen.share.to:{"name":"Ana"}');
    expect(meetingPointIn(mockSend.mock.calls[0][1])).toMatchObject({ name: "", note: "mapScreen.share.meetPin" });
  });

  it("si no está cerca se guarda y se dice; dos toques seguidos mandan uno", async () => {
    let release: (r: { id: string; queued: boolean }) => void = () => undefined;
    mockSend.mockImplementation(() => new Promise((r) => { release = r; }));
    await show({ place: hospital });
    await press('mapScreen.share.to:{"name":"Ana"}');
    await press('mapScreen.share.to:{"name":"Ana"}');
    expect(mockSend).toHaveBeenCalledTimes(1);
    await act(async () => release({ id: "1", queued: true }));
    expect(screen.getByText('mapScreen.share.queued:{"name":"Ana"}')).toBeTruthy();
  });

  it("un fallo se dice con palabras y se puede volver a intentar", async () => {
    mockSend.mockRejectedValueOnce(new Error("lo que sea"));
    await show({ place: hospital });
    await press('mapScreen.share.to:{"name":"Ana"}');
    expect(screen.getByText(/^nido\.errors\./)).toBeTruthy();
    await press('mapScreen.share.to:{"name":"Ana"}');
    expect(screen.getByText('mapScreen.share.sent:{"name":"Ana"}')).toBeTruthy();
  });

  it("sin contactos, o sin poder leerlos, explica qué hacer", async () => {
    mockContacts.list = [];
    await show({ place: hospital });
    expect(screen.getByText("mapScreen.share.none")).toBeTruthy();
  });
});
