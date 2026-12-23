/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los avisos y preguntas de la app, con el diálogo del kit. Se usa igual que
 * `Alert` de React Native, cuyo diálogo es el gris de Android con los botones
 * en mayúsculas y además se puede capturar (el Modal hereda la protección de
 * pantalla de la app; el Alert, no).
 *
 * El de React Native queda de respaldo mientras la app no ha pintado
 * <AlertHost /> (el arranque) y en las pruebas que montan una pantalla suelta.
 *
 * «Atrás» es lo mismo que cancelar. En un aviso de un solo botón, cerrarlo es
 * tocar ese botón. Sin botón de cancelar, solo cierra si es `cancelable`. Con
 * `cancelable: false` no cierra nunca: hay que tocar un botón.
 *
 * Con un teclado conectado, el foco empieza donde no pasa nada (Dialog.tsx). El
 * diálogo de respaldo es el de Android y pone el foco donde Android quiere.
 */
import React, { useEffect, useRef, useState } from "react";
import { Alert as NativeAlert, type AlertButton, type AlertOptions } from "react-native";
import { useTranslation } from "react-i18next";
import { Dialog, type DialogAction } from "./Dialog";

interface Request {
  title: string;
  message?: string;
  buttons: AlertButton[];
  options?: AlertOptions;
}

let host: ((r: Request) => void) | null = null;
let clearHost: (() => void) | null = null;

export const Alert = {
  alert(...args: Parameters<typeof NativeAlert.alert>): void {
    const [title, message, buttons = [], options] = args;
    if (host) host({ title, message, buttons, options });
    else NativeAlert.alert(...args);
  },
};

/**
 * Al bloquearse, ninguna pregunta se queda encima de la pantalla de bloqueo. Cuentan
 * como no contestadas; las que no se pueden cerrar sin contestar esperan a que se
 * desbloquee (resumeAlerts).
 */
export function dismissAlerts(): void {
  clearHost?.();
}

let afterUnlock: Request[] = [];

export function resumeAlerts(): void {
  const again = afterUnlock;
  afterUnlock = [];
  again.forEach((r) => host?.(r));
}

const isCancel = (b: AlertButton) => b.style === "cancel";

/** Lo que pasa al cerrar sin elegir. null: no se puede cerrar así. */
function closing({ buttons, options }: Request): (() => void) | null {
  if (options?.cancelable === false) return null;
  const cancel = buttons.find(isCancel) ?? (buttons.length <= 1 ? (buttons[0] ?? {}) : undefined);
  if (cancel) return () => (cancel.onPress ? cancel.onPress() : options?.onDismiss?.());
  return options?.cancelable ? () => options.onDismiss?.() : null;
}

export function AlertHost() {
  const { t } = useTranslation();
  const [queue, setQueue] = useState<Request[]>([]);
  // La cola de verdad: varias llamadas seguidas no esperan al pintado.
  const waiting = useRef<Request[]>([]);
  const update = (next: Request[]) => {
    waiting.current = next;
    setQueue(next);
  };
  useEffect(() => {
    host = (r) => update([...waiting.current, r]);
    clearHost = () => {
      const unanswered = waiting.current;
      update([]);
      afterUnlock.push(...unanswered.filter((r) => !closing(r)));
      unanswered.forEach((r) => closing(r)?.());
    };
    return () => {
      host = null;
      clearHost = null;
    };
  }, []);

  const now = queue[0];
  if (!now) return null;
  // Primero se cierra y luego se actúa: lo que haga puede abrir otro aviso.
  const finish = (then?: () => void) => () => {
    update(waiting.current.slice(1));
    then?.();
  };
  const buttons = now.buttons.length > 0 ? now.buttons : [{}];
  // En Android la acción principal va la última; aquí, arriba. Cancelar, abajo.
  const ordered = [...buttons.filter((b) => !isCancel(b)).reverse(), ...buttons.filter(isCancel)];
  const actions = ordered.map(
    (b, i): DialogAction => ({
      label: b.text ?? t("common.understood"),
      variant: b.style === "destructive" ? "danger" : i === 0 && !isCancel(b) ? "primary" : "secondary",
      onPress: finish(b.onPress),
    }),
  );
  const close = closing(now);
  return (
    <Dialog
      visible
      title={now.title}
      message={now.message}
      actions={actions as [DialogAction, ...DialogAction[]]}
      onDismiss={() => {
        if (close) finish(close)();
      }}
      testID="nido-alert"
    />
  );
}
