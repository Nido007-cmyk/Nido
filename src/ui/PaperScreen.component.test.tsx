/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** «Explícame este papel», pantalla: lo del papel sin modelo, el aviso con un toque y el modelo aparte. */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import React from "react";

const mockRead = jest.fn<(f: { uri: string }) => Promise<{ text: string; partial?: { read: number; total: number } }>>();
const mockDiscard = jest.fn(async (_uri: string) => {});
const mockCamera = jest.fn<() => Promise<{ uri: string; name: string } | null>>();
const mockPick = jest.fn<() => Promise<unknown>>();
const mockSave = jest.fn(async (r: { text: string; dueAt: string }) => ({ reminder: { id: "r1", text: r.text }, created: true }));
const mockRing = jest.fn(async (..._a: unknown[]) => true);
const mockGenerate = jest.fn<(o: { signal: AbortSignal }) => Promise<string>>();
jest.mock("../papers/paperSource", () => {
  class PaperSourceError extends Error {
    code: string;
    constructor(why: string) {
      super(why);
      this.code = why;
    }
  }
  return { MAX_PAPER_PAGES: 12, PaperSourceError, photographPaper: () => mockCamera(), readPaperFile: (f: { uri: string }) => mockRead(f), discardPaperFile: (u: string) => mockDiscard(u) };
});
jest.mock("../utils/systemDialogs", () => ({ pickFiles: () => mockPick(), openAndExpectReturn: async (f: () => unknown) => void f() }));
jest.mock("../agent/memory/memoryStore", () => ({ saveReminderWithStatus: (r: { text: string; dueAt: string }) => mockSave(r) }));
jest.mock("../models/settings", () => ({ getEmergencyRegion: async () => "US" }));
jest.mock("../notify/notifications", () => ({ scheduleReminderNotification: (...a: unknown[]) => mockRing(...a) }));
jest.mock("../inference/LlamaEngine", () => ({ llamaEngine: { isGenerating: () => false, hasEmbeddedChatTemplate: () => true, generate: (o: { signal: AbortSignal }) => mockGenerate(o) } }));
jest.mock("../agent/loop/toolRouter", () => ({ reminderWhen: () => " pronto", formatDay: (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`, onDay: (d: Date) => `el ${d.getDate()}/${d.getMonth() + 1}` }));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string, v?: Record<string, unknown>) => (v ? `${k} ${Object.values(v).join("|")}` : k), i18n: { language: "es" } }),
}));
jest.mock("./theme/ThemeContext", () => {
  const { daylightTheme } = jest.requireActual("./theme/colors") as typeof import("./theme/colors");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme }) };
});
jest.mock("react-native-safe-area-context", () => ({ SafeAreaInsetsContext: jest.requireActual<typeof import("react")>("react").createContext(null), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { PaperSourceError } from "../papers/paperSource";
import { PaperScreen } from "./PaperScreen";

const year = new Date().getFullYear() + 1;
const LETTER = `TUCSON ELECTRIC POWER\nStatement date 12/18/${year - 1}\nDue date 06/28/${year}\nAMOUNT DUE\n$142.75\nPlease return this portion with your payment by the due date.`;
/** Un papel que NIDO no conoce. */
const UNKNOWN = `RIVERSIDE GARDEN CLUB\nDear neighbors,\nThe garden club meets in the park every Tuesday evening\nand everyone is welcome to join us with their plants.`;
const EVICTION = `NOTICE TO PAY OR QUIT\nTenant and landlord\nYou must pay the total of $1,225.00 or vacate the property.`;

const show = async (over: Partial<React.ComponentProps<typeof PaperScreen>> = {}) => {
  const props = { onClose: jest.fn(), ensureModel: jest.fn(async () => true), modelBusy: false, ...over };
  await render(<PaperScreen {...props} />);
  return props;
};
const shoot = async (text = LETTER) => {
  mockRead.mockResolvedValueOnce({ text });
  await act(async () => void fireEvent.press(screen.getByTestId("paper-camera")));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockCamera.mockResolvedValue({ uri: "file:///cache/papers/p.jpg", name: "" });
  mockGenerate.mockResolvedValue("Los vecinos se reúnen en el parque.");
});

describe("un papel", () => {
  it("lo que llega compartido se lee al abrir, una vez, y su copia se borra", async () => {
    mockRead.mockResolvedValueOnce({ text: LETTER });
    await show({ initialFiles: [{ uri: "file:///c/compartido.jpg", name: "carta.jpg" }] });
    await waitFor(() => expect(screen.getByTestId("paper-who")).toBeTruthy());
    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(mockDiscard).toHaveBeenCalledWith("file:///c/compartido.jpg");
  });

  it("la foto da lo que piden, cuánto y para cuándo, y se borra", async () => {
    await show();
    await shoot();
    expect(screen.getByTestId("paper-kind")).toBeTruthy();
    expect(screen.getByText("paper.looksLike paper.kinds.bill.name")).toBeTruthy();
    expect(screen.getByText("$142.75")).toBeTruthy();
    expect(screen.getByTestId("paper-date-due")).toBeTruthy();
    expect(screen.queryByTestId("paper-serious")).toBeNull();
    expect(mockDiscard).toHaveBeenCalledWith("file:///cache/papers/p.jpg");
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it("tocar un importe enseña su línea en el texto", async () => {
    await show();
    await shoot();
    expect(screen.queryByTestId("paper-text")).toBeNull();
    await fireEvent.press(screen.getByTestId("paper-amount"));
    expect(screen.getByTestId("paper-text")).toBeTruthy();
  });

  it("solo hay un total: la renta suelta se llama de otra manera", async () => {
    await show();
    await shoot("NOTICE TO PAY\nYou owe rent in the amount of $1,150.00\nYou must pay the total of $1,225.00 within 5 days");
    expect(within(screen.getByTestId("paper-amount")).getByText("$1,225.00")).toBeTruthy();
    expect(screen.getByText(/\$1,150\.00, paper\.amounts\.other/)).toBeTruthy();
  });

  it("un desalojo avisa antes de nada", async () => {
    await show();
    await shoot(EVICTION);
    expect(screen.getByTestId("paper-serious")).toBeTruthy();
    expect(screen.getByText("paper.kinds.eviction.who")).toBeTruthy();
  });

  it("la ayuda oficial del país sale con su teléfono y su fuente", async () => {
    await show();
    await shoot(EVICTION);
    await waitFor(() => expect(screen.getByTestId("paper-help-hud")).toBeTruthy());
    expect(screen.getByText("1-800-569-4287")).toBeTruthy();
    expect(screen.getAllByText(/paper\.help\.from consumerfinance\.gov/).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("paper-scam")).toBeNull();
  });

  it("un papel «oficial» que pide tarjetas de regalo avisa de estafa", async () => {
    await show();
    await shoot("INTERNAL REVENUE SERVICE\nFINAL NOTICE\nYou owe taxes. A warrant will be issued today.\nPay $2,400 with gift cards to avoid arrest.");
    expect(screen.getByTestId("paper-scam")).toBeTruthy();
  });

  it("otra página se suma; otro papel empieza de cero", async () => {
    await show();
    await shoot();
    mockRead.mockResolvedValueOnce({ text: "Questions? Call 1-800-555-0142" });
    await act(async () => void fireEvent.press(screen.getByRole("button", { name: "paper.more.camera" })));
    expect(screen.getByText("1-800-555-0142")).toBeTruthy();
    expect(screen.getByText("$142.75")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("paper-other"));
    expect(screen.getByTestId("paper-camera")).toBeTruthy();
  });
});

describe("cuando no se puede", () => {
  it("casi sin letras no adivina", async () => {
    await show();
    await shoot("l1 | .");
    expect(screen.getByTestId("paper-poor")).toBeTruthy();
    expect(screen.queryByTestId("paper-kind")).toBeNull();
  });
  it("volver de la cámara sin foto no dice nada", async () => {
    mockCamera.mockResolvedValueOnce(null);
    await show();
    await act(async () => void fireEvent.press(screen.getByTestId("paper-camera")));
    expect(screen.queryByTestId("paper-trouble")).toBeNull();
    expect(screen.getByTestId("paper-camera")).toBeTruthy();
  });
  it("dice por qué, y las copias se borran aunque falle la lectura", async () => {
    mockPick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: "a", name: "a.pdf" }, { uri: "b", name: "b.jpg" }] });
    mockRead.mockRejectedValueOnce(new PaperSourceError("password")).mockResolvedValueOnce({ text: LETTER });
    await show();
    await act(async () => void fireEvent.press(screen.getByTestId("paper-files")));
    expect(screen.getByText("paper.trouble.password")).toBeTruthy();
    expect(screen.getByText("$142.75")).toBeTruthy();
    expect(mockDiscard.mock.calls.map((c) => c[0])).toEqual(["a", "b"]);
  });
});

describe("el recordatorio", () => {
  it("no se pone hasta que la persona elige cuándo", async () => {
    await show();
    await shoot();
    await fireEvent.press(screen.getByRole("button", { name: "paper.reminder.button" }));
    expect(mockSave).not.toHaveBeenCalled();
    await act(async () => void fireEvent.press(screen.getByTestId("paper-remind-dayBefore")));
    expect(mockSave).toHaveBeenCalledTimes(1);
    const { text, dueAt } = mockSave.mock.calls[0]![0];
    expect(text).toContain("$142.75");
    expect(new Date(dueAt)).toEqual(new Date(year, 5, 27, 9));
    expect(screen.getByText(/^paper\.reminder\.saved /)).toBeTruthy();
  });
  it("si no va a sonar, lo dice; si no se guardó, también", async () => {
    mockRing.mockResolvedValueOnce(false);
    await show();
    await shoot();
    const set = async () => {
      await fireEvent.press(screen.getByRole("button", { name: "paper.reminder.button" }));
      await act(async () => void fireEvent.press(screen.getByTestId("paper-remind-dayBefore")));
    };
    await set();
    expect(screen.getByText(/^paper\.reminder\.savedSilent /)).toBeTruthy();
    mockSave.mockRejectedValueOnce(new Error("disco lleno"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await set();
    expect(screen.getByText("paper.reminder.failed")).toBeTruthy();
    warn.mockRestore();
  });
});

describe("el modelo", () => {
  it("en un papel conocido no se ofrece: lo importante sale de texto fijo", async () => {
    await show();
    await shoot(EVICTION);
    expect(screen.getByTestId("paper-means-payOrLeave")).toBeTruthy();
    expect(screen.queryByTestId("paper-explain")).toBeNull();
    await fireEvent.press(screen.getByTestId("paper-means-payOrLeave"));
    expect(screen.getByTestId("paper-text")).toBeTruthy();
  });
  it("se pide aparte y se marca como suyo", async () => {
    await show();
    await shoot(UNKNOWN);
    await act(async () => void fireEvent.press(screen.getByTestId("paper-explain")));
    await waitFor(() => expect(screen.getByTestId("paper-explained")).toBeTruthy());
    expect(screen.getByText("Los vecinos se reúnen en el parque.")).toBeTruthy();
    expect(screen.getByText("paper.model.byModelOther")).toBeTruthy();
  });
  it("sin modelo lo dice y lo demás sigue", async () => {
    await show({ ensureModel: jest.fn(async () => false) });
    await shoot(UNKNOWN);
    await act(async () => void fireEvent.press(screen.getByTestId("paper-explain")));
    expect(screen.getByText("paper.model.noModel")).toBeTruthy();
    expect(screen.getByTestId("paper-kind")).toBeTruthy();
  });
  it("con el chat escribiendo, espera", async () => {
    await show({ modelBusy: true });
    await shoot(UNKNOWN);
    await fireEvent.press(screen.getByTestId("paper-explain"));
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(screen.getByText("paper.model.busy")).toBeTruthy();
  });
  it("parar deja la pantalla como estaba; salir también para", async () => {
    let signal: AbortSignal | undefined;
    mockGenerate.mockImplementation((o) => new Promise((done) => {
      signal = o.signal;
      o.signal.addEventListener("abort", () => done("Los vecinos se reúnen en el parque."));
    }));
    await show();
    await shoot(UNKNOWN);
    await act(async () => void fireEvent.press(screen.getByTestId("paper-explain")));
    await act(async () => void fireEvent.press(screen.getByTestId("paper-stop")));
    expect(signal!.aborted).toBe(true);
    expect(screen.queryByTestId("paper-explained")).toBeNull();
    await act(async () => void fireEvent.press(screen.getByTestId("paper-explain")));
    await screen.unmount();
    expect(signal!.aborted).toBe(true);
  });
});
