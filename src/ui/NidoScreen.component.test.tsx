/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// T-17 (0.1.99) · m-95: la primera red de tests de NidoScreen
// IMPORTANDO la pantalla real (2.300 líneas, la pantalla P2P
// completa: hasta hoy ningún test la importaba; lo más cercano,
// nidoScreenGuard.test.ts, prueba el protocolo y la estructura sin
// montarla). El arnés sigue el patrón de SourceFootnotes: tema e
// i18n mockeados, el mensajero compartido sustituido por uno inerte
// con la forma que la pantalla lee al montar, el store P2P
// controlado por el test, y las pestañas pesadas como stubs.
//
// La red cubre montaje y navegación básica: barra de pestañas con
// «chats» activa, estado vacío sin contactos, el botón de cierre y
// la lista con un contacto. Los flujos P2P (emparejar, enviar,
// negociar) viven en los tests de src/p2p/ y no se duplican aquí.
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

jest.mock("./theme", () => ({
  useTheme: () => ({
    colors: {
      bg: { surface: "#000", cardElevated: "#111", subtle: "#222", card: "#111", black: "#000", modalOverlay: "rgba(0,0,0,0.5)", terminal: "#333" },
      text: { heading: "#fff", primary: "#eee", secondary: "#ccc", dim: "#999", muted: "#888", accentCyan: "#0ff", accentEmerald: "#0f0", inverse: "#000" },
      border: { default: "#444", subtle: "#555" },
      emerald: { 400: "#3ECF6F", 500: "#2F9E44", 600: "#227A35", bgSubtle: "rgba(47,158,68,0.10)", border: "#2F9E44" },
      amber: { 500: "#D97706", 600: "#B07C2A", bgSubtle: "rgba(217,119,6,0.10)", border: "#B07C2A" },
      crimson: { 400: "#C05A44", 500: "#B3442F", bgSubtle: "rgba(179,68,47,0.10)", border: "#B3442F" },
      cyan: { 400: "#22D3EE", 500: "#06B6D4", border: "#0aa" },
    },
    typography: {
      ui: {
        body: { fontSize: 16, lineHeight: 22 },
        bodyLg: { fontSize: 17, lineHeight: 24 },
        caption: { fontSize: 13, lineHeight: 18 },
        subtext: { fontSize: 14, lineHeight: 19 },
        titleSm: { fontSize: 15, lineHeight: 20 },
        title: { fontSize: 20, lineHeight: 26 },
        titleLg: { fontSize: 24, lineHeight: 30 },
      },
      mono: { xs: { fontSize: 11, lineHeight: 14 }, sm: { fontSize: 12, lineHeight: 16 }, base: { fontSize: 13, lineHeight: 18 } },
    },
  }),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "es" } }),
}));

jest.mock("../services/haptics", () => ({
  impact: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));

// El mensajero inerte: la forma exacta que la pantalla lee al
// montar (identidad, código, enlace, revocaciones, sondeo del
// servidor) y nada con efectos.
const mockMessenger = {
  ensureIdentity: jest.fn(async () => ({ fingerprint: "AB CD EF", pkHex: "c0ffee" })),
  myPairingCode: jest.fn(async () => "NIDO-CODIGO-DE-PRUEBA"),
  connectedPeers: jest.fn(() => []),
  startLink: jest.fn(async () => {}),
  stopLink: jest.fn(async () => {}),
  serverStatus: jest.fn(() => ({ alive: true, acceptedCount: 0, lastAcceptAt: 0 })),
  isRevoked: jest.fn(async () => false),
  getRevocationStoreStatus: jest.fn(async () => ({ healthy: true })),
  contacts: jest.fn(async () => []),
  connectPeer: jest.fn(async () => {}),
  disconnectPeer: jest.fn(async () => {}),
  handshakeInProgress: jest.fn(() => false),
  shouldDialPeer: jest.fn(() => false),
  getSessionTag: jest.fn(() => null),
  sendDelegationMessage: jest.fn(async () => {}),
  sendChat: jest.fn(async () => ({ queued: false })),
  sessionUsesV5: jest.fn(() => false),
  sessionV5Warning: jest.fn(async () => false),
  chainAlert: jest.fn(async () => false),
  pqStatus: jest.fn(() => "none"),
  getDisappearingTimer: jest.fn(async () => 0),
};
jest.mock("../services/nidoMessenger", () => ({
  getSharedNidoMessenger: () => mockMessenger,
}));

let mockContacts: any[] = [];
let mockConversation: any[] = [];
jest.mock("../p2p/store", () => ({
  listContacts: async () => mockContacts,
  findContactRowAny: async () => null,
  getConversation: async () => mockConversation,
  deleteMessage: async () => {},
  setContactBlocked: async () => true,
  savePeerReport: async () => {},
  hasPeerReport: async () => false,
  getSigningKeypair: async () => ({ publicKey: new Uint8Array(32) }),
  getKnownMacs: async () => [],
  listV4CapablePks: async () => new Set(),
  DISAPPEAR_OPTIONS_SEC: [0, 60, 3600, 86400],
  P2PIdentityKeyLossError: class P2PIdentityKeyLossError extends Error {},
}));

// Cierre Play (tanda 2): la puerta de términos del relevo. Por defecto
// aceptada (los tests de montaje ejercen la pantalla ya aceptada); el
// bloque de la puerta la pone a false.
let mockTermsAccepted = true;
const mockSetTermsAccepted = jest.fn(async (_v?: boolean) => {});
jest.mock("../models/settings", () => ({
  getP2pTermsAccepted: async () => mockTermsAccepted,
  setP2pTermsAccepted: (v?: boolean) => mockSetTermsAccepted(v),
}));

// «Traducir» lleva el motor del modelo; tiene su propia prueba.
jest.mock("./nido/TranslateMessage", () => ({ usualLang: () => null, TranslateMessage: () => null }));

jest.mock("../p2p/messenger", () => ({ DEDUP_RETENTION_DAYS: 90 }));

jest.mock("../p2p/reconnectManager", () => ({
  reconnectManager: { notifyPeerFound: jest.fn(), notifyPeerLost: jest.fn(), cancel: jest.fn(), cancelAll: jest.fn(), schedule: jest.fn(), setConnector: jest.fn() },
}));

jest.mock("../p2p/relay/relayService", () => ({ relayFlags: async () => ({}) }));

jest.mock("../p2p/nativeTransport", () => ({
  extractLanAddress: () => null,
  extractMac: () => null,
  loadNidoP2PBindings: () => null,
}));

jest.mock("../p2p/batteryHint", () => ({
  shouldShowBatteryHint: async () => false,
  dismissBatteryHint: async () => {},
  openBatterySettings: () => false,
}));

jest.mock("../p2p/pairingCeremony", () => ({ runPairingCeremony: jest.fn(async () => ({})) }));

jest.mock("../p2p/negotiationService", () => ({
  negotiationService: { setLocalIdentity: jest.fn(), setLocalSigningPk: jest.fn() },
}));

jest.mock("../p2p/startupReconnect", () => ({ reconnectKnownContactsOnce: jest.fn(async () => {}) }));

jest.mock("../p2p/crypto", () => ({ toHex: () => "" }));

jest.mock("../p2p/p2pErrorText", () => ({ describeP2PError: () => ({ key: "nido.errorGeneric" }) }));

jest.mock("../agent/delegation/delegationService", () => ({
  delegationService: { setSendFunction: jest.fn(), setSessionTagLookup: jest.fn() },
}));

jest.mock("../config/featureFlags", () => ({ loadFeatureFlags: jest.fn(async () => ({})) }));

jest.mock("../utils/secretClipboard", () => ({ copyPrivate: jest.fn(async () => true) }));

jest.mock("nido-secure-dialog", () => ({ showSecureAlert: jest.fn(async () => false) }));

jest.mock("./useSecureScreen", () => ({ useSecureScreen: () => {} }));

jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("./components/calm/NidoMascot", () => ({ NidoMascot: () => null }));
jest.mock("./NegotiationsTab", () => ({ NegotiationsTab: () => null }));
jest.mock("./PacksTab", () => ({ PacksTab: () => null }));
jest.mock("./RemoteTasksCard", () => ({ RemoteTasksCard: () => null }));
jest.mock("./RelayCard", () => ({ RelayCard: () => null }));

const { NidoScreen } = require("./NidoScreen");

describe("NidoScreen · red de montaje (m-95)", () => {
  beforeEach(() => {
    mockContacts = [];
    mockTermsAccepted = true;
    jest.clearAllMocks();
  });

  it("monta y pinta la barra de pestañas con «chats» activa", async () => {
    await render(<NidoScreen onClose={() => {}} />);
    const chats = await screen.findByLabelText("nido.tabChats");
    expect(chats.props.accessibilityState?.selected).toBe(true);
    for (const key of ["nido.tabContacts", "nido.tabLink", "nido.tabNegotiations", "nido.tabPacks"]) {
      expect(screen.getByLabelText(key).props.accessibilityState?.selected).toBe(false);
    }
    // El enlace arrancó y la identidad se pidió una vez.
    expect(mockMessenger.ensureIdentity).toHaveBeenCalled();
    expect(mockMessenger.startLink).toHaveBeenCalled();
  });

  it("sin contactos, la pestaña de chats enseña su estado vacío", async () => {
    await render(<NidoScreen onClose={() => {}} />);
    expect(await screen.findByText("nido.noContactsTitle")).toBeTruthy();
    expect(screen.getByText("nido.noContactsBody")).toBeTruthy();
  });

  it("es una pestaña: sin botón de cierre junto a la barra que ya lleva a las demás", async () => {
    await render(<NidoScreen onClose={() => {}} />);
    expect(await screen.findByText("nido.noContactsTitle")).toBeTruthy();
    expect(screen.queryByLabelText("kit.back")).toBeNull();
  });

  it("con un contacto en el store, la lista lo pinta", async () => {
    mockContacts = [{ pkHex: "aabbcc", name: "Ana", verified: true }];
    await render(<NidoScreen onClose={() => {}} />);
    expect(await screen.findByText("Ana")).toBeTruthy();
    expect(screen.queryByText("nido.noContactsTitle")).toBeNull();
    // La fila es pulsable y su etiqueta compone nombre y estado (A1:
    // antes era solo el nombre; el estado quedaba en el punto de
    // color y en el subtítulo, invisibles para TalkBack).
    expect(screen.getByLabelText(/Ana, nido\.offline.*nido\.verifiedSuffix/)).toBeTruthy();
  });

  it("sin aceptar los términos del relevo, la puerta tapa las funciones y aceptar la abre", async () => {
    mockTermsAccepted = false;
    await render(<NidoScreen onClose={() => {}} />);
    // La puerta se enseña y el contenido del relevo no.
    expect(await screen.findByText("nido.termsTitle")).toBeTruthy();
    expect(screen.getByText("nido.termsBody")).toBeTruthy();
    expect(screen.queryByText("nido.noContactsTitle")).toBeNull();
    // Auditoría de Claude: tampoco arranca el enlace (descubrimiento y
    // reconexión) mientras la puerta está cerrada.
    expect(mockMessenger.startLink).not.toHaveBeenCalled();
    // Al aceptar: se guarda la aceptación, el contenido aparece y el
    // enlace arranca.
    await fireEvent.press(screen.getByLabelText("nido.termsAccept"));
    expect(mockSetTermsAccepted).toHaveBeenCalledWith(true);
    expect(await screen.findByText("nido.noContactsTitle")).toBeTruthy();
    expect(mockMessenger.startLink).toHaveBeenCalled();
  });
});


describe("NidoScreen · un punto de encuentro en un mensaje (2026-12-21)", () => {
  const geo = "geo:32.240500,-110.945900?q=32.240500,-110.945900(Banner)";
  const message = (id: string, text: string) => ({ id, dir: "in", peerPk: "aabbcc", type: "chat", text, status: "read", ts: 1 });
  beforeEach(() => {
    mockContacts = [{ pkHex: "aabbcc", name: "Ana", verified: true }];
    mockTermsAccepted = true;
    jest.clearAllMocks();
  });
  afterEach(() => {
    mockConversation = [];
  });

  it("enseña la frase y un botón que abre el mapa en ese punto; el enlace no se ve", async () => {
    mockConversation = [message("1", `Nos vemos aquí: Banner\n${geo}`), message("2", "geo:95,0 no es un sitio")];
    const onOpenMap = jest.fn();
    await render(<NidoScreen onClose={() => {}} onOpenMap={onOpenMap} />);
    await fireEvent.press(await screen.findByLabelText(/Ana, nido\.offline/));
    expect(await screen.findByText("Nos vemos aquí: Banner")).toBeTruthy();
    expect(screen.queryByText(/geo:32/)).toBeNull();
    // Un punto imposible se queda en texto, sin botón.
    expect(screen.getByText("geo:95,0 no es un sitio")).toBeTruthy();
    const open = screen.getAllByLabelText("mapScreen.share.open");
    expect(open).toHaveLength(1);
    await fireEvent.press(open[0]);
    expect(onOpenMap).toHaveBeenCalledWith({ kind: "pin", name: "Banner", lat: 32.2405, lon: -110.9459 });
  });
});

describe("NidoScreen · fila del contacto emparejado (defecto UI 0.1.147)", () => {
  beforeEach(() => {
    mockContacts = [];
    mockTermsAccepted = true;
    jest.clearAllMocks();
  });

  it("offline y sin verificar: los seis botones, el nombre en su cabecera y botones de 48 (0.1.151)", async () => {
    // El peor caso de la foto del dueño: contacto offline (sale
    // Connect) y sin verificar (sale Verify), más Block, Revoke,
    // Delete y Report — los seis botones a la vez.
    mockContacts = [{ pkHex: "aabbccdd", name: "Ana", verified: false }];
    await render(<NidoScreen onClose={() => {}} />);
    await fireEvent.press(await screen.findByLabelText("nido.tabContacts"));
    expect(await screen.findByText("nido.pairedCount")).toBeTruthy();
    for (const key of ["nido.connect", "nido.verify", "nido.block", "nido.revoke", "common.delete", "nido.report"]) {
      expect(screen.getByText(key)).toBeTruthy();
    }
    // 0.1.151 (foto del dueño: «mejora la forma de mostrar la información
    // de contactos»): el nombre va en su propia cabecera, a todo el ancho
    // menos la inicial, y los botones bajan a filas propias por grupos.
    // jest no ejecuta Yoga: la guarda es de estructura y estilo.
    const nameNode = screen.getAllByText("Ana").find((n) => {
      const header = n.parent?.parent;
      return header ? StyleSheet.flatten(header.props.style)?.flexDirection === "row" : false;
    });
    expect(nameNode).toBeTruthy();
    const info = StyleSheet.flatten(nameNode!.parent!.props.style);
    expect(info?.flex).toBe(1);
    const header = nameNode!.parent!.parent!;
    // En la cabecera solo están la inicial y el bloque del nombre: ningún botón.
    const headerText = JSON.stringify(header.props.children, (k, v) => (k === "_owner" ? undefined : v));
    for (const key of ["nido.connect", "nido.verify", "nido.block", "nido.revoke", "nido.report"]) {
      expect(headerText.includes(`"${key}"`)).toBe(false);
    }
    // Todos los botones de la tarjeta miden al menos 48.
    for (const key of ["nido.connect", "nido.verify", "nido.block", "nido.revoke", "common.delete", "nido.report"]) {
      let node = screen.getByText(key).parent;
      while (node && StyleSheet.flatten(node.props.style)?.minHeight === undefined) node = node.parent;
      expect(StyleSheet.flatten(node!.props.style)?.minHeight).toBeGreaterThanOrEqual(48);
    }
  });

  // A1 (accesibilidad): la etiqueta de la fila del chat compone
  // nombre + estado, la misma cadena que pinta el subtítulo. Antes
  // la etiqueta era solo el nombre y el estado (al alcance, la
  // verificación, el bloqueo) vivía en el punto de color y en el
  // texto visual, que la etiqueta explícita sustituye para
  // TalkBack: un estado de seguridad quedaba invisible. La `t` del
  // arnés devuelve las claves, así que la etiqueta buscada es la
  // composición de claves.
  const setConnectedPeers = (pks: string[]) =>
    (mockMessenger.connectedPeers as unknown as { mockReturnValue: (v: string[]) => void }).mockReturnValue(pks);

  it("A1 · verificado y al alcance: la etiqueta anuncia nombre, alcance y verificación", async () => {
    mockContacts = [{ pkHex: "aabbccdd", name: "Ana", verified: true }];
    setConnectedPeers(["aabbccdd"]);
    await render(<NidoScreen onClose={() => {}} />);
    const row = await screen.findByLabelText(/Ana, nido\.online.*nido\.verifiedSuffix/);
    expect(row).toBeTruthy();
    expect(row.props.accessibilityLabel).not.toContain("nido.blockedSuffix");
  });

  it("29 dic: «no se pudo conectar» desaparece en cuanto el contacto está al alcance", async () => {
    mockContacts = [{ pkHex: "aabbccdd", name: "Ana", verified: true }];
    setConnectedPeers([]);
    mockMessenger.startLink.mockClear();
    await render(<NidoScreen onClose={() => {}} />);
    await screen.findByLabelText(/Ana, nido\.offline/);
    const eventos = (mockMessenger.startLink.mock.calls as unknown as [{ onError: (m: string) => void; onPeerFound: (p: object) => void }][]).at(-1)![0];
    await act(async () => { eventos.onError("connect failed"); });
    expect(screen.queryByText("nido.linkActive")).toBeNull();
    await act(async () => { eventos.onPeerFound({ pkHex: "aabbccdd", alias: "Ana" }); });
    expect(await screen.findByLabelText(/Ana, nido\.online/)).toBeTruthy();
    expect(screen.queryByText("nido.linkStopped") ?? screen.queryByText("nido.linkActive")).toBeTruthy();
  });

  it("29 dic: «esperando confirmación» se retira solo cuando el mensaje llega", async () => {
    mockContacts = [{ pkHex: "aabbccdd", name: "Ana", verified: true }];
    setConnectedPeers(["aabbccdd"]);
    mockConversation = [{ id: "m0", dir: "out", type: "chat", text: "antes", ts: 1, status: "delivered" }];
    await render(<NidoScreen onClose={() => {}} />);
    await fireEvent.press(await screen.findByLabelText(/Ana, nido\.online/));
    await fireEvent.changeText(await screen.findByPlaceholderText("nido.messagePlaceholder"), "hola");
    mockConversation = [...mockConversation, { id: "m1", dir: "out", type: "chat", text: "hola", ts: 2, status: "sent" }];
    await fireEvent.press(screen.getByLabelText("nido.sendMessage"));
    expect(await screen.findByText("nido.sentNotice")).toBeTruthy();
    mockConversation = mockConversation.map((m) => ({ ...m, status: "delivered" }));
    await waitFor(() => expect(screen.queryByText("nido.sentNotice")).toBeNull(), { timeout: 6000 });
    mockConversation = [];
  }, 12000);

  it("A1 · sin verificar y fuera de alcance: la etiqueta anuncia nombre, fuera de alcance y sin verificar", async () => {
    mockContacts = [{ pkHex: "aabbccdd", name: "Ana", verified: false }];
    setConnectedPeers([]);
    await render(<NidoScreen onClose={() => {}} />);
    const row = await screen.findByLabelText(/Ana, nido\.offline.*nido\.unverifiedSuffix/);
    expect(row).toBeTruthy();
    expect(row.props.accessibilityLabel).not.toContain("nido.blockedSuffix");
  });

  it("A1 · bloqueado: la etiqueta anuncia también el bloqueo", async () => {
    mockContacts = [{ pkHex: "aabbccdd", name: "Ana", verified: true, blockedAt: 1760000000000 }];
    setConnectedPeers([]);
    await render(<NidoScreen onClose={() => {}} />);
    const row = await screen.findByLabelText(/Ana, nido\.offline.*nido\.verifiedSuffix.*nido\.blockedSuffix/);
    expect(row).toBeTruthy();
  });
});
