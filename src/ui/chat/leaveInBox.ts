/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import type { InputSource, Segment } from "../../agent/input/provenance";

/**
 * Al enviar algo que no salió de la caja (un chip, la pestaña Emergencia), lo que
 * había escrito vuelve a ella. Si trae de dónde vino, lo conserva: lo pegado sigue
 * siendo pegado, y NIDO no lo toma por una orden.
 */
export function leaveInBox(
  override: { draft: string; segments?: Segment[] } | undefined,
  write: (text: string, source: InputSource) => void,
  segments: { current: Segment[] },
): void {
  write(override?.draft ?? "", "typed");
  if (override?.segments) segments.current = override.segments;
}
