/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Puerta de términos del relevo (cierre Play, tanda 2; auditoría de
 * Claude). El mensajero la consulta en startLink, connectPeer, pairWith
 * y sendChat. La respuesta real sale de los ajustes; una lectura que
 * falla cuenta como NO aceptada.
 *
 * Verificación de la casa (B-2): la versión anterior honraba una marca
 * global en el código publicado. Ahora la única forma de cambiar la
 * respuesta es setP2pTermsGateForTests, que solo actúa con
 * NODE_ENV === "test" (vitest lo pone; el bundle de la app lo fija a
 * "production" en compilación, así que fuera de pruebas es inalcanzable).
 */

type Gate = () => Promise<boolean>;

const realGate: Gate = async () => {
  try {
    const { getP2pTermsAccepted } = await import("../models/settings");
    return await getP2pTermsAccepted();
  } catch {
    return false;
  }
};

let testGate: Gate | null = null;

export async function p2pTermsAccepted(): Promise<boolean> {
  if (testGate && process.env.NODE_ENV === "test") return testGate();
  return realGate();
}

/** Solo pruebas: fija la respuesta de la puerta; null vuelve a la real. */
export function setP2pTermsGateForTests(gate: Gate | null): void {
  if (process.env.NODE_ENV !== "test") return;
  testGate = gate;
}
