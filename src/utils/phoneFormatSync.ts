/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La hora, los números y las distancias se escriben como en el teléfono. Se
 * lee al arrancar y cada vez que se vuelve a NIDO: el reloj de 24 horas y la
 * región se cambian en los Ajustes de Android, fuera de aquí.
 */
import { AppState } from "react-native";
import { phoneFormat } from "../../modules/nido-phone";
import { setPhoneFormat } from "./phoneFormat";

export function syncPhoneFormat(): void {
  const f = phoneFormat();
  if (f) setPhoneFormat(f);
}

/** Lo deja al día mientras la app vive. */
export function followPhoneFormat(): void {
  syncPhoneFormat();
  AppState.addEventListener("change", (s) => {
    if (s === "active") syncPhoneFormat();
  });
}
