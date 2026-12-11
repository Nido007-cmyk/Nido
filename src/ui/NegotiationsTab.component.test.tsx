/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// TESTFIX-2026-10-08 (Fix 5): accepted sessions must be visible.
// Physical evidence: after accepting, the session "disappeared" from both
// tablets — only a raw state dump existed. Now ACCEPTED sessions render in
// an "active collaborations" section with peer name, description and date.
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";

jest.mock("./theme", () => ({
  useTheme: () => ({
    colors: {
      // 2026-10-12: el mock quedó viejo cuando el componente adoptó más
      // tokens del tema (bg.card, crimson, emerald, border, text.inverse);
      // la suite fallaba por el mock, no por el componente.
      bg: { surface: "#000", cardElevated: "#111", subtle: "#222", card: "#111", black: "#000", modalOverlay: "rgba(0,0,0,0.5)" },
      text: { primary: "#fff", secondary: "#ccc", muted: "#888", inverse: "#000" },
      border: { default: "#444" },
      crimson: { 400: "#C05A44", 500: "#B3442F" },
      emerald: { 500: "#2F9E44" },
    },
  }),
}));

jest.mock("./theme/calm", () => ({
  calmSpacing: { comfortable: 16, cozy: 12 },
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: any) =>
      opts && opts.date ? `${key}:${opts.date}` : key,
    i18n: { resolvedLanguage: "es", language: "es" },
  }),
}));

jest.mock("../services/haptics", () => ({
  impact: jest.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));

// Stub EmptyState: typography chain not needed for these tests.
jest.mock("./components/calm/EmptyState", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    EmptyState: ({ title }: any) => <Text>{title}</Text>,
  };
});
// The pending-proposal path is covered by other tests; here we only need
// its description rendered to prove the pending list is unchanged.
jest.mock("./components/calm/NegotiationCard", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    NegotiationCard: ({ proposal }: any) => (
      <React.Fragment>
        <Text>{proposal.taskDescription}</Text>
      </React.Fragment>
    ),
  };
});

// Use the real singleton but seed it with canned sessions.
jest.mock("../p2p/negotiationService", () => {
  const sessions: any[] = [];
  return {
    negotiationService: {
      __setSessions: (s: any[]) => {
        sessions.length = 0;
        sessions.push(...s);
      },
      listSessions: () => [...sessions],
      subscribe: () => () => {},
      pruneTerminal: () => {},
      isOutgoing: () => false,
      acceptSession: async () => {},
      declineSession: async () => {},
      counterSession: async () => {},
      proposeTo: async () => ({ sent: true }),
    },
  };
});

// L-33: openPropose importa listContacts de ../p2p/store; sin
// este mock el modal de propuesta no tiene contactos que
// enseñar. Los pkHex no casan con las sesiones sembradas, así
// que el mapa de nombres de las demás pruebas no cambia.
jest.mock("../p2p/store", () => ({
  listContacts: async () => [
    { pkHex: "1111aaaa", name: "Contacto Uno" },
    { pkHex: "2222bbbb", name: "Contacto Dos" },
  ],
}));

const { negotiationService } = require("../p2p/negotiationService");
const { NegotiationsTab } = require("./NegotiationsTab");

const acceptedSession = {
  negotiationId: "acc-1",
  proposalId: "acc-1",
  peerPkHex: "aabbccdd",
  proposal: { taskDescription: "Colaborar en notas" },
  state: "ACCEPTED",
  updatedAt: Date.now(),
};

const proposedSession = {
  negotiationId: "prop-1",
  proposalId: "prop-1",
  peerPkHex: "eeff0011",
  proposal: { taskDescription: "Propuesta pendiente", proposerPkHex: "eeff0011" },
  state: "PROPOSED",
  updatedAt: Date.now(),
};

describe("NegotiationsTab: active collaborations (Fix 5)", () => {
  it("ACCEPTED session appears in the active section with peer/description/date", async () => {
    negotiationService.__setSessions([acceptedSession]);
    await render(<NegotiationsTab />);
    // Section title
    expect(screen.getByText("negotiations.activeTitle")).toBeTruthy();
    // Description visible
    expect(screen.getByText("Colaborar en notas")).toBeTruthy();
    // Accepted timestamp (mock t appends :date)
    const dateEls = screen.getAllByText(/^negotiations.acceptedOn:/);
    expect(dateEls.length).toBeGreaterThan(0);
  });

  it("pending PROPOSED list is unchanged when an ACCEPTED exists", async () => {
    negotiationService.__setSessions([proposedSession, acceptedSession]);
    await render(<NegotiationsTab />);
    // Pending proposal still rendered via NegotiationCard (description)
    expect(screen.getByText("Propuesta pendiente")).toBeTruthy();
    // And the accepted one is in its section
    expect(screen.getByText("negotiations.activeTitle")).toBeTruthy();
  });

  it("no active section when nothing is accepted", async () => {
    negotiationService.__setSessions([proposedSession]);
    await render(<NegotiationsTab />);
    expect(screen.queryByText("negotiations.activeTitle")).toBeNull();
  });
});

describe("NegotiationsTab: el contacto elegido se anuncia (L-33)", () => {
  it("al tocar un contacto del modal, su fila se anuncia seleccionada y la otra no", async () => {
    negotiationService.__setSessions([]);
    await render(<NegotiationsTab />);
    const propose = screen
      .getAllByRole("button")
      .find((b: any) => b.props.accessibilityLabel === "negotiations.proposeButton");
    expect(propose).toBeTruthy();
    await fireEvent.press(propose!);
    await screen.findByText("Contacto Dos");
    const pressableOf = (node: any): any => {
      let cur = node;
      while (cur && cur.props?.accessibilityRole !== "button") cur = cur.parent;
      return cur;
    };
    // TouchableOpacity no expone onPress en el anfitrión (su
    // cadena es la de responder): userEvent la atraviesa.
    await userEvent.press(pressableOf(screen.getByText("Contacto Dos")));
    expect(
      pressableOf(screen.getByText("Contacto Dos"))?.props?.accessibilityState?.selected,
    ).toBe(true);
    expect(
      pressableOf(screen.getByText("Contacto Uno"))?.props?.accessibilityState?.selected,
    ).toBe(false);
  });
});
