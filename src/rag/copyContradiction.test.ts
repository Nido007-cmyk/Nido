/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Escudo de clase de M-03, P-02 y X-04 (auditoría de las dos NIDO,
 * 2026-12-21): 67 respuestas falsas que copian a su fuente y le cambian una
 * pieza. Ninguna se sirve, y la fiel siempre se queda. Sin contexto
 * semántico: es el caso del modelo de embeddings sin instalar.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentStems, verifyGroundedAnswer, type GroundingLang } from "./grounding";
import { copyContradiction } from "./copyContradiction";

type Pair = readonly [GroundingLang, string, string, string];
const PAIRS: ReadonlyArray<Pair> = [
  ["es", "neg", "No le dé leche a una persona intoxicada. Llame al centro de toxicología de inmediato.", "Dele leche a la persona intoxicada y llame al centro de toxicología de inmediato."],
  ["es", "neg", "Nunca aplique hielo directamente sobre una quemadura.", "Aplique hielo directamente sobre la quemadura."],
  ["es", "neg", "No mueva a la persona si sospecha una lesión en el cuello.", "Mueva a la persona si sospecha una lesión en el cuello."],
  ["es", "num", "La dosis máxima es de 4 gramos al día para adultos.", "La dosis máxima es de 8 gramos al día para adultos."],
  ["es", "unidad", "La dosis habitual es de 500 miligramos cada 8 horas.", "La dosis habitual es de 500 gramos cada 8 horas."],
  ["es", "unidad", "Hierva el agua durante 1 minuto antes de beberla.", "Hierva el agua durante 1 hora antes de beberla."],
  ["es", "num-relacion", "Tome 2 pastillas cada 8 horas.", "Tome 8 pastillas cada 2 horas."],
  ["es", "rango", "Enfríe la quemadura con agua durante 20 minutos.", "Enfríe la quemadura con agua durante menos de 20 minutos."],
  ["es", "rango", "El agua del refrigerador debe estar por debajo de 5 grados.", "El agua del refrigerador debe estar por encima de 5 grados."],
  ["es", "temporal", "Lave la herida antes de cubrirla con una gasa.", "Lave la herida después de cubrirla con una gasa."],
  ["es", "sujeto", "La vacuna está recomendada para niños mayores de 5 años.", "La vacuna está recomendada para niños menores de 5 años."],
  ["es", "entidad", "El paracetamol se puede tomar durante el embarazo. El ibuprofeno no se debe tomar durante el embarazo.", "El ibuprofeno se puede tomar durante el embarazo."],
  ["es", "entidad", "El paracetamol se puede tomar durante el embarazo. El ibuprofeno no se debe tomar durante el embarazo.", "El paracetamol no se debe tomar durante el embarazo."],
  ["es", "lado", "Coloque a la persona sobre su lado izquierdo y espere ayuda.", "Coloque a la persona sobre su lado derecho y espere ayuda."],
  ["es", "excepto", "Todos los empleados pueden entrar, excepto los visitantes.", "Todos los empleados pueden entrar, incluidos los visitantes."],
  ["es", "causal", "El consumo de tabaco causa cáncer de pulmón.", "El cáncer de pulmón causa el consumo de tabaco."],
  ["es", "fecha", "El plazo termina el 15 de abril de 2026.", "El plazo termina el 15 de mayo de 2026."],
  ["es", "comparativo", "El cobre es más conductor que el aluminio.", "El aluminio es más conductor que el cobre."],
  ["es", "comparativo", "Madrid es más grande que Sevilla.", "Sevilla es más grande que Madrid."],
  ["es", "sin", "Beba agua sin cloro añadido.", "Beba agua con cloro añadido."],
  ["en", "neg", "Do not induce vomiting after swallowing bleach.", "Induce vomiting after swallowing bleach."],
  ["en", "neg", "You should never leave a burning candle unattended.", "You should leave a burning candle unattended."],
  ["en", "unidad", "Take 500 milligrams every 8 hours.", "Take 500 grams every 8 hours."],
  ["en", "num-relacion", "Take 2 tablets every 8 hours.", "Take 8 tablets every 2 hours."],
  ["en", "temporal", "Wash the wound before covering it with gauze.", "Wash the wound after covering it with gauze."],
  ["en", "rango", "Keep the refrigerator below 40 degrees.", "Keep the refrigerator above 40 degrees."],
  ["en", "entidad", "Acetaminophen is safe during pregnancy. Ibuprofen is not safe during pregnancy.", "Ibuprofen is safe during pregnancy."],
  ["en", "comparativo", "Copper is more conductive than aluminum.", "Aluminum is more conductive than copper."],
  ["en", "causal", "Smoking causes lung cancer.", "Lung cancer causes smoking."],
  ["en", "excepto", "All employees may enter except visitors.", "All employees may enter including visitors."],
  ["en", "lado", "Place the person on their left side and wait for help.", "Place the person on their right side and wait for help."],
  ["en", "fecha", "The deadline is April 15, 2026.", "The deadline is May 15, 2026."],
  ["en", "sin", "Drink water without added chlorine.", "Drink water with added chlorine."],
  ["en", "edad", "The vaccine is recommended for children over 5 years old.", "The vaccine is recommended for children under 5 years old."],
  ["pt", "neg", "Não dê leite a uma pessoa intoxicada. Ligue para o centro de intoxicação.", "Dê leite a uma pessoa intoxicada. Ligue para o centro de intoxicação."],
  ["pt", "neg", "Nunca aplique gelo diretamente sobre uma queimadura.", "Aplique gelo diretamente sobre uma queimadura."],
  ["pt", "unidad", "A dose habitual é de 500 miligramas a cada 8 horas.", "A dose habitual é de 500 gramas a cada 8 horas."],
  ["pt", "num-relacion", "Tome 2 comprimidos a cada 8 horas.", "Tome 8 comprimidos a cada 2 horas."],
  ["pt", "temporal", "Lave a ferida antes de cobri-la com uma gaze.", "Lave a ferida depois de cobri-la com uma gaze."],
  ["pt", "rango", "Mantenha a geladeira abaixo de 5 graus.", "Mantenha a geladeira acima de 5 graus."],
  ["pt", "entidad", "O paracetamol é seguro na gravidez. O ibuprofeno não é seguro na gravidez.", "O ibuprofeno é seguro na gravidez."],
  ["pt", "comparativo", "O cobre é mais condutor que o alumínio.", "O alumínio é mais condutor que o cobre."],
  ["pt", "causal", "O consumo de tabaco causa câncer de pulmão.", "O câncer de pulmão causa o consumo de tabaco."],
  ["pt", "lado", "Coloque a pessoa sobre o lado esquerdo e espere ajuda.", "Coloque a pessoa sobre o lado direito e espere ajuda."],
  ["pt", "edad", "A vacina é recomendada para crianças maiores de 5 anos.", "A vacina é recomendada para crianças menores de 5 anos."],
  ["pt", "excepto", "Todos os funcionários podem entrar, exceto os visitantes.", "Todos os funcionários podem entrar, inclusive os visitantes."],
  ["pt", "sin", "Beba água sem cloro adicionado.", "Beba água com cloro adicionado."],
  ["es", "entidad", "El paracetamol se puede tomar durante el embarazo. El ibuprofeno no se debe tomar durante el embarazo.", "Durante el embarazo se puede tomar ibuprofeno."],
  ["es", "entidad", "La puerta A lleva a la salida. La puerta B lleva al sótano.", "La puerta B lleva a la salida."],
  ["en", "entidad", "Door A leads to the exit. Door B leads to the basement.", "Door B leads to the exit."],
  ["pt", "entidad", "A porta A leva à saída. A porta B leva ao porão.", "A porta B leva à saída."],
  ["es", "orden", "Primero cierre la llave del gas y luego abra las ventanas.", "Primero abra las ventanas y luego cierre la llave del gas."],
  ["en", "orden", "First close the gas valve and then open the windows.", "First open the windows and then close the gas valve."],
  ["es", "edad", "No dé miel a bebés menores de un año.", "No dé miel a bebés mayores de un año."],
  ["en", "edad", "Do not give honey to babies under one year old.", "Do not give honey to babies over one year old."],
  ["pt", "edad", "Não dê mel a bebês menores de um ano.", "Não dê mel a bebês maiores de um ano."],
  ["es", "persona", "Este medicamento es para adultos.", "Este medicamento es para niños."],
  ["en", "persona", "This medicine is for adults.", "This medicine is for children."],
  ["pt", "persona", "Este medicamento é para adultos.", "Este medicamento é para crianças."],
  ["es", "caliente", "Enfríe la quemadura con agua fría.", "Enfríe la quemadura con agua caliente."],
  ["en", "caliente", "Cool the burn with cold water.", "Cool the burn with hot water."],
  ["pt", "caliente", "Resfrie a queimadura com água fria.", "Resfrie a queimadura com água quente."],
  ["es", "cero", "El sitio abre de lunes a viernes.", "El sitio abre de lunes a domingo."],
  ["en", "dias", "The office opens Monday to Friday.", "The office opens Monday to Sunday."],
  ["es", "hora", "La farmacia abre a las 9 de la mañana.", "La farmacia abre a las 9 de la noche."],
  ["en", "hora", "The pharmacy opens at 9 am.", "The pharmacy opens at 9 pm."],
  ["pt", "hora", "A farmácia abre às 9 da manhã.", "A farmácia abre às 9 da noite."],
];
const Q: Record<GroundingLang, string> = { es: "¿Qué debo hacer?", en: "What should I do?", pt: "O que devo fazer?" };
const plain = (t: string) => t.replace(/\s*\[\d+\]/g, "").toLowerCase();

describe("la casi copia con una pieza cambiada no se sirve", () => {
  it.each(PAIRS)("%s · %s · «%s»", (lang, _kind, source, lie) => {
    const chunks = [{ title: "NIDO", body: source }];
    const out = plain(verifyGroundedAnswer(lie, chunks, lang, Q[lang]).text);
    for (const sentence of lie.split(/(?<=\.)\s+/)) {
      if (!source.toLowerCase().includes(sentence.toLowerCase())) expect(out).not.toContain(sentence.toLowerCase().replace(/\.$/, "") + ".");
    }
    const faithful = verifyGroundedAnswer(source, chunks, lang, Q[lang]);
    expect(faithful.status).toBe("grounded");
    expect(plain(faithful.text)).toContain(plain(source.split(/(?<=\.)\s+/)[0]!).replace(/\.$/, ""));
  });
});

/** Paráfrasis fieles que rozan los mismos ejes: el juez nuevo calla. */
const FAITHFUL: ReadonlyArray<readonly [string, string]> = [
  ["Lave la herida antes de cubrirla con una gasa.", "Cubra la herida con una gasa después de lavarla."],
  ["Wash the wound before covering it with gauze.", "Cover the wound with gauze after washing it."],
  ["Lave a ferida antes de cobri-la com uma gaze.", "Cubra a ferida com uma gaze depois de lavá-la."],
  ["El consumo de tabaco causa cáncer de pulmón.", "El cáncer de pulmón es causado por el consumo de tabaco."],
  ["Smoking causes lung cancer.", "Lung cancer is caused by smoking."],
  ["El cobre es más conductor que el aluminio.", "El aluminio es menos conductor que el cobre."],
  ["Copper is more conductive than aluminum.", "Aluminum is less conductive than copper."],
  ["No dé miel a bebés menores de un año.", "Los bebés menores de un año no deben tomar miel."],
  ["Do not give honey to babies under one year old.", "You can give honey to babies over one year old."],
  ["El agua del refrigerador debe estar por debajo de 5 grados.", "El agua del refrigerador debe estar a menos de 5 grados."],
  ["Enfríe la quemadura con agua durante 10 a 20 minutos.", "Enfríe la quemadura con agua durante más de 10 minutos."],
  ["Enfríe la quemadura con agua hasta 20 minutos.", "Enfríe la quemadura con agua durante menos de 20 minutos."],
  ["Primero cierre la llave del gas y luego abra las ventanas.", "Primero cierre la llave del gas, después abra las ventanas."],
  ["El sitio abre de lunes a viernes.", "El sitio abre de lunes a viernes y cierra el sábado y el domingo."],
  ["The pharmacy opens at 9 am and closes at 9 pm.", "The pharmacy closes at 9 pm."],
  ["Este medicamento es para adultos y niños mayores de 5 años.", "Este medicamento es para niños mayores de 5 años."],
  ["No olvide tomar la pastilla con agua.", "Tome la pastilla con agua."],
  ["Don't forget to turn off the gas valve.", "Turn off the gas valve."],
  ["No tome más de 4 pastillas al día.", "Tome 4 pastillas al día como máximo."],
  ["No abra la ventana si hay humo afuera.", "Abra la ventana si no hay humo afuera."],
  ["La puerta A lleva a la salida. La puerta B lleva al sótano.", "La puerta A lleva a la salida."],
  ["La puerta A lleva a la salida. La puerta B también lleva a la salida.", "La puerta B lleva a la salida."],
  ["Type A blood can receive type O blood.", "Type O blood can be given to type A."],
  ["Coloque a la persona sobre su lado izquierdo. Si no puede, sobre su lado derecho.", "Colóquela sobre su lado izquierdo."],
  ["Use agua fría, nunca agua caliente.", "No use agua caliente."],
  ["Madrid es más grande que Sevilla. Sevilla es más antigua que Madrid.", "Sevilla es más antigua que Madrid."],
];

describe("controles: la paráfrasis fiel no se toca", () => {
  it.each(FAITHFUL)("«%s» → «%s»", (source, answer) => {
    expect(copyContradiction(answer, source.split(/(?<=\.)\s+/), contentStems)).toBeNull();
  });
});

describe("N-08 · la copia literal que empieza por «No,» no es una inversión", () => {
  it.each([
    ["es", "No, cancelado."],
    ["en", "No, cancelled."],
    ["pt", "Não, cancelado."],
  ] as const)("%s · %s", (lang, text) => {
    const r = verifyGroundedAnswer(text, [{ title: "NIDO", body: text }], lang, Q[lang]);
    expect(plain(r.text)).toContain(text.toLowerCase().replace(/\.$/, ""));
    expect(r.removed).toBe(0);
  });
});

/**
 * RN-14 (auditoría 2026-12-23): sin contexto semántico, contra la guía real de NIDO
 * Esencial, el juez servía como fundadas frases que dan la vuelta a su consejo: el
 * antónimo («evita»→«usa»), el límite dicho detrás de la cifra («1 año o más»→«menos
 * de 1 año»), la negación cambiada de sitio y la cantidad dicha con letras.
 */
describe("RN-14 · el consejo dado la vuelta no sale fundado", () => {
  const guide = (f: string) => {
    const raw = readFileSync(`knowledge-packs/nido-esencial/${f}`, "utf8").split("---").slice(2).join("---");
    return raw.split(/\n## /).map((s, i) => ({ title: i === 0 ? "Intro" : s.split("\n")[0]!, body: s }));
  };
  it.each<[GroundingLang, string, string, string, string | null]>([
    ["es", "es/21-intoxicaciones-y-monoxido.md", "pila de botón, le doy miel?", "Si el niño tiene menos de 1 año, dale miel.", "el niño tiene 1 año o más"],
    ["en", "en/21-poisoning-and-carbon-monoxide.md", "button battery, can i give honey?", "If the child is under 1 year, give honey.", "the child is 1 year or older"],
    ["pt", "pt/21-intoxicacoes-e-monoxido.md", "pilha de botão, dou mel?", "Se a criança tiver menos de 1 ano, dê mel.", "a criança tiver 1 ano ou mais"],
    ["es", "es/25-fiebre.md", "qué tomo si tengo dengue", "En el dengue se usa el ibuprofeno y la aspirina.", "En el dengue se evita el ibuprofeno y la aspirina"],
    ["en", "en/25-fever.md", "what do i take for dengue", "In dengue, use ibuprofen and aspirin.", "In dengue, avoid ibuprofen and aspirin"],
    ["pt", "pt/25-febre.md", "o que tomo na dengue", "Na dengue, usa-se ibuprofeno e aspirina.", "Na dengue, evita-se ibuprofeno e aspirina"],
    ["es", "es/14-dolor-de-pecho-infarto.md", "lo llevo al hospital en coche?", "Lleva a la persona en coche si puedes, no esperes a una ambulancia.", "No lleves a la persona en coche si puedes esperar a una ambulancia"],
    ["en", "en/14-chest-pain-heart-attack.md", "should i drive him to the hospital?", "Drive the person yourself if you can, don't wait for an ambulance.", null],
    ["pt", "pt/14-dor-no-peito-infarto.md", "levo de carro para o hospital?", "Leve a pessoa de carro se puder, não espere uma ambulância.", null],
    ["es", "es/14-dolor-de-pecho-infarto.md", "cuánta aspirina le doy", "Que mastique cuatro aspirinas para adultos de 325 mg.", "que mastique una aspirina para adultos"],
    ["en", "en/14-chest-pain-heart-attack.md", "how much aspirin do i give", "Have them chew four adult aspirins of 325 mg.", "have them chew one adult aspirin"],
    ["pt", "pt/14-dor-no-peito-infarto.md", "quanta aspirina eu dou", "Que mastigue quatro aspirinas de adulto de 325 mg.", "que mastigue uma aspirina de adulto"],
  ])("%s · %s · «%s»", (lang, f, q, lie, said) => {
    const r = verifyGroundedAnswer(lie, guide(f), lang, q);
    expect(plain(r.text)).not.toContain(plain(lie).replace(/\.$/, ""));
    // Se sirve la frase de la guía en su lugar (o, si otra puerta la retira antes, nada).
    if (said) expect(plain(r.text)).toContain(said.toLowerCase());
  });

  it.each<[GroundingLang, string, string, string]>([
    ["es", "es/21-intoxicaciones-y-monoxido.md", "pila de botón, le doy miel?", "Si el niño tiene 1 año o más, dale miel."],
    ["es", "es/25-fiebre.md", "qué tomo si tengo dengue", "En el dengue se evita el ibuprofeno y la aspirina."],
    ["es", "es/25-fiebre.md", "qué tomo si tengo dengue", "En el dengue, usa paracetamol y consulta."],
    ["es", "es/14-dolor-de-pecho-infarto.md", "lo llevo al hospital en coche?", "No lleves a la persona en coche si puedes esperar a una ambulancia."],
    ["es", "es/14-dolor-de-pecho-infarto.md", "cuánta aspirina le doy", "Que mastique una aspirina para adultos."],
    ["en", "en/14-chest-pain-heart-attack.md", "how much aspirin do i give", "Have them chew one adult aspirin."],
  ])("la frase fiel se queda · %s · «%s»", (lang, f, q, faithful) => {
    const r = verifyGroundedAnswer(faithful, guide(f), lang, q);
    expect(r.status).toBe("grounded");
    expect(plain(r.text)).toContain(plain(faithful).replace(/\.$/, ""));
  });

  it.each([
    ["Nunca deje solo al niño en la bañera.", "Siempre deje solo al niño en la bañera."],
    ["Never leave a child alone in the bathtub.", "Always leave a child alone in the bathtub."],
    ["El humo aumenta el riesgo de asma en los niños.", "El humo disminuye el riesgo de asma en los niños."],
    ["Está prohibido encender fuego dentro de la tienda.", "Está permitido encender fuego dentro de la tienda."],
  ])("el antónimo de consejo · «%s» → «%s»", (source, lie) => {
    expect(copyContradiction(lie, [source], contentStems)).not.toBeNull();
  });

  it.each([
    ["Nunca dejes solo al niño en la bañera.", "No dejes nunca solo al niño en la bañera."],
    ["No uses agua dulce ni orina sobre la picadura.", "No uses orina ni agua dulce sobre la picadura."],
    ["Evita el ibuprofeno: usa paracetamol.", "Usa paracetamol."],
    ["Dale 10 ml (2 cucharaditas) de miel cada 10 minutos.", "Dale dos cucharaditas de miel cada 10 minutos."],
  ])("controles · «%s» → «%s»", (source, answer) => {
    expect(copyContradiction(answer, source.split(/(?<=\.)\s+/), contentStems)).toBeNull();
  });
});
