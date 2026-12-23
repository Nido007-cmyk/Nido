/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El tema en curso, para el diálogo nativo con el que NIDO pide permiso antes
 * de actuar (nido-secure-dialog): el mismo aspecto que kit/Dialog.
 */
import { useEffect } from "react";
import { setDialogStyle, type SecureDialogStyle } from "nido-secure-dialog";
import { fontFace, useKit, type Kit } from "./theme";

export function dialogStyle(kit: Kit): SecureDialogStyle {
  const title = kit.text("title");
  const body = kit.text("body");
  const face = (weight: number) => {
    const f = fontFace("sans", weight);
    // La negrita es otro fichero, con «_bold» detrás (withNidoFonts.js).
    return f.fontWeight === "bold" ? `${f.fontFamily}_bold` : f.fontFamily!;
  };
  return {
    surface: kit.dark ? kit.c.bgRaised : kit.c.bgSurface,
    border: kit.c.borderDefault,
    text: kit.c.textPrimary,
    textSoft: kit.c.textSecondary,
    primary: kit.c.buttonPrimaryBg,
    onPrimary: kit.c.buttonPrimaryText,
    danger: kit.c.buttonDangerBg,
    onDanger: kit.c.buttonDangerText,
    quiet: kit.c.accentText,
    quietBorder: kit.c.borderStrong,
    dim: kit.dark ? 0.62 : 0.45,
    titleSize: title.fontSize!,
    titleLine: title.lineHeight!,
    bodySize: body.fontSize!,
    bodyLine: body.lineHeight!,
    labelSize: kit.text("label").fontSize!,
    font: face(400),
    fontStrong: face(600),
  };
}

/** Se llama una vez, en la raíz de la app: manda el tema al abrir y en cada cambio. */
export function useDialogStyle(): void {
  const kit = useKit();
  useEffect(() => setDialogStyle(dialogStyle(kit)), [kit]);
}
