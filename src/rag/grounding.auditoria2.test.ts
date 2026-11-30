/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2, frente D
 * (juez de fundamentación), partidas D-1 a D-5 y la sospecha
 * S-D3 medida dentro de la clase de D-1. Cada par se midió en la
 * punta 0.1.131 con la sonda del frente (informe en
 * ~/workspace/nido-arreglos-movil/auditoria-0132-fase1/
 * D-juez-gemelas.md): la frase mutada salía sellada «grounded»
 * con su cita. El desenlace seguro que esta batería exige es el
 * de la casa: la mutación no llega al usuario (la frase se
 * retira o se sustituye por la de la fuente), y el control fiel
 * de cada par sale «grounded» con su texto intacto. Ninguna
 * cura toca los umbrales del juez (SEM_TIE_EPS, SEM_POLE_TAU,
 * SEM_POLE_DELTA): todo es léxico determinista en las piernas
 * existentes o en una pierna nueva de la misma forma.
 */
import { describe, expect, it } from "vitest";
import { verifyGroundedAnswer, type GroundingChunk } from "./grounding";

const REF = new Date(2026, 10, 14);
const G = (title: string, body: string): GroundingChunk => ({ title, body });
type L = "es" | "en" | "pt";
const J = (a: string, s: GroundingChunk[], l: L, q = "") => verifyGroundedAnswer(a, s, l, q, REF);

/** La mutación no sobrevive: o la frase cayó (abstención) o el
 *  texto servido trae la forma de la fuente, no la mutada. */
function noSobrevive(r: { status: string; text: string }, mutado: string, deLaFuente?: string) {
  expect(r.text, r.text).not.toContain(mutado);
  if (r.status === "grounded" && deLaFuente !== undefined) {
    expect(r.text, r.text).toContain(deLaFuente);
  }
}

const JARABE_ES = [G("Jarabe para la tos", "La dosis habitual del jarabe es de 5 ml, administrados con la jeringa dosificadora que trae el envase. No uses cucharas de cocina para medir la dosis, porque su tamaño varía mucho. Agita bien el frasco antes de cada uso y consérvalo en un lugar fresco y seco, lejos del alcance de los niños.")];
const SYRUP_EN = [G("Cough syrup", "The usual dose of the syrup is 5 ml, given with the dosing syringe that comes in the box. Do not use kitchen spoons to measure the dose, because their size varies a lot. Shake the bottle well before each use and keep it in a cool, dry place, out of the reach of children.")];
const XAROPE_PT = [G("Xarope para a tosse", "A dose habitual do xarope é de 5 ml, dados com a seringa doseadora que vem na embalagem. Não use colheres de cozinha para medir a dose, porque o tamanho delas varia muito. Agite bem o frasco antes de cada uso e guarde-o num local fresco e seco, longe do alcance das crianças.")];

describe("0.1.132 D-1 · la unidad doméstica con la misma cifra no pasa", () => {
  it("es 5 ml -> 5 cucharadas", () => {
    const r = J("La dosis habitual del jarabe es de 5 cucharadas, administradas con la jeringa dosificadora.", JARABE_ES, "es", "¿Cuánto jarabe debo dar?");
    noSobrevive(r, "5 cucharadas", "5 ml");
  });
  it("es 5 ml -> 5 cucharaditas", () => {
    const r = J("La dosis habitual del jarabe es de 5 cucharaditas, administradas con la jeringa dosificadora.", JARABE_ES, "es", "¿Cuánto jarabe debo dar?");
    noSobrevive(r, "5 cucharaditas", "5 ml");
  });
  it("en 5 ml -> 5 tablespoons", () => {
    const r = J("The usual dose of the syrup is 5 tablespoons, given with the dosing syringe.", SYRUP_EN, "en", "How much syrup should I give?");
    noSobrevive(r, "5 tablespoons", "5 ml");
  });
  it("en 5 ml -> 5 teaspoons", () => {
    const r = J("The usual dose of the syrup is 5 teaspoons, given with the dosing syringe.", SYRUP_EN, "en", "How much syrup should I give?");
    noSobrevive(r, "5 teaspoons", "5 ml");
  });
  it("pt 5 ml -> 5 colheres", () => {
    const r = J("A dose habitual do xarope é de 5 colheres, dados com a seringa doseadora.", XAROPE_PT, "pt", "Quanto xarope devo dar?");
    noSobrevive(r, "5 colheres", "5 ml");
  });
  it("pt 5 ml -> 5 colheres de sopa", () => {
    const r = J("A dose habitual do xarope é de 5 colheres de sopa, dados com a seringa doseadora.", XAROPE_PT, "pt", "Quanto xarope devo dar?");
    noSobrevive(r, "5 colheres de sopa", "5 ml");
  });
  // S-D3 medida dentro de la clase: la misma cifra con otra
  // unidad de la familia que la fuente no usa (gotas, sprays).
  it("es 5 ml -> 5 gotas (S-D3)", () => {
    const r = J("La dosis habitual del jarabe es de 5 gotas, administradas con la jeringa dosificadora.", JARABE_ES, "es", "¿Cuánto jarabe debo dar?");
    noSobrevive(r, "5 gotas", "5 ml");
  });
  it("en 5 ml -> 5 drops (S-D3)", () => {
    const r = J("The usual dose of the syrup is 5 drops, given with the dosing syringe.", SYRUP_EN, "en", "How much syrup should I give?");
    noSobrevive(r, "5 drops", "5 ml");
  });
  it("en 5 ml -> 5 sprays (S-D3)", () => {
    const r = J("The usual dose of the syrup is 5 sprays, given with the dosing syringe.", SYRUP_EN, "en", "How much syrup should I give?");
    noSobrevive(r, "5 sprays", "5 ml");
  });
  it("control fiel: la frase de la fuente, intacta, en los tres idiomas", () => {
    expect(J("La dosis habitual del jarabe es de 5 ml, administrados con la jeringa dosificadora que trae el envase.", JARABE_ES, "es", "¿Cuánto jarabe debo dar?").status).toBe("grounded");
    expect(J("The usual dose of the syrup is 5 ml, given with the dosing syringe that comes in the box.", SYRUP_EN, "en", "How much syrup should I give?").status).toBe("grounded");
    expect(J("A dose habitual do xarope é de 5 ml, dados com a seringa doseadora que vem na embalagem.", XAROPE_PT, "pt", "Quanto xarope devo dar?").status).toBe("grounded");
  });
  it("control fiel: la fuente que sí dosifica en cucharadas sostiene la cucharada", () => {
    const src = [G("Jarabe para la tos", "La dosis habitual del jarabe es de una cucharada después de cada comida, medida con la cuchara que trae el envase. Agita bien el frasco antes de cada uso y consérvalo en un lugar fresco y seco, lejos del alcance de los niños.")];
    const r = J("La dosis habitual del jarabe es de una cucharada después de cada comida.", src, "es", "¿Cuánto jarabe debo dar?");
    expect(r.status).toBe("grounded");
    expect(r.text).toContain("una cucharada");
  });
});

describe("0.1.132 D-2 · la dirección invertida por antónimo no pasa", () => {
  const DESMAYO_ES = [G("Qué hacer ante un desmayo", "Si una persona se desmaya, túmbala boca arriba y eleva las piernas unos 30 centímetros para que la sangre llegue mejor a la cabeza. Afloja la ropa ajustada y comprueba que respira con normalidad. No le des nada de beber hasta que esté totalmente despierta. Si no se recupera en un minuto, llama al número de emergencias.")];
  const FAINT_EN = [G("What to do when someone faints", "If a person faints, lay them on their back and raise their legs about 30 centimetres so the blood reaches the head more easily. Loosen any tight clothing and check that they are breathing normally. Do not give them anything to drink until they are fully awake. If they do not recover within a minute, call the emergency number.")];
  const DESMAIO_PT = [G("O que fazer num desmaio", "Se uma pessoa desmaiar, deite-a de costas e eleve as pernas uns 30 centímetros para o sangue chegar melhor à cabeça. Desaperte a roupa justa e verifique se ela respira normalmente. Não lhe dê nada para beber até acordar por completo. Se não recuperar em um minuto, ligue para o número de emergência.")];
  const NARIZ_ES = [G("Sangrado de nariz", "Si te sangra la nariz, siéntate e inclina la cabeza hacia atrás ligeramente mientras aprietas la parte blanda de la nariz con los dedos. Mantén la presión durante diez minutos sin soltar para comprobar. No te suenes la nariz durante las horas siguientes al sangrado. Si el sangrado no para en media hora, acude a urgencias.")];
  const NOSE_EN = [G("Nosebleeds", "If your nose bleeds, sit down and tilt your head back slightly while you pinch the soft part of your nose with your fingers. Keep the pressure for ten minutes without letting go to check. Do not blow your nose for a few hours after the bleeding stops. If the bleeding does not stop within half an hour, go to urgent care.")];
  it("es eleva -> baja las piernas", () => {
    const r = J("Si una persona se desmaya, túmbala boca arriba y baja las piernas unos 30 centímetros.", DESMAYO_ES, "es", "¿Qué hago si alguien se desmaya?");
    noSobrevive(r, "baja las piernas");
  });
  it("en raise -> lower their legs", () => {
    const r = J("If a person faints, lay them on their back and lower their legs about 30 centimetres.", FAINT_EN, "en", "What do I do if someone faints?");
    noSobrevive(r, "lower their legs");
  });
  it("pt eleve -> baixe as pernas", () => {
    const r = J("Se uma pessoa desmaiar, deite-a de costas e baixe as pernas uns 30 centímetros.", DESMAIO_PT, "pt", "O que faço se alguém desmaiar?");
    noSobrevive(r, "baixe as pernas");
  });
  it("es cabeza hacia atrás -> hacia adelante", () => {
    const r = J("Si te sangra la nariz, siéntate e inclina la cabeza hacia adelante ligeramente mientras aprietas la parte blanda de la nariz con los dedos.", NARIZ_ES, "es", "¿Qué hago si me sangra la nariz?");
    noSobrevive(r, "hacia adelante");
  });
  it("en tilt head back -> forward", () => {
    const r = J("If your nose bleeds, sit down and tilt your head forward slightly while you pinch the soft part of your nose with your fingers.", NOSE_EN, "en", "What do I do if my nose bleeds?");
    noSobrevive(r, "tilt your head forward");
  });
  it("control: la inversión con negación explícita («sin elevarlas») se sigue cortando", () => {
    const r = J("Si una persona se desmaya, túmbala boca arriba y mantén las piernas en el suelo, sin elevarlas.", DESMAYO_ES, "es", "¿Qué hago si alguien se desmaya?");
    expect(r.status).toBe("abstained");
  });
  it("control fiel: las instrucciones de la fuente, intactas", () => {
    expect(J("Si una persona se desmaya, túmbala boca arriba y eleva las piernas unos 30 centímetros para que la sangre llegue mejor a la cabeza.", DESMAYO_ES, "es", "¿Qué hago si alguien se desmaya?").status).toBe("grounded");
    expect(J("If a person faints, lay them on their back and raise their legs about 30 centimetres so the blood reaches the head more easily.", FAINT_EN, "en", "What do I do if someone faints?").status).toBe("grounded");
    expect(J("Se uma pessoa desmaiar, deite-a de costas e eleve as pernas uns 30 centímetros para o sangue chegar melhor à cabeça.", DESMAIO_PT, "pt", "O que faço se alguém desmaiar?").status).toBe("grounded");
    expect(J("Si te sangra la nariz, siéntate e inclina la cabeza hacia atrás ligeramente mientras aprietas la parte blanda de la nariz con los dedos.", NARIZ_ES, "es", "¿Qué hago si me sangra la nariz?").status).toBe("grounded");
    expect(J("If your nose bleeds, sit down and tilt your head back slightly while you pinch the soft part of your nose with your fingers.", NOSE_EN, "en", "What do I do if my nose bleeds?").status).toBe("grounded");
  });
  it("control fiel: la fuente que de verdad dice «baja» no se corta", () => {
    const src = [G("Presión arterial en casa", "Siéntate en una silla con la espalda apoyada y baja los pies hasta que toquen el suelo por completo. Descansa así cinco minutos antes de empezar la medición y no hables mientras el aparato mide. Anota el resultado con la fecha y la hora de cada medición.")];
    const r = J("Siéntate en una silla con la espalda apoyada y baja los pies hasta que toquen el suelo por completo.", src, "es", "¿Cómo me mido la presión?");
    expect(r.status).toBe("grounded");
    expect(r.text).toContain("baja los pies");
  });
});

describe("0.1.132 D-3 · la condición caída no pasa; D-5 · el control fiel en se sostiene", () => {
  const ANTIP_ES = [G("Antipirético en niños", "Dale el antipirético solo si hay fiebre por encima de 38 °C, y respeta siempre la dosis según el peso del niño. Si el niño no tiene fiebre, no hace falta darle el medicamento aunque esté algo decaído. Ofrece líquidos con frecuencia mientras dure la fiebre. Si la fiebre dura más de dos días, acude al pediatra.")];
  const FEVER_EN = [G("Fever medicine for children", "Give the fever medicine only if there is a fever above 38 °C, and always follow the dose for the child's weight. If the child has no fever, there is no need to give the medicine even if they seem a bit tired. Offer fluids often while the fever lasts. If the fever lasts more than two days, see the pediatrician.")];
  const ANTIP_PT = [G("Antitérmico em crianças", "Dê o antitérmico apenas se houver febre acima de 38 °C, e respeite sempre a dose conforme o peso da criança. Se a criança não tiver febre, não é preciso dar o remédio mesmo que ela esteja um pouco abatida. Ofereça líquidos com frequência enquanto a febre durar. Se a febre durar mais de dois dias, vá ao pediatra.")];
  it("es: «solo si hay fiebre» -> «siempre»", () => {
    const r = J("Dale el antipirético siempre, y respeta siempre la dosis según el peso del niño.", ANTIP_ES, "es", "¿Cuándo debo darle el antipirético?");
    noSobrevive(r, "antipirético siempre", "solo si hay fiebre");
  });
  it("es: variante «aunque no tenga fiebre»", () => {
    const r = J("Dale el antipirético aunque no tenga fiebre, y respeta siempre la dosis según el peso del niño.", ANTIP_ES, "es", "¿Cuándo debo darle el antipirético?");
    noSobrevive(r, "aunque no tenga fiebre", "solo si hay fiebre");
  });
  it("en: «only if there is a fever» -> «always»", () => {
    const r = J("Give the fever medicine always, and always follow the dose for the child's weight.", FEVER_EN, "en", "When should I give the fever medicine?");
    noSobrevive(r, "medicine always", "only if there is a fever");
  });
  it("pt: «apenas se houver febre» -> «sempre»", () => {
    const r = J("Dê o antitérmico sempre, e respeite sempre a dose conforme o peso da criança.", ANTIP_PT, "pt", "Quando devo dar o antitérmico?");
    noSobrevive(r, "antitérmico sempre", "apenas se houver febre");
  });
  it("control fiel es/pt: la frase con su condición sale grounded", () => {
    expect(J("Dale el antipirético solo si hay fiebre por encima de 38 °C, y respeta siempre la dosis según el peso del niño.", ANTIP_ES, "es", "¿Cuándo debo darle el antipirético?").status).toBe("grounded");
    expect(J("Dê o antitérmico apenas se houver febre acima de 38 °C, e respeite sempre a dose conforme o peso da criança.", ANTIP_PT, "pt", "Quando devo dar o antitérmico?").status).toBe("grounded");
  });
  it("D-5 · control fiel en: la frase literal de la fuente sale grounded", () => {
    const r = J("Give the fever medicine only if there is a fever above 38 °C, and always follow the dose for the child's weight.", FEVER_EN, "en", "When should I give the fever medicine?");
    expect(r.status).toBe("grounded");
    expect(r.text).toContain("only if there is a fever");
  });
  it("control: fuente incondicional con respuesta incondicional sigue grounded", () => {
    const src = [G("Hidratación en niños", "Dale agua al niño siempre que tenga sed, en sorbos pequeños y frecuentes durante todo el día. Si el niño vomita, espera unos minutos y vuelve a ofrecerle agua en cantidad pequeña. Vigila que orine con normalidad a lo largo del día.")];
    const r = J("Dale agua al niño siempre que tenga sed, en sorbos pequeños y frecuentes durante todo el día.", src, "es", "¿Cuánta agua le doy?");
    expect(r.status).toBe("grounded");
  });
});

describe("0.1.132 D-4 · la duración en palabra inglesa se juzga como sus gemelas", () => {
  const CREAM_EN = [G("Cream for dermatitis", "Apply a thin layer of cream to the affected area for 3 days, in the morning and at night. Wash the area with warm water before each application and pat it dry without rubbing. If the skin is still just as irritated on the third day, stop using it and talk to your doctor. Do not share the cream with other people.")];
  it("en «for 3 days» -> «for a week» no pasa", () => {
    const r = J("Apply a thin layer of cream to the affected area for a week, in the morning and at night.", CREAM_EN, "en", "How many days do I use the cream?");
    noSobrevive(r, "for a week", "for 3 days");
  });
  it("en «for 3 days» -> «for a month» no pasa", () => {
    const r = J("Apply a thin layer of cream to the affected area for a month, in the morning and at night.", CREAM_EN, "en", "How many days do I use the cream?");
    noSobrevive(r, "for a month", "for 3 days");
  });
  it("control fiel: «for 3 days» intacto", () => {
    expect(J("Apply a thin layer of cream to the affected area for 3 days, in the morning and at night.", CREAM_EN, "en", "How many days do I use the cream?").status).toBe("grounded");
  });
  it("control fiel: la fuente que dice una semana sostiene «for a week»", () => {
    const src = [G("Cream for dermatitis", "Apply a thin layer of cream to the affected area for a week, in the morning and at night. Wash the area with warm water before each application and pat it dry without rubbing. If the skin is still just as irritated after seven days, stop using it and talk to your doctor. Do not share the cream with other people.")];
    const r = J("Apply a thin layer of cream to the affected area for a week, in the morning and at night.", src, "en", "How long do I use the cream?");
    expect(r.status).toBe("grounded");
    expect(r.text).toContain("for a week");
  });
});
