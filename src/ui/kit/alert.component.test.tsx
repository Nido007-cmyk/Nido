/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Alert as NativeAlert } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import i18n from "../../i18n";
import { Alert, AlertHost, dismissAlerts, resumeAlerts } from "./alert";

jest.mock("../../services/haptics", () => ({ selection: jest.fn(), impact: jest.fn(), notification: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));

const buttons = () => screen.getAllByRole("button").map((b) => b.props.accessibilityLabel);
/** «Atrás» de Android llega al Modal, el padre de la tarjeta. */
async function pressBack() {
  let node = screen.getByTestId("nido-alert") as unknown as { props: Record<string, unknown>; parent: unknown } | null;
  while (node && !node.props.onRequestClose) node = node.parent as typeof node;
  await act(async () => (node!.props.onRequestClose as () => void)());
}

beforeEach(async () => {
  await i18n.changeLanguage("es");
});

describe("los avisos de la app, con el diálogo del kit", () => {
  it("la acción va arriba y cancelar abajo; primero se cierra y luego actúa", async () => {
    await render(<AlertHost />);
    const order: string[] = [];
    await act(async () =>
      Alert.alert("¿Borrar el chat?", "No se puede deshacer.", [
        { text: "Cancelar", style: "cancel", onPress: () => order.push("cancelar") },
        { text: "Borrar", style: "destructive", onPress: () => order.push(screen.queryByText("¿Borrar el chat?") ? "abierto" : "borrar") },
      ]),
    );
    expect(buttons()).toEqual(["Borrar", "Cancelar"]);
    // Con un teclado conectado, el foco no empieza en «Borrar».
    const card = screen.getByTestId("nido-alert");
    expect((card.children[0] as unknown as { props: Record<string, unknown> }).props).toMatchObject({ testID: "dialog-first-focus", focusable: true });
    await fireEvent.press(screen.getByText("Borrar"));
    expect(order).toHaveLength(1);
    expect(screen.queryByText("¿Borrar el chat?")).toBeNull();
  });

  it("«Atrás» es cancelar, y sin botones el aviso dice «Entendido»", async () => {
    await render(<AlertHost />);
    const cancel = jest.fn();
    const onDismiss = jest.fn();
    await act(async () => Alert.alert("a", "b", [{ text: "No", style: "cancel", onPress: cancel }, { text: "Sí" }], { onDismiss }));
    await pressBack();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled(); // una sola respuesta, no dos
    expect(screen.queryByText("a")).toBeNull();
    await act(async () => Alert.alert("Guardado"));
    expect(buttons()).toEqual(["Entendido"]);
    await pressBack();
    expect(screen.queryByText("Guardado")).toBeNull();
  });

  it("dos opciones sin cancelar: «Atrás» no elige por la persona", async () => {
    await render(<AlertHost />);
    await act(async () => Alert.alert("elige", undefined, [{ text: "A" }, { text: "B" }]));
    await pressBack();
    expect(screen.getByText("elige")).toBeTruthy();
    expect(buttons()).toEqual(["B", "A"]); // la última de Android es la principal
  });

  it("con `cancelable: false`, «Atrás» no cierra ni un aviso de un botón", async () => {
    await render(<AlertHost />);
    const ok = jest.fn();
    await act(async () => Alert.alert("Pon un bloqueo de pantalla", undefined, [{ text: "Entendido", onPress: ok }], { cancelable: false }));
    await pressBack();
    expect(screen.getByText("Pon un bloqueo de pantalla")).toBeTruthy();
    expect(ok).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Entendido"));
    expect(ok).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("nido-alert")).toBeNull();
  });

  it("lo que no se puede cerrar sin contestar se esconde al bloquear y vuelve al desbloquear", async () => {
    await render(<AlertHost />);
    const no = jest.fn();
    await act(async () => {
      Alert.alert("¿seguro?", undefined, [{ text: "Cancelar", style: "cancel", onPress: no }, { text: "Vale" }]);
      Alert.alert("importante", undefined, [{ text: "Entendido" }], { cancelable: false });
    });
    await act(async () => dismissAlerts());
    expect(no).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("nido-alert")).toBeNull();
    // Uno nuevo, de la propia pantalla de bloqueo, sí se ve.
    await act(async () => Alert.alert("PIN incorrecto"));
    expect(screen.getByText("PIN incorrecto")).toBeTruthy();
    await fireEvent.press(screen.getByText("Entendido"));
    await act(async () => resumeAlerts());
    expect(screen.getByText("importante")).toBeTruthy();
    expect(screen.queryByText("¿seguro?")).toBeNull();
    await fireEvent.press(screen.getByText("Entendido"));
    await act(async () => resumeAlerts());
    expect(screen.queryByTestId("nido-alert")).toBeNull();
  });

  it("ningún botón se pierde, aunque sean cuatro", async () => {
    await render(<AlertHost />);
    await act(async () => Alert.alert("elige", undefined, [{ text: "Cancelar", style: "cancel" }, { text: "A" }, { text: "B" }, { text: "C" }]));
    expect(buttons()).toEqual(["C", "B", "A", "Cancelar"]);
  });

  it("el segundo espera al primero; al bloquear se van todos, contestados que no", async () => {
    await render(<AlertHost />);
    const no = jest.fn();
    const ask = (title: string) => Alert.alert(title, undefined, [{ text: "Cancelar", style: "cancel", onPress: () => no(title) }, { text: "Vale" }]);
    await act(async () => {
      ask("uno");
      ask("dos");
    });
    expect(screen.getByText("uno")).toBeTruthy();
    expect(screen.queryByText("dos")).toBeNull();
    await act(async () => dismissAlerts());
    expect(screen.queryByTestId("nido-alert")).toBeNull();
    expect(no.mock.calls.flat()).toEqual(["uno", "dos"]);
  });

  it("antes de pintar la app, el de Android de respaldo", () => {
    const native = jest.spyOn(NativeAlert, "alert").mockImplementation(() => {});
    Alert.alert("t", "m", [{ text: "x" }], { cancelable: true });
    expect(native).toHaveBeenCalledWith("t", "m", [{ text: "x" }], { cancelable: true });
    native.mockRestore();
  });
});
