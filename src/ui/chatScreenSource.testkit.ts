/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Fuente completa de la pantalla del chat para las pruebas que leen el
 * código. ChatScreen.tsx se partió en piezas (ui/chat/* y sus estilos);
 * esta función las une, con ChatScreen.tsx primero, para que una
 * aserción sobre la pantalla siga valiendo esté donde esté su línea.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const CHAT_SCREEN_PARTS = [
  "ChatScreen.tsx",
  "chat/chatScreenModel.ts",
  "chat/chatSend.ts",
  "chat/ChatMessageRow.tsx",
  "chat/ChatHome.tsx",
  "chat/ChatComposer.tsx",
  "chat/ComposerMenu.tsx",
  "ChatScreen.styles.ts",
] as const;

export function readChatScreenSource(): string {
  return CHAT_SCREEN_PARTS.map((p) => readFileSync(join(__dirname, p), "utf8")).join("\n");
}
