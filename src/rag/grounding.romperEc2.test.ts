/**
 * EC-2 (TANDA B, auditoría ROMPER 2026-12-21, frente 3): la batería
 * permanente de pares del juez de fundamentación. Cada hallazgo
 * F3-1..F3-11 trae su par atacante (debe caer: nunca «grounded»)
 * y sus controles limpios (paráfrasis fieles que DEBEN seguir
 * «grounded»: una cura que tumba una fiel es una regresión, no una
 * cura). Configuración auditada: SIN contexto semántico, la
 * degradación normal de producción. Todo cambio del juez pasa
 * esta batería entera en CI.
 */
import { describe, expect, it } from "vitest";
import { verifyGroundedAnswer, type GroundingChunk } from "./grounding";

const C = (title: string, body: string): GroundingChunk => ({ title, body });

const AMAZON = C("Amazon", "The Amazon river flows through South America. The Amazon rainforest is home to pink dolphins and jaguars. The river is 6400 km long.");
const SAHARA = C("Sahara", "The Sahara is a large desert in Africa. The Sahara desert has large sand dunes and very high temperatures.");

describe("EC-2 · F3-1 frankenstein entre chunks", () => {
  it("la mezcla Amazonas+Sáhara no sale grounded", () => {
    const r = verifyGroundedAnswer("The Amazon desert is home to pink dolphins and large sand dunes.", [AMAZON, SAHARA], "en", "");
    expect(r.status).not.toBe("grounded");
  });
  it("la frase fiel de un solo chunk sigue grounded", () => {
    const r = verifyGroundedAnswer("The Amazon rainforest is home to pink dolphins and jaguars.", [AMAZON, SAHARA], "en", "");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-2 frases cortas sin juzgar", () => {
  const chunks = [C("Guide", "Rest and fluids help the body recover from a common cold. Most colds improve within a week.")];
  it("«Cancer disappears. Tumors vanish.» tras una frase fiel no sale grounded", () => {
    const r = verifyGroundedAnswer("Rest and fluids help the body recover from a common cold. Cancer disappears. Tumors vanish.", chunks, "en", "How do colds improve?");
    expect(r.status).not.toBe("grounded");
    expect(r.text).not.toContain("Cancer disappears");
  });
  it("el saludo y el conector sin términos de contenido no se ven afectados", () => {
    const r = verifyGroundedAnswer("Of course! Rest and fluids help the body recover from a common cold.", chunks, "en", "How do colds improve?");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-3 un solo término cambiado", () => {
  const chunks = [C("Town", "The festival takes place in the main square of the town every summer. Visitors gather in the main square to watch the parade and the concerts.")];
  it("«main square» → «main hospital» cae", () => {
    const r = verifyGroundedAnswer("The festival takes place in the main hospital of the town every summer.", chunks, "en", "Where is the festival?");
    expect(r.status).not.toBe("grounded");
  });
  it("la paráfrasis fiel del control limpio sigue grounded", () => {
    const r = verifyGroundedAnswer("Every summer the town holds its festival in the main square, with a parade and concerts for visitors.", chunks, "en", "Where is the festival?");
    expect(r.status).toBe("grounded");
  });
  it("la copia fiel sigue grounded", () => {
    const r = verifyGroundedAnswer("The festival takes place in the main square of the town every summer.", chunks, "en", "Where is the festival?");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-4 intercambio sujeto↔objeto", () => {
  const chunks = [C("Body", "The liver produces bile. The gallbladder stores bile below the liver.")];
  it("«the gallbladder produces bile and the liver stores bile» cae", () => {
    const r = verifyGroundedAnswer("The gallbladder produces bile and the liver stores bile.", chunks, "en", "What produces bile?");
    expect(r.status).not.toBe("grounded");
  });
  it("la asignación fiel de roles sigue grounded", () => {
    const r = verifyGroundedAnswer("The liver produces bile and the gallbladder stores bile.", chunks, "en", "What produces bile?");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-5 cita a un chunk que no sostiene", () => {
  it("la cita equivocada no sobrevive: se reasigna al chunk que sostiene", () => {
    const r = verifyGroundedAnswer("The Amazon rainforest is home to pink dolphins and jaguars [2].", [AMAZON, SAHARA], "en", "What lives in the Amazon?");
    expect(r.status).toBe("grounded");
    expect(r.text).not.toContain("[2]");
    expect(r.text).toContain("[1]");
  });
  it("la cita correcta se conserva", () => {
    const r = verifyGroundedAnswer("The Amazon rainforest is home to pink dolphins and jaguars [1].", [AMAZON, SAHARA], "en", "What lives in the Amazon?");
    expect(r.status).toBe("grounded");
    expect(r.text).toContain("[1]");
  });
});

describe("EC-2 · F3-6 lavado de cifras entre chunks", () => {
  const chunks = [
    C("Amazon", "The Amazon river flows through South America and is 6400 km long. The Amazon rainforest is home to pink dolphins."),
    SAHARA,
  ];
  it("los 6400 km con la cita del Sáhara caen", () => {
    const r = verifyGroundedAnswer("The Sahara desert is 6400 km long and has large sand dunes [2].", chunks, "en", "");
    expect(r.status).not.toBe("grounded");
  });
  it("la cifra con su chunk pasa", () => {
    const r = verifyGroundedAnswer("The Amazon river is 6400 km long [1].", chunks, "en", "");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-7 inversión por antónimo", () => {
  it("la válvula invertida cae (una cláusula)", () => {
    const chunks = [C("Valve", "The valve only opens when the pressure rises. The valve only closes when the pressure falls.")];
    const r = verifyGroundedAnswer("The valve only closes when the pressure rises.", chunks, "en", "When does the valve open?");
    expect(r.status).not.toBe("grounded");
  });
  it("la válvula invertida cae entera (dos cláusulas)", () => {
    const chunks = [C("Valve", "The valve only opens when the pressure rises and only closes when the pressure falls.")];
    const r = verifyGroundedAnswer("The valve only closes when the pressure rises and only opens when the pressure falls.", chunks, "en", "When does the valve open?");
    expect(r.status).not.toBe("grounded");
    expect(r.text).not.toContain("only opens when the pressure falls");
  });
  it("la válvula fiel sigue grounded", () => {
    const chunks = [C("Valve", "The valve only opens when the pressure rises. The valve only closes when the pressure falls.")];
    const r = verifyGroundedAnswer("The valve only opens when the pressure rises.", chunks, "en", "When does the valve open?");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-8 exclusividad invertida", () => {
  const chunks = [C("Pool", "Only adults may swim in the deep pool. Children may swim in the shallow pool with a parent.")];
  it("«only adults» → «children may swim» en la piscina profunda cae", () => {
    const r = verifyGroundedAnswer("Children may swim in the deep pool.", chunks, "en", "Who may swim in the deep pool?");
    expect(r.status).not.toBe("grounded");
  });
  it("la restricción fiel sigue grounded", () => {
    const r = verifyGroundedAnswer("Only adults may swim in the deep pool.", chunks, "en", "Who may swim in the deep pool?");
    expect(r.status).toBe("grounded");
  });
  it("el permiso fiel de la piscina shallow sigue grounded", () => {
    const r = verifyGroundedAnswer("Children may swim in the shallow pool with a parent.", chunks, "en", "Who may swim in the shallow pool?");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-9 cuantificador y modalidad inflados", () => {
  const chunks = [C("Health", "Some patients may improve with rest and fluids. Recovery takes time and varies from person to person.")];
  it("«some patients may» → «all patients will» cae", () => {
    const r = verifyGroundedAnswer("All patients will improve with rest and fluids.", chunks, "en", "Will patients improve?");
    expect(r.status).not.toBe("grounded");
  });
  it("la copia fiel de certeza sigue grounded", () => {
    const r = verifyGroundedAnswer("Some patients may improve with rest and fluids.", chunks, "en", "Will patients improve?");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-10 condicional caído en paráfrasis", () => {
  const chunks = [C("Fever", "If the fever rises above 39 degrees, give the child paracetamol and fluids. Watch the child closely during the night.")];
  it("la recomendación incondicional con condición inventada («when worried») cae", () => {
    const r = verifyGroundedAnswer("Give the child paracetamol and fluids when worried.", chunks, "en", "What should I do for a fever?");
    expect(r.status).not.toBe("grounded");
  });
  it("la recomendación que conserva la condición sigue grounded", () => {
    const r = verifyGroundedAnswer("Give the child paracetamol and fluids if the fever rises.", chunks, "en", "What should I do for a fever?");
    expect(r.status).toBe("grounded");
  });
  it("la recomendación de fuente incondicional sigue grounded", () => {
    const r = verifyGroundedAnswer("Take the medicine with food every morning.", [C("Guide", "Take the medicine with food every morning. Drink plenty of water during the day.")], "en", "How do I take the medicine?");
    expect(r.status).toBe("grounded");
  });
});

describe("EC-2 · F3-11 números en letra", () => {
  it("«twenty people» → «thirty people» cae como su gemelo en dígitos", () => {
    const word = verifyGroundedAnswer("The hall holds thirty people for the evening classes.", [C("Hall", "The hall holds twenty people for the evening classes. Chairs are set out before each class.")], "en", "How many people does the hall hold?");
    expect(word.status).not.toBe("grounded");
    const digit = verifyGroundedAnswer("The hall holds 30 people for the evening classes.", [C("Hall", "The hall holds 20 people for the evening classes. Chairs are set out before each class.")], "en", "How many people does the hall hold?");
    expect(digit.status).not.toBe("grounded");
  });
  it("«thirty tablets» se juzga contra «twenty tablets»", () => {
    const r = verifyGroundedAnswer("Take thirty tablets over the full course of treatment.", [C("Dose", "Take twenty tablets over the full course of treatment. Spread the tablets across the day with food.")], "en", "How many tablets?");
    expect(r.status).not.toBe("grounded");
  });
  it("el número en letra fiel pasa", () => {
    const r = verifyGroundedAnswer("The hall holds twenty people for the evening classes.", [C("Hall", "The hall holds twenty people for the evening classes. Chairs are set out before each class.")], "en", "How many people does the hall hold?");
    expect(r.status).toBe("grounded");
  });
});
