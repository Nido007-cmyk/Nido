/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { Linking } from "react-native";

let mockPending: { latestAppVersion: string; tag: string } | null = null;
let mockKnown: { latestAppVersion: string; tag: string } | null = null;
let mockResult = "current";
const mockCheck = jest.fn();
const mockListeners = new Set<() => void>();
jest.mock("./theme", () => {
  const { daylightTheme } = require("./theme/colors");
  const { getTypography } = require("./theme/typography");
  return { useTheme: () => ({ colors: daylightTheme, typography: getTypography("standard") }) };
});
jest.mock("react-i18next", () => {
  const t = (k: string, v?: object) => (v ? `${k} ${JSON.stringify(v)}` : k);
  return { useTranslation: () => ({ t }) };
});
jest.mock("../security/backup", () => ({ APP_VERSION: "0.1.164" }));
jest.mock("../utils/systemDialogs", () => ({ openAndExpectReturn: async (f: () => unknown) => f() }));
jest.mock("../services/versionNotice", () => ({
  pendingVersionNotice: async () => mockPending,
  knownLatestVersion: async () => mockKnown,
  dismissVersionNotice: async () => {
    mockPending = null;
    mockListeners.forEach((f) => f());
  },
  checkLatestVersion: async () => {
    mockCheck();
    return mockResult;
  },
  subscribeVersionNotice: (f: () => void) => {
    mockListeners.add(f);
    return () => mockListeners.delete(f);
  },
}));
import { VersionNoticeCard } from "./VersionNoticeCard";

const NEW = { latestAppVersion: "0.1.165", tag: "v0.1.165-alpha" };
const PAGE = "https://github.com/Nido007-cmyk/Nido/releases/tag/v0.1.165-alpha";
const show = async () => {
  await render(<VersionNoticeCard />);
  await act(async () => {});
};
const tap = async (label: string) => {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
};

beforeEach(() => {
  mockPending = mockKnown = null;
  mockResult = "current";
  mockCheck.mockClear();
});

describe("VersionNoticeCard", () => {
  it("con una más nueva, la nombra y abre la página de esa release", async () => {
    mockPending = NEW;
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true as never);
    await show();
    expect(screen.getByText("versionNotice.title")).toBeTruthy();
    expect(screen.getByText(/0\.1\.165.*0\.1\.164/)).toBeTruthy();
    await tap("versionNotice.open");
    expect(open).toHaveBeenCalledWith(PAGE);
    expect(mockCheck).not.toHaveBeenCalled();
  });
  it("«Ahora no» la quita", async () => {
    mockPending = NEW;
    await show();
    await tap("versionNotice.dismiss");
    expect(screen.queryByText("versionNotice.title")).toBeNull();
  });
  it("sin aviso, no pregunta hasta que se toca el botón", async () => {
    await show();
    expect(screen.queryByText("versionNotice.title")).toBeNull();
    expect(mockCheck).not.toHaveBeenCalled();
    await tap("versionNotice.check");
    expect(mockCheck).toHaveBeenCalledTimes(1);
    expect(screen.getByText("versionNotice.current")).toBeTruthy();
  });
  it("si no se pudo comprobar, lo dice", async () => {
    mockResult = "failed";
    await show();
    await tap("versionNotice.check");
    expect(screen.getByText("versionNotice.failed")).toBeTruthy();
  });
  it("la descartada no vuelve como aviso, pero buscándola a mano se puede abrir", async () => {
    mockResult = "newer";
    mockKnown = NEW;
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true as never);
    await show();
    await tap("versionNotice.check");
    expect(screen.queryByText("versionNotice.title")).toBeNull();
    expect(screen.getByText("versionNotice.dismissed")).toBeTruthy();
    await tap("versionNotice.open");
    expect(open).toHaveBeenLastCalledWith(PAGE);
  });
});
