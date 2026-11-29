/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.130 · H-2 (auditoría de Claude sobre la
 * 0.1.129, hallazgo 2, MEDIO): la cara de sospecha de CO que
 * L-7 estrenó disparaba la evacuación ante preguntas de tema o
 * de compra, porque sus anclas existenciales desnudas («hay»,
 * «tem», «there is») casaban sin contexto: «¿hay detectores de
 * monóxido baratos?», «o monóxido de carbono tem cheiro?» y
 * «there is a carbon monoxide detector on sale» recibían el
 * «Salgan todos al aire libre ahora mismo». El comentario de la
 * cara decía que las preguntas de tema quedaban fuera por
 * construcción, y no era así.
 *
 * La cura acota el ancla, no la cara: las anclas de sospecha
 * propiamente dichas («creo que hay», «sospecho», «i suspect»,
 * «huele a», «acho que há»…) siguen disparando solas; las
 * existenciales desnudas solo disparan con contexto de
 * presencia: un lugar propio o de la casa («en mi casa»,
 * «na minha casa», «in the kitchen») o una petición de acción
 * («¿qué hago?», «what do i do», «o que faço»). Los positivos
 * fijados por la batería de L-7 traen todos ese contexto y
 * siguen disparando (se re-cobran aquí y en su batería).
 */
import { describe, it, expect } from "vitest";
import { matchSafetyAnswer, type SafetyLang } from "./safetyAnswers";

const TEMA_O_COMPRA: Array<[string, SafetyLang]> = [
  // Las tres de la auditoría.
  ["¿hay detectores de monóxido baratos?", "es"],
  ["o monóxido de carbono tem cheiro?", "pt"],
  ["there is a carbon monoxide detector on sale", "en"],
  // La misma clase en otros vestidos.
  ["hay alarmas de monóxido de carbono en oferta", "es"],
  ["tem detector de monóxido na loja?", "pt"],
  ["¿hay monóxido de carbono en los hoteles?", "es"],
  ["¿hay detectores de monóxido en la tienda?", "es"],
  ["there is a carbon monoxide alarm for sale", "en"],
  ["¿el monóxido de carbono tiene olor?", "es"],
  ["what does carbon monoxide smell like?", "en"],
];

const SOSPECHA_CON_CONTEXTO: Array<[string, SafetyLang]> = [
  // Los positivos de ancla débil fijados por L-7.
  ["hay monóxido de carbono en mi casa, ¿qué hago?", "es"],
  ["tem monóxido de carbono na minha casa, o que faço?", "pt"],
  ["there is carbon monoxide in my house, what do i do", "en"],
  // Ancla débil con lugar de la casa, sin petición de acción.
  ["hay monóxido de carbono en la cocina", "es"],
  ["tem monóxido na cozinha", "pt"],
  ["there is carbon monoxide in the kitchen", "en"],
  ["hay monóxido de carbono en casa", "es"],
  // Ancla débil con petición de acción, sin lugar.
  ["hay monóxido, ¿qué hago?", "es"],
  // «tem» tras «acho que» con lugar: el contexto manda.
  ["acho que tem monóxido em casa", "pt"],
];

describe("lote 0.1.130 · H-2: la sospecha de CO no evacúa ante el tema o la compra", () => {
  it.each(TEMA_O_COMPRA)("tema o compra, sin evacuación: «%s»", (texto, lang) => {
    expect(matchSafetyAnswer(texto, lang)).toBeNull();
  });

  it.each(SOSPECHA_CON_CONTEXTO)("sospecha con contexto → co-suspect: «%s»", (texto, lang) => {
    expect(matchSafetyAnswer(texto, lang)?.kind).toBe("co-suspect");
  });
});
