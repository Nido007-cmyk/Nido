/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, expect, it, jest } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import i18n from "../i18n";
import es from "../i18n/locales/es.json";
import { MODEL_CATALOG } from "../models/manifest";
import { UsbNoSpace, type UsbNote, type UsbProgress, type UsbResult } from "../models/usbImport";
import { UsbImportScreen } from "./UsbImportScreen";

const mockStart = jest.fn();
const mockPutOff = jest.fn(async (_note: unknown) => {});
jest.mock("../models/usbSession", () => ({ startUsb: (...a: unknown[]) => mockStart(...a), putOffUsb: (n: unknown) => mockPutOff(n) }));
jest.mock("../services/haptics", () => ({ selection: jest.fn(), impact: jest.fn(), notification: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));
jest.mock("expo-keep-awake", () => ({ activateKeepAwake: jest.fn(async () => {}), deactivateKeepAwake: jest.fn(async () => {}) }));

const note: UsbNote = { transfer: "t1", language: "es", model: null, files: [], from: "computer" };
const t = es.usbImport;
const wiki = MODEL_CATALOG.find((m) => m.id === "wiki-vital5-e5")!;
beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage("es");
});

it("enseña por dónde va y, al terminar, lo que no entró", async () => {
  let watch!: (p: UsbProgress) => void;
  let finish!: (r: UsbResult) => void;
  mockStart.mockImplementation((_n, w) => {
    watch = w as typeof watch;
    return { result: new Promise<UsbResult>((r) => (finish = r)), unwatch: () => {} };
  });
  const onClose = jest.fn();
  await render(<UsbImportScreen note={note} onClose={onClose} />);
  await act(async () => watch({ state: "copying", asset: wiki, done: 50, total: 200 }));
  expect(screen.getByTestId("usb-progress").props.accessibilityValue).toEqual({ min: 0, max: 100, now: 25 });
  expect(screen.queryByText(t.start)).toBeNull();
  await act(async () => finish({ installed: [], leftOut: { [wiki.filename.split("/").pop()!]: "damaged" } }));
  expect(screen.getByText(t.doneTitle)).toBeTruthy();
  expect(screen.getByText(new RegExp(t.leftOut.damaged))).toBeTruthy();
  await fireEvent.press(screen.getByText(t.start));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("sin sitio lo dice; se puede intentar otra vez o dejar para luego", async () => {
  mockStart.mockImplementation(() => ({ result: Promise.reject(new UsbNoSpace(2e9)), unwatch: () => {} }));
  const onClose = jest.fn();
  await render(<UsbImportScreen note={note} onClose={onClose} />);
  await waitFor(() => expect(screen.getByText(/No hay sitio/)).toBeTruthy());
  await fireEvent.press(screen.getByText(t.retry));
  await waitFor(() => expect(mockStart).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByText(t.later)).toBeTruthy());
  await fireEvent.press(screen.getByText(t.later));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(mockPutOff).toHaveBeenCalledWith(note);
});
