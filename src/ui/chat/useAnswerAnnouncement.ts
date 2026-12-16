/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { useEffect, useRef, type MutableRefObject } from "react";
import { AccessibilityInfo } from "react-native";
import type { Message } from "./chatScreenModel";

/**
 * Auditoría 2026-12-15 (MA2): con el lector de pantalla, nada avisaba de
 * que la respuesta había terminado (el chat no tiene región viva y la
 * respuesta llega por trozos). Al pasar de «generando» a «listo» con una
 * respuesta nueva de NIDO, se anuncia una vez.
 */
export function useAnswerAnnouncement(
  generating: boolean,
  messagesRef: MutableRefObject<Message[]>,
  announcement: string,
): void {
  const wasGeneratingRef = useRef(false);
  useEffect(() => {
    const was = wasGeneratingRef.current;
    wasGeneratingRef.current = generating;
    if (!was || generating) return;
    const list = messagesRef.current;
    const last = list[list.length - 1];
    if (last && last.role === "assistant" && last.text.trim()) {
      AccessibilityInfo.announceForAccessibility(announcement);
    }
    // El texto del anuncio cambia con el idioma; no debe disparar nada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generating]);
}
