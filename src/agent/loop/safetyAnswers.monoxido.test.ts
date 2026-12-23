/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.134 · Las dos fotos de texto completo de la
 * respuesta de monóxido (cargo abierto del barrido
 * pre-versión del 2026-11-24): ningún test afirmaba el
 * texto COMPLETO de la respuesta fija de monóxido, así
 * que un segmento de ese texto — la orden de salir, la
 * de no volver a entrar, la fuente — podía degradarse
 * en silencio con la suite en verde. Estas dos fotos
 * fijan la respuesta entera, carácter a carácter, en
 * las dos lenguas de los controles canónicos de §B-421:
 * la española que no declaraba en la puerta y la
 * inglesa que sí. Si la letra cambia a propósito, la
 * foto se rehace en la misma pasada que la cambia.
 */
import { describe, expect, it } from "vitest";
import { matchSafetyAnswer } from "./safetyAnswers";

describe("monóxido · foto de texto completo de la respuesta fija", () => {
  it("es: la canónica sirve la respuesta entera, sin un carácter de menos", () => {
    const hit = matchSafetyAnswer("la alarma de monóxido está sonando", "es");
    expect(hit?.kind).toBe("co-symptoms");
    expect(hit?.text).toBe(
      "Puede ser monóxido de carbono. Salgan todos al aire libre ahora mismo, sin quedarse a ventilar, y llamen a emergencias desde fuera. No vuelvan a entrar hasta que los bomberos o los servicios de emergencia digan que es seguro.\n\n" +
        "Fuentes: CPSC y CDC de EE. UU.",
    );
  });

  it("en: the canonical serves the whole answer, not a character less", () => {
    const hit = matchSafetyAnswer("the carbon monoxide alarm is going off", "en");
    expect(hit?.kind).toBe("co-symptoms");
    expect(hit?.text).toBe(
      "This may be carbon monoxide. Everyone get outside right now, don't stay to air the place out, and call emergency services from outside. Don't go back in until the fire department or emergency services say it's safe.\n\n" +
        "Sources: US CPSC and CDC.",
    );
  });
});
