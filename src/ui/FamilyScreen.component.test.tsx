/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** «Los míos», pantalla: avisar a varios, la ficha con lo que se deja a la vista y la mochila con su aviso. */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { emptyFamily, parseFamily, type Family } from "../family/family";

let mockStored: Family;
let mockOpenCard = true;
const mockSave = jest.fn<(f: Family) => void>();
const mockContacts = jest.fn<() => Promise<unknown[]>>();
const mockSend = jest.fn<(c: { name: string }, text: string) => Promise<{ queued: boolean }>>();
const mockOpen = jest.fn(async (_url: string) => true);
const mockRing = jest.fn(async (..._a: unknown[]) => true);
const mockCancel = jest.fn(async (_id: string) => {});
jest.mock("../family/familyStore", () => ({
  loadFamily: async () => mockStored,
  saveFamily: async (f: Family) => {
    mockSave(f);
    mockStored = f;
    return { family: f, openCard: mockOpenCard };
  },
  loadOpenCard: async () => null,
}));
jest.mock("../p2p/store", () => ({ listContacts: () => mockContacts() }));
jest.mock("../services/nidoMessenger", () => ({ getSharedNidoMessenger: () => ({ ensureIdentity: async () => {}, sendChat: (c: { name: string }, t: string) => mockSend(c, t) }) }));
let mockNoReminder = false;
jest.mock("../agent/memory/memoryStore", () => ({ saveReminderWithStatus: async (r: { text: string }) => mockNoReminder ? Promise.reject(new Error("no cabe")) : ({ reminder: { id: "r9", text: r.text } }), deleteReminder: async () => {} }));
jest.mock("../notify/notifications", () => ({ scheduleReminderNotification: (...a: unknown[]) => mockRing(...a), cancelReminderNotification: (id: string) => mockCancel(id) }));
jest.mock("../agent/loop/toolRouter", () => ({ formatDay: (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`, onDay: (d: Date) => `el ${d.getDate()}/${d.getMonth() + 1}` }));
jest.mock("../utils/systemDialogs", () => ({ openAndExpectReturn: async (f: () => unknown) => void (await f()) }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string, v?: Record<string, unknown>) => (v ? `${k} ${Object.values(v).join("|")}` : k), i18n: { language: "es" } }),
}));
jest.mock("./theme/ThemeContext", () => {
  const { daylightTheme } = jest.requireActual("./theme/colors") as typeof import("./theme/colors");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme }) };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { Linking } from "react-native";
import { FamilyScreen } from "./FamilyScreen";

const person = (name: string, c: string, blockedAt: number | null = null) => ({ pkHex: c.repeat(64), name, blockedAt });
const press = async (id: string) => act(async () => void fireEvent.press(screen.getByTestId(id)));
const type = async (id: string, v: string) => act(async () => void fireEvent.changeText(screen.getByTestId(id), v));
const go = async (view: string) => {
  const props = { onClose: jest.fn(), onOpenNido: jest.fn() };
  await render(<FamilyScreen {...props} />);
  await waitFor(() => expect(screen.getByTestId(`family-${view}`)).toBeTruthy());
  await press(`family-${view}`);
  return props;
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(Linking, "openURL").mockImplementation(mockOpen);
  mockStored = emptyFamily();
  mockOpenCard = true;
  mockContacts.mockResolvedValue([person("Ana", "a"), person("Beto", "b"), person("Bloqueado", "c", 5)]);
  mockSend.mockImplementation(async (c) => ({ queued: c.name === "Beto" }));
});

describe("«Estoy bien»", () => {
  it("sin elegir a nadie no se envía; con dos, a cada uno lo que se ve en la pantalla", async () => {
    await go("safe");
    await press("safe-send");
    expect(mockSend).not.toHaveBeenCalled();
    expect(screen.queryByTestId("safe-to-cccccccc")).toBeNull();
    await press("safe-to-aaaaaaaa");
    await press("safe-to-bbbbbbbb");
    await type("safe-note", "En casa de Marta");
    expect(screen.getByTestId("safe-text").props.children).toBe("Estoy bien. En casa de Marta");
    expect(mockSend).not.toHaveBeenCalled();
    await press("safe-send");
    await waitFor(() => expect(screen.getByTestId("safe-results")).toBeTruthy());
    expect(mockSend.mock.calls.map(([c, text]) => [c.name, text])).toEqual([["Ana", "Estoy bien. En casa de Marta"], ["Beto", "Estoy bien. En casa de Marta"]]);
    expect(screen.getByText("family.safe.result.sent Ana")).toBeTruthy();
    expect(screen.getByText("family.safe.result.waiting Beto")).toBeTruthy();
    expect(mockStored.notify).toEqual(["a".repeat(64), "b".repeat(64)]);
  });

  it("con un solo contacto ya sale marcado: un toque y se envía", async () => {
    mockContacts.mockResolvedValue([person("Ana", "a"), person("Bloqueado", "c", 5)]);
    await go("safe");
    await waitFor(() => expect(screen.getByText("family.safe.sendOne Ana")).toBeTruthy());
    await press("safe-send");
    expect(mockSend.mock.calls.map(([c]) => c.name)).toEqual(["Ana"]);
  });

  it("los de la última vez salen marcados si siguen en la lista, y sin nadie marcado el botón pide elegir", async () => {
    mockStored = { ...emptyFamily(), notify: ["b".repeat(64), "d".repeat(64)] };
    await go("safe");
    await waitFor(() => expect(screen.getByText("family.safe.sendOne Beto")).toBeTruthy());
    await press("safe-to-bbbbbbbb");
    expect(screen.getByText("family.safe.pickSomeone")).toBeTruthy();
  });

  it("«Necesito ayuda» recuerda que esto no llama a emergencias", async () => {
    await go("safe");
    await press("safe-help");
    expect(screen.getByTestId("safe-help-warning")).toBeTruthy();
  });

  it("sin contactos dice qué hacer; con teléfonos en la ficha, ofrece el SMS", async () => {
    mockContacts.mockResolvedValue([]);
    mockStored = parseFamily({ card: { contacts: [{ name: "Luis", phone: "555 0101" }] } });
    await go("safe");
    expect(screen.getByTestId("safe-nobody")).toBeTruthy();
    await press("safe-sms");
    expect(mockOpen).toHaveBeenCalledWith("sms:5550101?body=Estoy%20bien.");
  });
});

describe("la ficha", () => {
  it("nace cerrada; al abrirla se ve cómo queda y se puede esconder un dato", async () => {
    await go("card");
    await type("card-name", "Ana");
    await type("card-conditions", "Asma");
    expect(screen.queryByTestId("card-preview")).toBeNull();
    await press("card-open");
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    await press("card-show-conditions");
    await press("card-save");
    expect(mockStored.card).toMatchObject({ name: "Ana", conditions: "Asma", open: true, hidden: ["conditions"] });
  });

  it("si lo que se ve sin desbloquear no se pudo cambiar, se dice", async () => {
    mockOpenCard = false;
    await go("card");
    await press("card-save");
    await waitFor(() => expect(screen.getByText("family.card.openFailed")).toBeTruthy());
  });
});

describe("la mochila", () => {
  it("una lata con mes y año: se guarda con su aviso dos semanas antes", async () => {
    await go("kit");
    await press("kit-add");
    await press("item-save");
    expect(mockSave).not.toHaveBeenCalled();
    const year = new Date().getFullYear() + 2;
    await type("item-name", "Atún");
    await type("item-month", "13");
    await type("item-year", String(year));
    await press("item-save");
    expect(mockSave).not.toHaveBeenCalled();
    await type("item-month", "6");
    await press("item-save");
    expect(mockStored.kit).toMatchObject([{ name: "Atún", expires: `${year}-06-30`, reminderId: "r9" }]);
    expect(mockRing.mock.calls[0]![2]).toEqual(new Date(year, 5, 16, 9));
  });

  it("si el recordatorio no se pone, lo dice; y el viejo solo se quita cuando ya se guardó", async () => {
    mockStored = parseFamily({ kit: [{ id: "k1", name: "Agua", expires: "2090-01-01", reminderId: "r1" }] });
    mockNoReminder = true;
    await go("kit");
    expect(screen.getByText(/2090|1 de enero|good/)).toBeTruthy();
    await press("kit-item-0");
    await press("item-save");
    mockNoReminder = false;
    expect(screen.getByText(/family.kit.savedNoReminder/)).toBeTruthy();
    expect(mockCancel).toHaveBeenCalledWith("r1");
    expect(mockStored.kit[0]!.reminderId).toBeNull();

    mockCancel.mockClear();
    mockSave.mockImplementationOnce(() => { throw new Error("sin sitio"); });
    await press("kit-item-0");
    await press("item-save");
    expect(mockCancel).not.toHaveBeenCalledWith("r1");
  });

  it("al quitar algo se quita también su aviso; la lista de base se añade de un toque", async () => {
    mockStored = parseFamily({ kit: [{ id: "k1", name: "Agua", expires: "2090-01-01", reminderId: "r1" }] });
    await go("kit");
    await press("kit-item-0");
    await press("item-delete");
    expect(mockCancel).toHaveBeenCalledWith("r1");
    expect(mockStored.kit).toEqual([]);
    await type("kit-people", "4");
    await press("kit-pets");
    await press("kit-basics");
    expect(mockStored.kit[0]).toMatchObject({ name: "family.kit.list.water", amount: "family.kit.amounts.litres 46|3" });
    expect(mockStored.kit.some((k) => k.name.endsWith("petFood"))).toBe(true);
    expect(mockStored.kit.some((k) => k.name.endsWith("diapers"))).toBe(false);
  });
});

describe("salir de un formulario sin guardar", () => {
  const goBack = async () => act(async () => void fireEvent.press(screen.getByLabelText("kit.back")));
  it("con algo escrito, pregunta antes de perderlo", async () => {
    await go("card");
    await type("card-name", "Ana");
    await goBack();
    expect(screen.getByTestId("family-leave")).toBeTruthy();
    await press("leave-stay");
    expect(screen.getByTestId("card-name").props.value).toBe("Ana");
    await goBack();
    await press("leave-go");
    expect(screen.getByTestId("family-card")).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
  });
  it("sin cambios, o con lo escrito ya guardado, vuelve sin preguntar", async () => {
    await go("plan");
    await goBack();
    expect(screen.queryByTestId("family-leave")).toBeNull();
    await press("family-plan");
    await type("plan-near", "El árbol");
    await press("plan-save");
    await waitFor(() => expect(screen.getByTestId("family-plan")).toBeTruthy());
    await press("family-plan");
    await goBack();
    expect(screen.queryByTestId("family-leave")).toBeNull();
  });
});
