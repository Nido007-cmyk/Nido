/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común: los colores del kit por tema, sin dependencias de React ni del
 * contexto del tema, para que las hojas de estilo y las pantallas que aún
 * reciben el tema viejo puedan tomar los tokens con significado.
 */
import type { ThemeId } from "../../models/settings";
import { nidoTokens } from "../theme/tokens.generated";

export type KitColors = Readonly<Record<keyof typeof nidoTokens.light, string>>;

/** Los colores del tema que se pinta: Night Garden usa la capa oscura. */
export function kitColors(themeId: ThemeId): KitColors {
  return themeId === "nightgarden" ? nidoTokens.dark : nidoTokens.light;
}
