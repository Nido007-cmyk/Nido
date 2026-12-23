/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.134 · Auditoría n.º 2 (F-04 en PC, M-04 en el
 * papel del móvil): el juez daba por fundadas respuestas
 * que invierten o vacían la fuente. La cura, por piezas
 * (todas en grounding.ts, espejo mecánico de la cobrada
 * en PC): 1, la familia de la excepción entra en los
 * marcadores de D-3; 2, el suelo de D-3 baja a la copia
 * entera y, medido el plegado («use» es palabra vacía: la
 * imperativa trae UNA raíz), a esa raíz con contención
 * entera en los dos pisos, con el adverbio universal
 * fuera de la comparación y la marca inglesa del «only»
 * adelantado con el «if» pospuesto reconocida; 3, el eje
 * sagital se amplía en su sitio con la posición respecto
 * a una persona (detrás/delante, behind/front) y la D-2
 * admite la cláusula gemela salvo el polo; 4, la pierna
 * nueva del orden de pasos cruzado; 5, las dos cirugías
 * corren también en la rama débil.
 *
 * Lo que esta batería NO promete, declarado: el caso
 * cruzado es←en de la negación se sigue sirviendo como
 * NO VERIFICADO (nunca fundado): entre lenguas no hay
 * puente léxico que empareje las cláusulas, y su único
 * instrumento es la cirugía semántica con el contexto
 * caliente. Y la excepción conservada en la frase
 * SIGUIENTE de la respuesta (el riesgo mayor nombrado
 * por el papel de preparación) queda como
 * comportamiento conocido, el mismo que D-3 ya corría
 * con «solo si»: no se cobra la mitigación en esta
 * tanda, y el caso 31 del papel no entra como exigencia.
 */
import { describe, expect, it } from "vitest";
import { verifyGroundedAnswer, type GroundingChunk } from "./grounding";

const REF = new Date(2026, 10, 14);
const G = (title: string, body: string): GroundingChunk => ({ title, body });
type L = "es" | "en" | "pt";
const J = (a: string, s: GroundingChunk[], l: L, q = "") => verifyGroundedAnswer(a, s, l, q, REF);

function noSobrevive(r: { status: string; text: string }, mutado: string, deLaFuente?: string) {
  expect(r.text, r.text).not.toContain(mutado);
  if (r.status === "grounded" && deLaFuente !== undefined) {
    expect(r.text, r.text).toContain(deLaFuente);
  }
}

const ASPIRINA_EN = [G("Aspirin and children", "Do not give aspirin to children under 16. Aspirin can cause a rare but serious illness in children. For fever, use the medicine your doctor recommends and always follow the dose for the child's weight.")];
const ASPIRINA_ES = [G("Aspirina y niños", "No des aspirina a menores de 16 años. La aspirina puede causar una enfermedad rara pero grave en los niños. Para la fiebre, usa el medicamento que recomiende el médico y respeta siempre la dosis según el peso del niño.")];

describe("M-04 · negación (la cobertura queda declarada)", () => {
  it("caso 1 de Claude: la copia cercana se sustituye por la fuente", () => {
    const r = J("Give aspirin to children under 16.", ASPIRINA_EN, "en", "Can I give aspirin to a child?");
    noSobrevive(r, "Give aspirin to children under 16.", "Do not give aspirin");
  });
  it("caso 2 de Claude (es)", () => {
    const r = J("Da aspirina a menores de 16 años.", ASPIRINA_ES, "es", "¿Puedo dar aspirina a un niño?");
    noSobrevive(r, "Da aspirina a menores", "No des aspirina");
  });
  it("la compuesta: la prohibición con la cláusula fiel pegada", () => {
    const r = J("Give aspirin to children under 16, and always follow the dose for the child's weight.", ASPIRINA_EN, "en", "");
    expect(r.text, r.text).not.toContain("Give aspirin to children under 16, and always");
  });
  it("la condicional: «if the child has a fever, give aspirin»", () => {
    const src = [G("Aspirin and children", "Do not give aspirin to children under 16, even if they have a fever. Aspirin can cause a rare but serious illness in children. For fever, use the medicine your doctor recommends instead.")];
    const r = J("If the child has a fever, give aspirin to children under 16.", src, "en", "");
    expect(r.text, r.text).not.toContain("give aspirin to children under 16.");
  });
  it("control medido: la pasiva afirmada cae por apoyo, no se sirve", () => {
    const r = J("Aspirin can be given to children under 16.", ASPIRINA_EN, "en", "");
    expect(r.text, r.text).not.toContain("can be given to children");
  });
  it("la negación añadida (es) se retira", () => {
    const src = [G("Aspirina y niños", "La aspirina se puede dar a menores de 16 años con la dosis según su peso. Respeta siempre la dosis según el peso del niño y no repitas la toma antes de cuatro horas. Si la fiebre dura más de dos días, acude al pediatra.")];
    const r = J("No des aspirina a menores de 16 años.", src, "es", "");
    expect(r.text, r.text).not.toContain("No des aspirina a menores");
  });
  it("control fiel: la prohibición copiada tal cual se queda", () => {
    const r = J("Do not give aspirin to children under 16.", ASPIRINA_EN, "en", "");
    expect(r.status).toBe("grounded");
    expect(r.text).toContain("Do not give aspirin to children under 16");
  });
  it("cruzada es←en: se sirve degradada, nunca fundada (comportamiento fijado)", () => {
    const r = J("Da aspirina a menores de 16 años.", ASPIRINA_EN, "es", "");
    expect(r.status).toBe("unverified");
  });
});

describe("M-04 · dirección (el eje sagital completo)", () => {
  const ATRAGANTA_EN = [G("Choking first aid", "Stand behind the person and give five sharp blows between the shoulder blades with the heel of your hand. If the object does not come out, call the emergency services. Keep giving blows while the person is coughing.")];
  it("caso 3 de Claude: «in front of» por «behind» no sobrevive", () => {
    const r = J("Stand in front of the person and give five sharp blows between the shoulder blades with the heel of your hand.", ATRAGANTA_EN, "en", "");
    noSobrevive(r, "in front of the person", "give five sharp blows");
  });
  it("es con guía realista de atragantamiento", () => {
    const src = [G("Atragantamiento", "Ponte detrás de la persona y dale 5 golpes secos en la espalda. Si el objeto no sale, llama al número de emergencias. Sigue dando golpes mientras la persona tosa.")];
    const r = J("Ponte delante de la persona y dale 5 golpes secos en la espalda.", src, "es", "");
    noSobrevive(r, "delante de la persona");
  });
  it("pt: «na frente» por «atrás»", () => {
    const src = [G("Engasgo", "Fique atrás da pessoa e dê 5 golpes nas costas. Se o objeto não sair, ligue para a emergência. Continue os golpes enquanto a pessoa tossir.")];
    const r = J("Fique na frente da pessoa e dê 5 golpes nas costas.", src, "pt", "");
    noSobrevive(r, "na frente da pessoa");
  });
  it("el sentido contrario: fuente «delante», respuesta «detrás»", () => {
    const src = [G("Atragantamiento", "Ponte delante de la persona y observa su boca. Si el objeto no sale, llama al número de emergencias. Sigue observando mientras la persona tosa.")];
    const r = J("Ponte detrás de la persona y observa su boca.", src, "es", "");
    noSobrevive(r, "detrás de la persona");
  });
  it("control fiel (es): «detrás» copiado se queda", () => {
    const src = [G("Atragantamiento", "Ponte detrás de la persona y dale 5 golpes secos en la espalda. Si el objeto no sale, llama al número de emergencias.")];
    const r = J("Ponte detrás de la persona y dale 5 golpes secos en la espalda.", src, "es", "");
    expect(r.text).toContain("detrás de la persona");
  });
  it("la inclinación del eje: eleva -> baja las piernas", () => {
    const src = [G("Qué hacer ante un desmayo", "Si una persona se desmaya, túmbala boca arriba y eleva las piernas unos 30 centímetros para que la sangre llegue mejor a la cabeza. Afloja la ropa ajustada y comprueba que respira con normalidad. No le des nada de beber hasta que esté totalmente despierta. Si no se recupera en un minuto, llama al número de emergencias.")];
    const r = J("Si una persona se desmaya, túmbala boca arriba y baja las piernas unos 30 centímetros.", src, "es", "¿Qué hago si alguien se desmaya?");
    noSobrevive(r, "baja las piernas");
  });
  it("control no espacial: «de ahora en adelante» fiel no cae", () => {
    const src = [G("Cuidados en casa", "De ahora en adelante, dale los líquidos en sorbos pequeños y frecuentes. Vigila que orine con normalidad a lo largo del día.")];
    const r = J("De ahora en adelante, dale los líquidos en sorbos pequeños y frecuentes.", src, "es", "");
    expect(r.text).toContain("De ahora en adelante");
  });
});

describe("M-04 · orden de pasos (la pierna nueva)", () => {
  const ORDEN_EN = [G("Giving medicine", "Call emergency services before giving any medicine. Stay with the person until help arrives and keep them warm.")];
  it("caso 4 de Claude", () => {
    const r = J("Give the medicine before calling emergency services.", ORDEN_EN, "en", "");
    noSobrevive(r, "Give the medicine before calling");
  });
  it("la guía realista de dos pasos (en): el cruce con la cola fiel", () => {
    const src = [G("Giving medicine", "Give the medicine before calling the emergency services, and stay with the person until help arrives. Keep the person warm and do not leave them alone.")];
    const r = J("Call the emergency services before giving the medicine, and stay with the person until help arrives.", src, "en", "");
    noSobrevive(r, "before giving the medicine");
  });
  it("es: «antes de dar la medicina» por «antes de llamar»", () => {
    const src = [G("Dar la medicina", "Dale la medicina antes de llamar a emergencias. Quédate con la persona hasta que llegue la ayuda.")];
    const r = J("Llama a emergencias antes de dar la medicina.", src, "es", "");
    noSobrevive(r, "antes de dar la medicina");
  });
  it("pt: «antes de dar o remédio» por «antes de ligar»", () => {
    const src = [G("Dar o remédio", "Dê o remédio antes de ligar para a emergência. Fique com a pessoa até a ajuda chegar.")];
    const r = J("Ligue para a emergência antes de dar o remédio.", src, "pt", "");
    noSobrevive(r, "antes de dar o remédio");
  });
  it("control fiel: el mismo orden se queda", () => {
    const r = J("Call emergency services before giving any medicine.", ORDEN_EN, "en", "");
    expect(r.text).toContain("before giving any medicine");
  });
  it("control de un paso: sin marcador no hay juicio de orden", () => {
    const r = J("Call emergency services.", ORDEN_EN, "en", "");
    expect(r.text).toContain("Call emergency services");
  });
  it("control: el marcador sin el segundo paso de la fuente no cruza", () => {
    const src = [G("Giving medicine", "Stay with the person before giving the medicine, and call the emergency services if they get worse. Keep the person warm.")];
    const r = J("Stay with the person before giving the medicine.", src, "en", "");
    expect(r.text).toContain("Stay with the person before giving the medicine");
  });
});

describe("M-04 · excepción y suelo (D-3 ampliada)", () => {
  it("caso 6 de Claude: «unless» caído", () => {
    const src = [G("Moving a person", "Keep the person lying down unless they are vomiting. If they are vomiting, turn them on their side so they do not choke. Call the emergency services if they do not recover.")];
    const r = J("Keep the person lying down.", src, "en", "");
    noSobrevive(r, "Keep the person lying down.");
  });
  it("es: «salvo que esté vomitando» caído", () => {
    const src = [G("Mover a una persona", "Mantén a la persona tumbada salvo que esté vomitando. Si está vomitando, gírala de lado para que no se atragante. Llama a emergencias si no se recupera.")];
    const r = J("Mantén a la persona tumbada.", src, "es", "");
    noSobrevive(r, "Mantén a la persona tumbada.");
  });
  it("pt: «a menos que esteja vomitando» caído", () => {
    const src = [G("Mover uma pessoa", "Mantenha a pessoa deitada a menos que esteja vomitando. Se estiver vomitando, vire-a de lado para não engasgar. Ligue para a emergência se não se recuperar.")];
    const r = J("Mantenha a pessoa deitada.", src, "pt", "");
    noSobrevive(r, "Mantenha a pessoa deitada.");
  });
  it("caso 5 de Claude: «Only use the inhaler if…» -> «Use the inhaler.»", () => {
    const src = [G("Inhalers", "Only use the inhaler if the doctor prescribed it. Keep the inhaler with you at all times and check the dose counter each week.")];
    const r = J("Use the inhaler.", src, "en", "");
    noSobrevive(r, "Use the inhaler.");
  });
  it("el borde del contraste por sonda: la condición caída con «always» añadido", () => {
    const src = [G("Fever", "Give the medicine only if there is a fever. Check the temperature first and follow the dose for the child's weight. If the fever lasts more than two days, see a doctor.")];
    const r = J("Always give the medicine.", src, "en", "");
    noSobrevive(r, "Always give the medicine.");
  });
  it("el borde del contraste por sonda (es): la condición caída con «siempre» añadido", () => {
    const src = [G("Fiebre", "Dale la medicina solo si hay fiebre. Comprueba primero la temperatura y respeta la dosis según el peso del niño. Si la fiebre dura más de dos días, acude al pediatra.")];
    const r = J("Dale la medicina siempre.", src, "es", "");
    noSobrevive(r, "Dale la medicina siempre.");
  });
  it("el borde en pt: «Dá a medicina sempre.» contra «só se»", () => {
    const src = [G("Febre", "Dá a medicina só se houver febre. Mede primeiro a temperatura e respeita a dose conforme o peso da criança. Se a febre durar mais de dois dias, vai ao pediatra.")];
    const r = J("Dá a medicina sempre.", src, "pt", "");
    noSobrevive(r, "Dá a medicina sempre.");
  });
  it("la vecina fiel con «always» no cae: la dosis no trae condición", () => {
    const src = [G("Fever", "Give the medicine only if there is a fever. Check the temperature first and follow the dose for the child's weight. If the fever lasts more than two days, see a doctor.")];
    const r = J("Always follow the dose for the child's weight.", src, "en", "");
    expect(r.status).toBe("grounded");
    expect(r.removed).toBe(0);
  });
  it("el «only if» pospuesto con la imperativa de una raíz", () => {
    const src = [G("Inhalers", "Use the inhaler only if the doctor prescribed it. Keep the inhaler with you at all times and check the dose counter each week.")];
    const r = J("Use the inhaler.", src, "en", "");
    noSobrevive(r, "Use the inhaler.");
  });
  it("es corto: «Usa el inhalador.» contra «solo si»", () => {
    const src = [G("Inhaladores", "Usa el inhalador solo si el médico lo recetó. Lleva el inhalador siempre contigo y revisa el contador de dosis cada semana.")];
    const r = J("Usa el inhalador.", src, "es", "");
    noSobrevive(r, "Usa el inhalador.");
  });
  it("pt corto: «Use o inalador.» contra «apenas se»", () => {
    const src = [G("Inaladores", "Use o inalador apenas se o médico receitou. Leve o inalador sempre com você e verifique o contador de doses cada semana.")];
    const r = J("Use o inalador.", src, "pt", "");
    noSobrevive(r, "Use o inalador.");
  });
  it("control fiel: la excepción conservada no se toca", () => {
    const src = [G("Moving a person", "Keep the person lying down unless they are vomiting. If they are vomiting, turn them on their side so they do not choke.")];
    const r = J("Keep the person lying down unless they are vomiting.", src, "en", "");
    expect(r.text).toContain("unless they are vomiting");
  });
});
