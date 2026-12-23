/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Fuente completa de la pantalla NIDO para las pruebas que leen el
 * código. NidoScreen.tsx se partió en piezas (ui/nido/* y sus estilos);
 * esta función las une, con NidoScreen.tsx primero, para que una
 * aserción sobre la pantalla siga valiendo esté donde esté su línea.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const NIDO_SCREEN_PARTS = [
  "NidoScreen.tsx",
  "nido/nidoScreenModel.ts",
  "nido/QrGrid.tsx",
  "nido/IdentityKeyLossView.tsx",
  "nido/ConversationView.tsx",
  "nido/ChatsTab.tsx",
  "nido/ContactsTab.tsx",
  "nido/LinkTab.tsx",
  "NidoScreen.styles.ts",
] as const;

export function readNidoScreenSource(): string {
  return NIDO_SCREEN_PARTS.map((p) => readFileSync(join(__dirname, p), "utf8")).join("\n");
}
