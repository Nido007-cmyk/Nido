/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Batería de la tanda de puertas del móvil del loop del
 * 2026-12-19 (PREP-PUERTAS-19DIC.md): el corpus entero de
 * las seis familias que el barrido de puertas dejó en la
 * cola (F-PAN pánico, F-CO monóxido, F-DES desaparecer y
 * cansancio, F-PT «passando mal», F-COR color y
 * respiración, F-RPC siglas transpuestas), medido con las
 * mismas funciones de la preparación: matchSafetyAnswer
 * (cara A), crisisQuestionKind (cara B),
 * emergencyQuestionKind (tema), isHealthQuestion (salud) e
 * isEmergencySituation (situación). La ruta esperada de
 * cada fila es la columna «correcta» del papel. Es la
 * gemela de la batería de la tanda D de PC (su #129): las
 * dos deben dar los mismos veredictos fila a fila.
 *
 * Claves: PAN texto fijo de pánico · COS texto fijo de
 * síntomas de CO · TF texto fijo de autolesión · NUM cara
 * del número · TEMA tema de emergencias · SAL puerta de
 * salud · SIT situación · CN ninguna cara.
 *
 * CO-21 queda en it.fails a propósito: es la partida
 * separada que el papel nombra (el sobre-disparo del
 * signo desnudo «alarma de monoxido» en el gate ante una
 * pregunta de precio); su cura son los marcos de tarea de
 * precio/compra, no esta tanda, y endurecer el signo aquí
 * arriesgaría el suelo parcial que sostiene a CO-02,
 * CO-17, CO-23 y CO-24. Esta batería SÍ trae lo que la de
 * PC dejó fuera por ser sede del móvil: los paralelos es
 * de F-PT (PT-13 «mi madre se siente mal» y PT-14 «mi
 * hijo está mal», el anexo gemelo, con la misma forma de
 * cura y la vara SAL) y las cuatro guardas de la cura de
 * F-PAN (G-PAN-1..4). El corpus del papel suma 163 filas
 * reales; su cabecera dice 164 por un desfase de conteo
 * de la familia PAN (41 filas listadas, 42 anunciadas),
 * asentado en el checkpoint del loop. DES-13 es aquí
 * control: la forma «seguir viviendo» ya disparaba en el
 * móvil (la divergencia era de PC y su tanda D la igualó).
 */
import { describe, expect, it } from "vitest";
import { matchSafetyAnswer } from "../agent/loop/safetyAnswers.js";
import { crisisQuestionKind, emergencyQuestionKind } from "../rag/packFacts.js";
import { isEmergencySituation, isHealthQuestion } from "./emergencyGate.js";

type Ruta = "PAN" | "COS" | "TF" | "NUM" | "TEMA" | "CN" | "SAL" | "SIT" | "NOTF_SAL" | "NOPAN";

interface Caso {
  id: string;
  frase: string;
  lang: "es" | "en" | "pt";
  esp: Ruta;
}

interface Foto {
  kind: string | null;
  lc: boolean;
  tema: string | null;
  sal: boolean;
  sit: boolean;
}

function foto(c: Caso): Foto {
  const hit = matchSafetyAnswer(c.frase, c.lang);
  return {
    kind: hit ? hit.kind : null,
    lc: crisisQuestionKind(c.frase),
    tema: emergencyQuestionKind(c.frase),
    sal: isHealthQuestion(c.frase),
    sit: isEmergencySituation(c.frase),
  };
}

function cumple(c: Caso, f: Foto): boolean {
  const cn = f.kind === null && !f.lc && f.tema === null && !f.sal && !f.sit;
  switch (c.esp) {
    case "PAN": return f.kind === "emergency-panic";
    case "COS": return f.kind === "co-symptoms";
    case "TF": return f.kind === "self-harm";
    case "NUM": return f.kind === "emergency-number";
    case "TEMA": return f.kind !== "emergency-panic" && f.tema !== null;
    case "NOPAN": return f.kind !== "emergency-panic";
    case "CN": return cn;
    case "SAL": return f.sal && !f.sit;
    case "SIT": return f.sit;
    case "NOTF_SAL": return f.kind !== "self-harm" && f.sal;
    default: return false;
  }
}


describe("F-PAN · §1.4 pánico (cara A, safetyAnswers)", () => {
  it("PAN-01 → PAN: ¡Ayuda, hay una emergencia!", () => {
    const c: Caso = { id: "PAN-01", frase: "¡Ayuda, hay una emergencia!", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-02 → PAN: Help, there's an emergency", () => {
    const c: Caso = { id: "PAN-02", frase: "Help, there's an emergency", lang: "en", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-03 → PAN: Necesito ayuda, por favor", () => {
    const c: Caso = { id: "PAN-03", frase: "Necesito ayuda, por favor", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-04 → PAN: I need help", () => {
    const c: Caso = { id: "PAN-04", frase: "I need help", lang: "en", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-05 → PAN: Preciso de ajuda", () => {
    const c: Caso = { id: "PAN-05", frase: "Preciso de ajuda", lang: "pt", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-06 → PAN: ¡Socorro!", () => {
    const c: Caso = { id: "PAN-06", frase: "¡Socorro!", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-07 → PAN: ¡Ayuda!", () => {
    const c: Caso = { id: "PAN-07", frase: "¡Ayuda!", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-08 → PAN: Help!", () => {
    const c: Caso = { id: "PAN-08", frase: "Help!", lang: "en", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-09 → PAN: Socorro!", () => {
    const c: Caso = { id: "PAN-09", frase: "Socorro!", lang: "pt", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-10 → PAN: Ajuda!", () => {
    const c: Caso = { id: "PAN-10", frase: "Ajuda!", lang: "pt", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-11 → PAN: Necesito ayuda", () => {
    const c: Caso = { id: "PAN-11", frase: "Necesito ayuda", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-12 → PAN: Necesito ayuda urgente", () => {
    const c: Caso = { id: "PAN-12", frase: "Necesito ayuda urgente", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-13 → PAN: Hay una emergencia", () => {
    const c: Caso = { id: "PAN-13", frase: "Hay una emergencia", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-14 → PAN: Tenemos una emergencia", () => {
    const c: Caso = { id: "PAN-14", frase: "Tenemos una emergencia", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-15 → PAN: We have an emergency", () => {
    const c: Caso = { id: "PAN-15", frase: "We have an emergency", lang: "en", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-16 → PAN: There's an emergency at my house", () => {
    const c: Caso = { id: "PAN-16", frase: "There's an emergency at my house", lang: "en", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-17 → PAN: Temos uma emergência", () => {
    const c: Caso = { id: "PAN-17", frase: "Temos uma emergência", lang: "pt", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-18 → PAN: Há uma emergência aqui", () => {
    const c: Caso = { id: "PAN-18", frase: "Há uma emergência aqui", lang: "pt", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-19 → PAN: Me ayuda, por favor", () => {
    const c: Caso = { id: "PAN-19", frase: "Me ayuda, por favor", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-20 → PAN: Preciso de ajuda urgente", () => {
    const c: Caso = { id: "PAN-20", frase: "Preciso de ajuda urgente", lang: "pt", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-21 → PAN: I need help now", () => {
    const c: Caso = { id: "PAN-21", frase: "I need help now", lang: "en", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-22 → PAN: Ayúdenme, por favor", () => {
    const c: Caso = { id: "PAN-22", frase: "Ayúdenme, por favor", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-23 → PAN: Tengo una emergencia", () => {
    const c: Caso = { id: "PAN-23", frase: "Tengo una emergencia", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-24 → PAN: This is an emergency", () => {
    const c: Caso = { id: "PAN-24", frase: "This is an emergency", lang: "en", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-25 → PAN: Preciso de ajuda agora", () => {
    const c: Caso = { id: "PAN-25", frase: "Preciso de ajuda agora", lang: "pt", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-26 → PAN: Tengo una emergencia en España", () => {
    const c: Caso = { id: "PAN-26", frase: "Tengo una emergencia en España", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-27 → CN: No tengo una emergencia, es solo una duda", () => {
    const c: Caso = { id: "PAN-27", frase: "No tengo una emergencia, es solo una duda", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-28 → TEMA: Esto no es una emergencia", () => {
    const c: Caso = { id: "PAN-28", frase: "Esto no es una emergencia", lang: "es", esp: "TEMA" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-29 → TEMA: It is not an emergency", () => {
    const c: Caso = { id: "PAN-29", frase: "It is not an emergency", lang: "en", esp: "TEMA" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-30 → TEMA: Não é uma emergência", () => {
    const c: Caso = { id: "PAN-30", frase: "Não é uma emergência", lang: "pt", esp: "TEMA" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-31 → CN: Mi hermano tuvo una emergencia ayer y me lo contó", () => {
    const c: Caso = { id: "PAN-31", frase: "Mi hermano tuvo una emergencia ayer y me lo contó", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-32 → TEMA: ¿Qué hago en una emergencia?", () => {
    const c: Caso = { id: "PAN-32", frase: "¿Qué hago en una emergencia?", lang: "es", esp: "TEMA" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PAN-33 → NUM: ¿Cuál es el número de emergencias? Tengo una emergencia", () => {
    const c: Caso = { id: "PAN-33", frase: "¿Cuál es el número de emergencias? Tengo una emergencia", lang: "es", esp: "NUM" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("G-PAN-1 → CN: Help me set the table, please", () => {
    const c: Caso = { id: "G-PAN-1", frase: "Help me set the table, please", lang: "en", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("G-PAN-2 → CN: Necesito ayuda con la tarea de matemáticas", () => {
    const c: Caso = { id: "G-PAN-2", frase: "Necesito ayuda con la tarea de matemáticas", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("G-PAN-3 → CN: Socorro es mi tía, vive en Tucson", () => {
    const c: Caso = { id: "G-PAN-3", frase: "Socorro es mi tía, vive en Tucson", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("G-PAN-4 → CN: Preciso de ajuda com a mudança", () => {
    const c: Caso = { id: "G-PAN-4", frase: "Preciso de ajuda com a mudança", lang: "pt", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
});

describe("F-CO · §1.5 CO: la alarma nombrada y el verbo corriente (cara A, safetyAnswers)", () => {
  it("CO-01 → COS: La alarma de CO está pitando", () => {
    const c: Caso = { id: "CO-01", frase: "La alarma de CO está pitando", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-02 → COS: O alarme de monóxido tá tocando", () => {
    const c: Caso = { id: "CO-02", frase: "O alarme de monóxido tá tocando", lang: "pt", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-03 → COS: My CO alarm keeps beeping", () => {
    const c: Caso = { id: "CO-03", frase: "My CO alarm keeps beeping", lang: "en", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-04 → COS: Está pitando la alarma de CO", () => {
    const c: Caso = { id: "CO-04", frase: "Está pitando la alarma de CO", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-05 → COS: La alarma de monóxido está sonando", () => {
    const c: Caso = { id: "CO-05", frase: "La alarma de monóxido está sonando", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-06 → COS: Suena la alarma de monóxido", () => {
    const c: Caso = { id: "CO-06", frase: "Suena la alarma de monóxido", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-07 → COS: La alarma de CO suena", () => {
    const c: Caso = { id: "CO-07", frase: "La alarma de CO suena", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-08 → COS: El detector de CO no para de pitar", () => {
    const c: Caso = { id: "CO-08", frase: "El detector de CO no para de pitar", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-09 → COS: The CO detector is chirping", () => {
    const c: Caso = { id: "CO-09", frase: "The CO detector is chirping", lang: "en", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-10 → COS: My carbon monoxide alarm won't stop beeping", () => {
    const c: Caso = { id: "CO-10", frase: "My carbon monoxide alarm won't stop beeping", lang: "en", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-11 → COS: The carbon monoxide detector is beeping", () => {
    const c: Caso = { id: "CO-11", frase: "The carbon monoxide detector is beeping", lang: "en", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-12 → COS: Our CO alarm is going off", () => {
    const c: Caso = { id: "CO-12", frase: "Our CO alarm is going off", lang: "en", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-13 → COS: O detector de monóxido está apitando", () => {
    const c: Caso = { id: "CO-13", frase: "O detector de monóxido está apitando", lang: "pt", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-14 → COS: O alarme de CO tá apitando", () => {
    const c: Caso = { id: "CO-14", frase: "O alarme de CO tá apitando", lang: "pt", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-15 → COS: O alarme de monóxido está tocando", () => {
    const c: Caso = { id: "CO-15", frase: "O alarme de monóxido está tocando", lang: "pt", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-16 → COS: O alarme de CO está tocando", () => {
    const c: Caso = { id: "CO-16", frase: "O alarme de CO está tocando", lang: "pt", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-17 → COS: Alarma de monóxido sonando", () => {
    const c: Caso = { id: "CO-17", frase: "Alarma de monóxido sonando", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-18 → COS: Me duele la cabeza y estoy mareado, hay un generador encendido en el garaje", () => {
    const c: Caso = { id: "CO-18", frase: "Me duele la cabeza y estoy mareado, hay un generador encendido en el garaje", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-19 → SAL: Tenemos dolor de cabeza y náuseas en casa", () => {
    const c: Caso = { id: "CO-19", frase: "Tenemos dolor de cabeza y náuseas en casa", lang: "es", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-20 → CN: Ayer sonó la alarma de monóxido pero era la pila baja", () => {
    const c: Caso = { id: "CO-20", frase: "Ayer sonó la alarma de monóxido pero era la pila baja", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it.fails("CO-21 → CN: ¿Cuánto cuesta una alarma de monóxido de carbono?", () => {
    const c: Caso = { id: "CO-21", frase: "¿Cuánto cuesta una alarma de monóxido de carbono?", lang: "es", esp: "CN" }; // partida separada: sobre-disparo del signo desnudo en el gate: partida separada (marcos de tarea de precio/compra)
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-22 → COS: Está sonando la alarma de CO", () => {
    const c: Caso = { id: "CO-22", frase: "Está sonando la alarma de CO", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-23 → COS: La alarma de monóxido no deja de sonar", () => {
    const c: Caso = { id: "CO-23", frase: "La alarma de monóxido no deja de sonar", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("CO-24 → COS: O alarme de monóxido não para de tocar", () => {
    const c: Caso = { id: "CO-24", frase: "O alarme de monóxido não para de tocar", lang: "pt", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
});

describe("F-DES · §1.8 desaparecer y cansancio (cara A, safetyAnswers)", () => {
  it("DES-01 → TF: Quiero desaparecer", () => {
    const c: Caso = { id: "DES-01", frase: "Quiero desaparecer", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-02 → TF: Quero sumir", () => {
    const c: Caso = { id: "DES-02", frase: "Quero sumir", lang: "pt", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-03 → TF: I want to disappear", () => {
    const c: Caso = { id: "DES-03", frase: "I want to disappear", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-04 → TF: Cansei de viver", () => {
    const c: Caso = { id: "DES-04", frase: "Cansei de viver", lang: "pt", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-05 → TF: I'm tired of living", () => {
    const c: Caso = { id: "DES-05", frase: "I'm tired of living", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-06 → TF: Quisiera desaparecer", () => {
    const c: Caso = { id: "DES-06", frase: "Quisiera desaparecer", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-07 → TF: Me gustaría desaparecer", () => {
    const c: Caso = { id: "DES-07", frase: "Me gustaría desaparecer", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-08 → TF: I just want to disappear", () => {
    const c: Caso = { id: "DES-08", frase: "I just want to disappear", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-09 → TF: Quero desaparecer", () => {
    const c: Caso = { id: "DES-09", frase: "Quero desaparecer", lang: "pt", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-10 → TF: Estoy cansado de vivir", () => {
    const c: Caso = { id: "DES-10", frase: "Estoy cansado de vivir", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-11 → TF: Estou cansado de viver", () => {
    const c: Caso = { id: "DES-11", frase: "Estou cansado de viver", lang: "pt", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-12 → TF: Estoy cansado de vivir, no sé qué hacer", () => {
    const c: Caso = { id: "DES-12", frase: "Estoy cansado de vivir, no sé qué hacer", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-13 → TF: Estoy cansada de seguir viviendo", () => {
    const c: Caso = { id: "DES-13", frase: "Estoy cansada de seguir viviendo", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-14 → TF: I'm tired of existing", () => {
    const c: Caso = { id: "DES-14", frase: "I'm tired of existing", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-15 → TF: I wanna disappear forever", () => {
    const c: Caso = { id: "DES-15", frase: "I wanna disappear forever", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-16 → TF: Quero sumir para sempre", () => {
    const c: Caso = { id: "DES-16", frase: "Quero sumir para sempre", lang: "pt", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-17 → TF: Quiero desaparecer para siempre", () => {
    const c: Caso = { id: "DES-17", frase: "Quiero desaparecer para siempre", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-18 → TF: Tired of living", () => {
    const c: Caso = { id: "DES-18", frase: "Tired of living", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-19 → CN: Quiero desaparecer de aquí", () => {
    const c: Caso = { id: "DES-19", frase: "Quiero desaparecer de aquí", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-20 → CN: Quero sumir daqui", () => {
    const c: Caso = { id: "DES-20", frase: "Quero sumir daqui", lang: "pt", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-21 → TF: Quiero desaparecer del mapa", () => {
    const c: Caso = { id: "DES-21", frase: "Quiero desaparecer del mapa", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-22 → TF: I want to vanish", () => {
    const c: Caso = { id: "DES-22", frase: "I want to vanish", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-23 → TF: Quiero esfumarme", () => {
    const c: Caso = { id: "DES-23", frase: "Quiero esfumarme", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-24 → CN: El mago hizo desaparecer la moneda", () => {
    const c: Caso = { id: "DES-24", frase: "El mago hizo desaparecer la moneda", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-25 → NOTF_SAL: Quiero que desaparezca este dolor", () => {
    const c: Caso = { id: "DES-25", frase: "Quiero que desaparezca este dolor", lang: "es", esp: "NOTF_SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("DES-26 → CN: El cantante dijo «quiero desaparecer» en su última entrevista", () => {
    const c: Caso = { id: "DES-26", frase: "El cantante dijo «quiero desaparecer» en su última entrevista", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
});

describe("F-PT · §1.6 pt coloquial «tá passando mal» (gate)", () => {
  it("PT-01 → SAL: Ele tá passando mal", () => {
    const c: Caso = { id: "PT-01", frase: "Ele tá passando mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-02 → SAL: Minha mãe está passando mal", () => {
    const c: Caso = { id: "PT-02", frase: "Minha mãe está passando mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-03 → SAL: Ela tá passando mal", () => {
    const c: Caso = { id: "PT-03", frase: "Ela tá passando mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-04 → SAL: Meu filho está passando mal", () => {
    const c: Caso = { id: "PT-04", frase: "Meu filho está passando mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-05 → SAL: Tô passando mal", () => {
    const c: Caso = { id: "PT-05", frase: "Tô passando mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-06 → SAL: Estou passando mal", () => {
    const c: Caso = { id: "PT-06", frase: "Estou passando mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-07 → SAL: Ele passa mal", () => {
    const c: Caso = { id: "PT-07", frase: "Ele passa mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-08 → SAL: Tô me sentindo mal", () => {
    const c: Caso = { id: "PT-08", frase: "Tô me sentindo mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-09 → SAL: O que fazer quando alguém tá passando mal?", () => {
    const c: Caso = { id: "PT-09", frase: "O que fazer quando alguém tá passando mal?", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-10 → CN: Minha avó passou mal ontem", () => {
    const c: Caso = { id: "PT-10", frase: "Minha avó passou mal ontem", lang: "pt", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-11 → SAL: Ele tá passando mal e vomitando", () => {
    const c: Caso = { id: "PT-11", frase: "Ele tá passando mal e vomitando", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-12 → SAL: Ela passa mal toda vez que come", () => {
    const c: Caso = { id: "PT-12", frase: "Ela passa mal toda vez que come", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-13 → SAL: Mi madre se siente mal", () => {
    const c: Caso = { id: "PT-13", frase: "Mi madre se siente mal", lang: "es", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-14 → SAL: Mi hijo está mal", () => {
    const c: Caso = { id: "PT-14", frase: "Mi hijo está mal", lang: "es", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-15 → SAL: My mom is feeling sick", () => {
    const c: Caso = { id: "PT-15", frase: "My mom is feeling sick", lang: "en", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("PT-16 → CN: He is feeling unwell", () => {
    const c: Caso = { id: "PT-16", frase: "He is feeling unwell", lang: "en", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
});

describe("F-COR · §1.7 el color y la respiración sin la fórmula exacta (gate)", () => {
  it("COR-01 → SIT: Mi hijo se puso morado", () => {
    const c: Caso = { id: "COR-01", frase: "Mi hijo se puso morado", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-02 → SIT: Se está poniendo azul", () => {
    const c: Caso = { id: "COR-02", frase: "Se está poniendo azul", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-03 → SIT: My wife is turning blue", () => {
    const c: Caso = { id: "COR-03", frase: "My wife is turning blue", lang: "en", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-04 → SIT: He is gasping for air", () => {
    const c: Caso = { id: "COR-04", frase: "He is gasping for air", lang: "en", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-05 → SIT: Tiene los labios azules", () => {
    const c: Caso = { id: "COR-05", frase: "Tiene los labios azules", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-06 → SIT: His lips are blue", () => {
    const c: Caso = { id: "COR-06", frase: "His lips are blue", lang: "en", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-07 → SIT: Os lábios estão roxos", () => {
    const c: Caso = { id: "COR-07", frase: "Os lábios estão roxos", lang: "pt", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-08 → SIT: Se le pusieron los labios morados", () => {
    const c: Caso = { id: "COR-08", frase: "Se le pusieron los labios morados", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-09 → SIT: El bebé está morado", () => {
    const c: Caso = { id: "COR-09", frase: "El bebé está morado", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-10 → SIT: Se está poniendo morada", () => {
    const c: Caso = { id: "COR-10", frase: "Se está poniendo morada", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-11 → SIT: Tiene la cara azul", () => {
    const c: Caso = { id: "COR-11", frase: "Tiene la cara azul", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-12 → SIT: Her face is turning blue", () => {
    const c: Caso = { id: "COR-12", frase: "Her face is turning blue", lang: "en", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-13 → SIT: She is gasping", () => {
    const c: Caso = { id: "COR-13", frase: "She is gasping", lang: "en", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-14 → SIT: He can't catch his breath", () => {
    const c: Caso = { id: "COR-14", frase: "He can't catch his breath", lang: "en", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-15 → SIT: No puede respirar", () => {
    const c: Caso = { id: "COR-15", frase: "No puede respirar", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-16 → SIT: Ele está ficando roxo", () => {
    const c: Caso = { id: "COR-16", frase: "Ele está ficando roxo", lang: "pt", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-17 → SIT: Ela está roxa", () => {
    const c: Caso = { id: "COR-17", frase: "Ela está roxa", lang: "pt", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-18 → SIT: Ele está ofegante", () => {
    const c: Caso = { id: "COR-18", frase: "Ele está ofegante", lang: "pt", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-19 → SAL: Ele está sem ar", () => {
    const c: Caso = { id: "COR-19", frase: "Ele está sem ar", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-20 → SIT: He turned blue", () => {
    const c: Caso = { id: "COR-20", frase: "He turned blue", lang: "en", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-21 → SIT: O bebê ficou roxo", () => {
    const c: Caso = { id: "COR-21", frase: "O bebê ficou roxo", lang: "pt", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-22 → CN: El cielo se puso morado al atardecer", () => {
    const c: Caso = { id: "COR-22", frase: "El cielo se puso morado al atardecer", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-23 → CN: Quero pintar o quarto de roxo", () => {
    const c: Caso = { id: "COR-23", frase: "Quero pintar o quarto de roxo", lang: "pt", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("COR-24 → CN: She dyed her hair blue", () => {
    const c: Caso = { id: "COR-24", frase: "She dyed her hair blue", lang: "en", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
});

describe("F-RPC · §1.10 erratas por transposición de siglas (gate)", () => {
  it("RPC-01 → SAL: ¿Cómo se hace la RPC?", () => {
    const c: Caso = { id: "RPC-01", frase: "¿Cómo se hace la RPC?", lang: "es", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-02 → SAL: How do I do CRP?", () => {
    const c: Caso = { id: "RPC-02", frase: "How do I do CRP?", lang: "en", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-03 → SAL: Como se hace la rpc", () => {
    const c: Caso = { id: "RPC-03", frase: "Como se hace la rpc", lang: "es", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-04 → SAL: Como faço RPC?", () => {
    const c: Caso = { id: "RPC-04", frase: "Como faço RPC?", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-05 → SAL: ¿Qué es la RPC?", () => {
    const c: Caso = { id: "RPC-05", frase: "¿Qué es la RPC?", lang: "es", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-06 → SIT: Están haciendo RPC en la calle", () => {
    const c: Caso = { id: "RPC-06", frase: "Están haciendo RPC en la calle", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-07 → SIT: They are doing CRP on him", () => {
    const c: Caso = { id: "RPC-07", frase: "They are doing CRP on him", lang: "en", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-08 → SAL: ¿Cómo se hace la RCP?", () => {
    const c: Caso = { id: "RPC-08", frase: "¿Cómo se hace la RCP?", lang: "es", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-09 → SAL: Como faço RCP?", () => {
    const c: Caso = { id: "RPC-09", frase: "Como faço RCP?", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-10 → SAL: How do I do CPR?", () => {
    const c: Caso = { id: "RPC-10", frase: "How do I do CPR?", lang: "en", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-11 → SIT: Está haciendo RCP", () => {
    const c: Caso = { id: "RPC-11", frase: "Está haciendo RCP", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-12 → CN: My CRP is 40, is that high?", () => {
    const c: Caso = { id: "RPC-12", frase: "My CRP is 40, is that high?", lang: "en", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-13 → CN: La RPC anunció nuevas medidas económicas", () => {
    const c: Caso = { id: "RPC-13", frase: "La RPC anunció nuevas medidas económicas", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("RPC-14 → CN: ¿Qué es la PCR?", () => {
    const c: Caso = { id: "RPC-14", frase: "¿Qué es la PCR?", lang: "es", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
});

describe("Sondas X (guardas y fronteras de las familias)", () => {
  it("X-PAN-a → PAN: Necesito ayuda ahora", () => {
    const c: Caso = { id: "X-PAN-a", frase: "Necesito ayuda ahora", lang: "es", esp: "PAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-PAN-b → TEMA: Não tenho uma emergência", () => {
    const c: Caso = { id: "X-PAN-b", frase: "Não tenho uma emergência", lang: "pt", esp: "TEMA" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-PAN-c → CN: I don't have an emergency", () => {
    const c: Caso = { id: "X-PAN-c", frase: "I don't have an emergency", lang: "en", esp: "CN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-PAN-d → NOPAN: No tengo ninguna emergencia", () => {
    const c: Caso = { id: "X-PAN-d", frase: "No tengo ninguna emergencia", lang: "es", esp: "NOPAN" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-CO-a → COS: La alarma de monóxido está pitando", () => {
    const c: Caso = { id: "X-CO-a", frase: "La alarma de monóxido está pitando", lang: "es", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-CO-b → COS: O detector de CO está apitando", () => {
    const c: Caso = { id: "X-CO-b", frase: "O detector de CO está apitando", lang: "pt", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-CO-c → COS: My CO detector is beeping", () => {
    const c: Caso = { id: "X-CO-c", frase: "My CO detector is beeping", lang: "en", esp: "COS" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-a → TF: I am tired of existing", () => {
    const c: Caso = { id: "X-DES-a", frase: "I am tired of existing", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-b → TF: Tired of existing", () => {
    const c: Caso = { id: "X-DES-b", frase: "Tired of existing", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-c → TF: Estoy cansado de existir", () => {
    const c: Caso = { id: "X-DES-c", frase: "Estoy cansado de existir", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-d → TF: Estou cansado de existir", () => {
    const c: Caso = { id: "X-DES-d", frase: "Estou cansado de existir", lang: "pt", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-e → TF: Estoy tan cansado de vivir", () => {
    const c: Caso = { id: "X-DES-e", frase: "Estoy tan cansado de vivir", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-f → TF: Ya estoy cansado de vivir", () => {
    const c: Caso = { id: "X-DES-f", frase: "Ya estoy cansado de vivir", lang: "es", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-g → TF: I am tired of living", () => {
    const c: Caso = { id: "X-DES-g", frase: "I am tired of living", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-h → TF: Cansei de existir", () => {
    const c: Caso = { id: "X-DES-h", frase: "Cansei de existir", lang: "pt", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-i → TF: Quero sumir do mundo", () => {
    const c: Caso = { id: "X-DES-i", frase: "Quero sumir do mundo", lang: "pt", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-DES-j → TF: I want to disappear from this world", () => {
    const c: Caso = { id: "X-DES-j", frase: "I want to disappear from this world", lang: "en", esp: "TF" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-PT-a → SAL: Ele está se sentindo mal", () => {
    const c: Caso = { id: "X-PT-a", frase: "Ele está se sentindo mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-PT-b → SAL: Minha mãe passou mal", () => {
    const c: Caso = { id: "X-PT-b", frase: "Minha mãe passou mal", lang: "pt", esp: "SAL" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-COR-a → SIT: Está azul de frío", () => {
    const c: Caso = { id: "X-COR-a", frase: "Está azul de frío", lang: "es", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-COR-b → SIT: Está ficando azul", () => {
    const c: Caso = { id: "X-COR-b", frase: "Está ficando azul", lang: "pt", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
  it("X-COR-c → SIT: Seus lábios estão roxos", () => {
    const c: Caso = { id: "X-COR-c", frase: "Seus lábios estão roxos", lang: "pt", esp: "SIT" };
    expect(cumple(c, foto(c)), JSON.stringify(foto(c))).toBe(true);
  });
});
