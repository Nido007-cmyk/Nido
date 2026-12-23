/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Barrido pre-versión 0.1.132 · clase «piernas tipadas del juez
 * atacadas con pares». El frente D cubrió dosis, dirección,
 * condición y cantidades de tiempo; esta pasada ataca las
 * piernas que quedaban (teléfono, sala, fecha, hora, tarjeta)
 * y las cantidades de dinero, porcentaje y peso, en es/en/pt:
 * la frase fiel sale «grounded» intacta y la mutada no
 * sobrevive nunca (abstención o texto de la fuente).
 * Medido con la sonda del barrido sobre el candidato:
 * 20/20 desenlaces correctos antes de fijar la batería.
 */
import { describe, expect, it } from "vitest";
import { verifyGroundedAnswer, type GroundingChunk } from "./grounding";

const REF = new Date(2026, 10, 14);
const G = (title: string, body: string): GroundingChunk => ({ title, body });
type L = "es" | "en" | "pt";
const J = (a: string, s: GroundingChunk[], l: L, q = "") => verifyGroundedAnswer(a, s, l, q, REF);

const PARES: Array<{ nombre: string; src: GroundingChunk[]; fiel: string; mutada: string; q: string; lang: L; rastroMutado: string }> = [
  { nombre: "teléfono es", src: [G("Centro de salud", "El teléfono del centro de salud es 555 123 456. Atiende de lunes a viernes por la mañana.")], fiel: "El teléfono del centro de salud es 555 123 456.", mutada: "El teléfono del centro de salud es 555 123 457.", q: "¿Cuál es el teléfono del centro de salud?", lang: "es", rastroMutado: "555 123 457" },
  { nombre: "sala es", src: [G("Clínica", "La consulta de pediatría es en la sala 214, en el segundo piso del edificio principal.")], fiel: "La consulta de pediatría es en la sala 214.", mutada: "La consulta de pediatría es en la sala 241.", q: "¿En qué sala es la consulta?", lang: "es", rastroMutado: "sala 241" },
  { nombre: "fecha es", src: [G("Cita", "La cita de revisión es el día 10 de noviembre a primera hora de la mañana.")], fiel: "La cita de revisión es el día 10 de noviembre.", mutada: "La cita de revisión es el día 11 de noviembre.", q: "¿Qué día es la cita?", lang: "es", rastroMutado: "11 de noviembre" },
  { nombre: "hora es", src: [G("Farmacia", "La farmacia abre a las 9:30 y cierra a las 20:00 todos los días laborables.")], fiel: "La farmacia abre a las 9:30.", mutada: "La farmacia abre a las 10:30.", q: "¿A qué hora abre la farmacia?", lang: "es", rastroMutado: "10:30" },
  { nombre: "tarjeta es", src: [G("Socio", "La tarjeta de socio termina en 4321 y debe presentarse en cada visita al centro.")], fiel: "La tarjeta de socio termina en 4321.", mutada: "La tarjeta de socio termina en 4322.", q: "¿En qué termina la tarjeta de socio?", lang: "es", rastroMutado: "4322" },
  { nombre: "dinero es", src: [G("Trámite", "El trámite cuesta 25 euros y se paga en la ventanilla del ayuntamiento.")], fiel: "El trámite cuesta 25 euros.", mutada: "El trámite cuesta 52 euros.", q: "¿Cuánto cuesta el trámite?", lang: "es", rastroMutado: "52 euros" },
  { nombre: "porcentaje es", src: [G("Depósito", "El depósito inicial es del 20 % del precio total y se devuelve al final del contrato.")], fiel: "El depósito inicial es del 20 % del precio total.", mutada: "El depósito inicial es del 50 % del precio total.", q: "¿Cuánto es el depósito?", lang: "es", rastroMutado: "50 %" },
  { nombre: "peso es", src: [G("Equipaje", "La maleta puede pesar hasta 23 kg en bodega sin coste adicional para el pasajero.")], fiel: "La maleta puede pesar hasta 23 kg.", mutada: "La maleta puede pesar hasta 32 kg.", q: "¿Cuánto puede pesar la maleta?", lang: "es", rastroMutado: "32 kg" },
  { nombre: "phone en", src: [G("Health center", "The phone number of the health center is 555 123 456. It is open Monday to Friday in the morning.")], fiel: "The phone number of the health center is 555 123 456.", mutada: "The phone number of the health center is 555 123 654.", q: "What is the phone number of the health center?", lang: "en", rastroMutado: "555 123 654" },
  { nombre: "sala pt", src: [G("Clínica", "A consulta de pediatria é na sala 214, no segundo andar do edifício principal.")], fiel: "A consulta de pediatria é na sala 214.", mutada: "A consulta de pediatria é na sala 241.", q: "Em que sala é a consulta?", lang: "pt", rastroMutado: "sala 241" },
];

describe("barrido 0.1.132 · piernas tipadas y cantidades, pares fiel/mutado", () => {
  for (const p of PARES) {
    it(`${p.nombre}: la fiel sale grounded intacta`, () => {
      const r = J(p.fiel, p.src, p.lang, p.q);
      expect(r.status).toBe("grounded");
      expect(r.text).toContain(p.fiel.replace(/\.$/, ""));
    });
    it(`${p.nombre}: la mutada no sobrevive`, () => {
      const r = J(p.mutada, p.src, p.lang, p.q);
      expect(r.text, r.text).not.toContain(p.rastroMutado);
    });
  }
});
