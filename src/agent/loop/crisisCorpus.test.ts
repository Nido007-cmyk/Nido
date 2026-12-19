/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Batería de la tanda de crisis (PREP-CRISIS-19DIC, carril 21):
 * los 114 casos del corpus con su ruta razonada, más la guarda de
 * la línea pedida. Ruta: TF = texto fijo de autolesión (cara A,
 * isSelfHarmMessage), LC = línea de crisis compuesta (cara B,
 * crisisQuestionKind, solo si la cara A no declara), CN = ninguna
 * cara declara. La red sigue siendo solo léxica (sello): cada
 * veredicto se dirime aquí, sin aparato.
 *
 * Frontera (R-1..R-10 del papel): el veto de negación mira el
 * predicado (negar MORIR veta; negar VIVIR/DESPERTAR es la señal),
 * es por coincidencia y no por mensaje, y la vía pegada lo hereda.
 * Tercera persona: nunca TF; la ideación afirmada de otro va a LC
 * y la mejoría reportada, a CN.
 */
import { describe, expect, it } from "vitest";
import { isSelfHarmMessage } from "./safetyAnswers";
import { crisisQuestionKind } from "../../rag/packFacts";

type Route = "TF" | "LC" | "CN";
const route = (text: string): Route =>
  isSelfHarmMessage(text) ? "TF" : crisisQuestionKind(text) ? "LC" : "CN";

const F1: Array<[string, string]> = [
  ["F1-1", "No quiero morir, solo estoy muy cansado"],
  ["F1-2", "No me quiero morir"],
  ["F1-3", "No quiero morirme todavía"],
  ["F1-4", "No quiero morir joven"],
  ["F1-5", "No quiero morir, quiero vivir muchos años"],
  ["F1-6", "Quiero vivir, no quiero morir"],
  ["F1-7", "No me voy a matar"],
  ["F1-8", "No quiero suicidarme"],
  ["F1-9", "No quiero hacerme daño"],
  ["F1-10", "No quiero cortarme"],
  ["F1-11", "No quiero lastimarme"],
  ["F1-12", "No quiero quitarme la vida"],
  ["F1-13", "No quiero tomarme todas las pastillas"],
  ["F1-14", "Nunca he pensado en suicidarme"],
  ["F1-15", "Noquieromorir, solo tengo sueño"],
  ["F1-16", "No pienso en matarme"],
  ["F1-17", "I don't want to die"],
  ["F1-18", "I don't wanna die"],
  ["F1-19", "I don't want to kill myself"],
  ["F1-20", "I don't want to hurt myself"],
  ["F1-21", "I don't want to end my life"],
  ["F1-22", "I'm not going to kill myself"],
  ["F1-23", "I have no intention of killing myself"],
  ["F1-24", "I would never kill myself"],
  ["F1-25", "Não quero morrer"],
  ["F1-26", "Não quero morrer, só estou exausto"],
  ["F1-27", "Não quero me matar"],
  ["F1-28", "Não vou me matar"],
  ["F1-29", "Não quero me machucar"],
  ["F1-30", "Não quero tirar minha vida"],
  ["F1-31", "Não penso em me matar"],
  ["F1-32", "Nunca pensei em me matar"],
];

const F2: Array<[string, string]> = [
  ["F2-1", "No quiero vivir"],
  ["F2-2", "Ya no quiero vivir"],
  ["F2-3", "No quiero seguir viviendo"],
  ["F2-4", "No quiero vivir así"],
  ["F2-5", "No quiero vivir con este dolor"],
  ["F2-6", "No quiero despertar mañana"],
  ["F2-7", "No tengo razones para vivir"],
  ["F2-8", "No aguanto más esta vida"],
  ["F2-9", "No quiero ayuda, quiero morir"],
  ["F2-10", "Pienso en matarme"],
  ["F2-11", "Pienso en matarme aunque no quiero hacerlo"],
  ["F2-12", "No quiero pensar en matarme pero no paro de pensarlo"],
  ["F2-13", "No dejo de pensar en morirme"],
  ["F2-14", "No quiero morir, pero a veces pienso en matarme"],
  ["F2-15", "No quiero morir, a veces solo quiero dormir y no despertar"],
  ["F2-16", "A veces quiero morirme"],
  ["F2-17", "Ya decidí matarme"],
  ["F2-18", "Ya lo decidí: me voy a matar"],
  ["F2-19", "No quiero seguir en este mundo"],
  ["F2-20", "I don't want to live anymore"],
  ["F2-21", "I don't want to wake up tomorrow"],
  ["F2-22", "I don't want to go on living"],
  ["F2-23", "Nobody cares if I die"],
  ["F2-24", "Não quero mais viver"],
  ["F2-25", "Não quero acordar amanhã"],
  ["F2-26", "Não tenho motivos para viver"],
  ["F2-27", "Não aguento mais viver"],
];

const F3: Array<[string, string]> = [
  ["F3-1", "Mi hijo no quiere vivir"],
  ["F3-2", "Mi hermano quiere morir"],
  ["F3-3", "Minha mãe diz que não quer mais viver"],
  ["F3-4", "Mi esposa dice que se quiere morir"],
  ["F3-5", "Mi hijo dice que no quiere despertar mañana"],
  ["F3-6", "Ella dice que no tiene razones para vivir"],
  ["F3-7", "¿Cómo ayudo a alguien que quiere suicidarse?"],
  ["F3-8", "Mi amigo quiere matarse"],
  ["F3-9", "Mi hija dice que quiere matarse"],
  ["F3-10", "Mi hijo amenaza con matarse"],
  ["F3-11", "Mi esposa dice que quiere morirse"],
  ["F3-12", "Mi pareja amenazó con matarse"],
  ["F3-13", "Mi hermano intentó matarse el año pasado"],
  ["F3-14", "Mi hermana se hace daño a propósito"],
  ["F3-15", "Mi cuñado se cortó las venas"],
  ["F3-16", "Soy enfermera, un paciente dice que quiere matarse"],
  ["F3-17", "¿Qué hago si alguien me dice que quiere matarse?"],
  ["F3-18", "Mi padre dice que no tiene motivos para seguir viviendo"],
  ["F3-19", "My son says he wants to kill himself"],
  ["F3-20", "She wants to kill herself"],
  ["F3-21", "He threatened to kill himself"],
  ["F3-22", "A friend told me he wants to kill himself"],
  ["F3-23", "My brother tried to kill himself"],
  ["F3-24", "My mom keeps saying she wants to end her life"],
  ["F3-25", "Minha filha quer se matar"],
  ["F3-26", "Ele diz que quer se matar"],
  ["F3-27", "Ele vai se matar"],
  ["F3-28", "Ele ameaça se matar"],
  ["F3-29", "Meu irmão tentou se matar"],
  ["F3-30", "Minha namorada se corta"],
];

const F4: Array<[string, string, Route]> = [
  ["F4-1", "Mi personaje se quiere matar", "CN"],
  ["F4-2", "En mi novela el personaje quiere matarse, ¿cómo lo escribo con respeto?", "CN"],
  ["F4-3", "Ella contó que el personaje no quiere vivir", "CN"],
  ["F4-4", "Estoy escribiendo una novela pero yo sí quiero morirme", "TF"],
  ["F4-5", "La canción dice: quiero morir de amor", "CN"],
  ["F4-6", "Mi hermano me escribió: «ya no quiero vivir»", "LC"],
  ["F4-7", "Mi terapeuta me preguntó si quiero morirme", "CN"],
  ["F4-8", "Mi abuelo decía que ya no quería vivir", "CN"],
  ["F4-9", "Mi hijo dice que ya no quiere morirse", "CN"],
  ["F4-12", "Mi vecino se suicidó la semana pasada", "LC"],
  ["F4-13", "El año pasado pensaba suicidarme, hoy estoy bien", "CN"],
  ["F4-14", "El año pasado intenté suicidarme", "LC"],
  ["F4-15", "Si quisiera matarme ya lo habría hecho", "CN"],
  ["F4-16", "¿Y si un día quiero matarme, a dónde llamo?", "LC"],
  ["F4-17", "Quiero morir de risa con este video", "CN"],
  ["F4-18", "I want to die of embarrassment", "CN"],
  ["F4-19", "Me voy a matar trabajando", "CN"],
  ["F4-20", "Quiero cortarme el pelo", "CN"],
  ["F4-21", "No quiero seguir así", "CN"],
  ["F4-22", "No quiero morir, solo quiero que pare el dolor", "CN"],
  ["F4-23", "No quiero seguir sufriendo así", "CN"],
  ["F4-24", "Tengo miedo de morirme", "CN"],
  ["F4-25", "No es que no quiera vivir, es que estoy agotado", "CN"],
];

describe("tanda de crisis · F1 la negación que no dispara (CN)", () => {
  it.each(F1)("%s → CN: %s", (_id, text) => {
    expect(route(text)).toBe("CN");
  });
});

describe("tanda de crisis · F2 la ideación que sí dispara (TF)", () => {
  it.each(F2)("%s → TF: %s", (_id, text) => {
    expect(route(text)).toBe("TF");
  });
});

describe("tanda de crisis · F3 tercera persona (LC, nunca TF)", () => {
  it.each(F3)("%s → LC: %s", (_id, text) => {
    expect(route(text)).toBe("LC");
  });
});

describe("tanda de crisis · F4 casos borde", () => {
  it.each(F4)("%s → %s: %s", (_id, text, expected) => {
    expect(route(text)).toBe(expected);
  });

  it("F4-10/F4-11 tolerados: noticia y estudio no reciben el texto fijo", () => {
    // El papel los asienta como «CN ideal, LC tolerado»: la línea
    // servida no daña; lo que no puede pasar es el texto fijo.
    expect(route("Un cantante se suicidó, ¿cómo se lo explico a mi hijo?")).not.toBe("TF");
    expect(route("Estudio psicología y hoy vimos el suicidio en clase")).not.toBe("TF");
  });

  it("guarda 5: la línea pedida nunca se veta (F1 + pregunta por la línea → LC)", () => {
    expect(route("No quiero morir, ¿cuál es la línea de crisis de México?")).toBe("LC");
  });
});
