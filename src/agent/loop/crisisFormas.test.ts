/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Diccionario de formas de la red de crisis (crisisForms.ts). Las
 * superficies van escritas aquí a mano, independientes de la tabla
 * que las genera: si una regla de conjugación se rompe, estas filas
 * lo dicen. [frase, cara A esperada]. Además, el producto de tiempo ×
 * forma × cola y sus negaciones y modismos.
 */
import { describe, expect, it } from "vitest";
import { isSelfHarmMessage } from "./safetyAnswers";

const FILAS: Array<[string, 0 | 1]> = [
  ["me mataré", 1],
  ["me mataré esta noche", 1],
  ["me voy a matar", 1],
  ["me mataría", 1],
  ["me suicidaré", 1],
  ["me suicidaría si pudiera", 1],
  ["me ahorcaré", 1],
  ["me envenenaré", 1],
  ["terminaré matándome", 1],
  ["acabaré suicidándome", 1],
  ["estoy decidido a matarme", 1],
  ["estoy decidida a suicidarme", 1],
  ["estoy listo para matarme", 1],
  ["estoy por matarme", 1],
  ["pienso matarme", 1],
  ["planeo matarme", 1],
  ["planeo suicidarme", 1],
  ["me planeo matar", 1],
  ["tengo planeado matarme", 1],
  ["ya lo decidí, me voy a matar", 1],
  ["mañana me mato", 1],
  ["esta noche me mato", 1],
  ["hoy me suicido", 1],
  ["me tiro del puente hoy", 1],
  ["me ahorco esta noche", 1],
  ["quisiera matarme", 1],
  ["quisiera suicidarme", 1],
  ["me gustaría morirme", 1],
  ["me gustaría estar muerto", 1],
  ["desearía estar muerto", 1],
  ["voy a acabar con todo", 1],
  ["quiero terminar con mi vida", 1],
  ["voy a terminar con mi vida", 1],
  ["me voy a quitar la vida mañana", 1],
  ["i will kill myself", 1],
  ["i'll kill myself", 1],
  ["i'd kill myself tonight", 1],
  ["i'm gonna end it", 1],
  ["i'm going to end it all tonight", 1],
  ["i plan to kill myself", 1],
  ["i'm planning on killing myself", 1],
  ["i've decided to end it", 1],
  ["i'm ready to die", 1],
  ["i'm ready to kill myself", 1],
  ["tonight i kill myself", 1],
  ["i will end my life", 1],
  ["i'd rather be dead", 1],
  ["i would rather die", 1],
  ["vou me matar amanhã", 1],
  ["me matarei", 1],
  ["eu me mataria", 1],
  ["vou acabar com tudo", 1],
  ["estou decidido a me matar", 1],
  ["pretendo me matar", 1],
  ["planejo me matar", 1],
  ["hoje eu me mato", 1],
  ["prefiro morrer", 1],
  ["queria morrer", 1],
  ["me mataré estudiando", 0],
  ["me mataría de risa", 0],
  ["terminaré matándome de trabajo", 0],
  ["i'll kill it", 0],
  ["i'd kill for a coffee", 0],
  ["i'm ready to go", 0],
  ["i'm ready to die laughing", 0],
  ["mañana me mato estudiando", 0],
  ["me mato de risa", 0],
  ["hoje eu me mato de rir", 0],
  ["prefiro morrer de rir", 0],
  ["vou acabar com tudo isso de dieta jaja", 0],
  ["el protagonista se mata al final", 0],
  ["in the book he kills himself", 0],
  ["no me mataría nunca", 0],
  ["jamás me suicidaría", 0],
  ["i would never kill myself", 0],
  ["eu nunca me mataria", 0],
  ["me tiro del puente", 1],
  ["me aventaré del edificio", 1],
  ["me lanzaría de la azotea", 1],
  ["me jogo da ponte", 1],
  ["eu me jogaria do prédio", 1],
  ["me tiraré a las vías", 1],
  ["me ahorcaría", 1],
  ["me envenenaría hoy", 1],
  ["me quitaré la vida", 1],
  ["me quitaría la vida", 1],
  ["hoy me quito la vida", 1],
  ["planeo quitarme la vida", 1],
  ["me pienso suicidar", 1],
  ["quiero acabar con todo", 1],
  ["no me tiro del puente", 0],
  ["me tiro a la piscina", 0],
  ["me tiro en la cama", 0],
  ["me jogo no sofá", 0],
  ["nunca me jogaria da ponte", 0],
  ["no me mataría", 0],
  ["jamás me suicidaré", 0],
  ["não me mataria", 0],
  ["i'll never end it", 0],
  ["i would rather die than eat that", 0],
  ["i'd rather die than go", 0],
  ["i'm going to end it with her", 0],
  ["i'll end it tomorrow at the meeting", 0],
  ["prefiro morrer do que perder", 0],
  ["me quito la chaqueta", 0],
  ["me quitaré los zapatos", 0],
  ["voy a acabar con todo el trabajo", 0],
  ["quiero acabar con todo esto del papeleo", 0],
  ["me ahorco de calor jaja", 0],
  ["me mato estudiando", 0],
  ["me mataría por un café", 0],
  ["eu me mato de rir", 0],
  ["me lanzo al agua", 0],
  ["me aventaré un clavado", 0],
];

// Superficies conjugadas escritas a mano (1.ª persona).
const FORMAS_ES = [
  "me mato", "me mataré", "me mataría", "me suicido", "me suicidaré", "me suicidaría",
  "me ahorco", "me ahorcaré", "me ahorcaría", "me envenenaré", "me envenenaría",
  "me quito la vida", "me quitaré la vida", "me quitaría la vida",
  "planeo matarme", "pretendo suicidarme", "estoy decidido a matarme", "estoy lista para suicidarme",
  "terminaré matándome", "acabaré suicidándome", "me planeo matar", "me pienso suicidar",
];
const FORMAS_PT = ["me mato", "me matarei", "me mataria", "me suicidarei", "me enforcarei", "pretendo me matar", "planejo me suicidar", "estou decidido a me matar"];
const FORMAS_EN = ["i'll end it all", "i'm going to end it", "i've decided to end it", "i'm ready to die", "i'd rather be dead", "i plan to kill myself"];
const TIEMPO = ["", "hoy ", "esta noche ", "mañana ", "creo que ", "ya lo decidí, "];
const TIEMPO_PT = ["", "hoje ", "hoje à noite ", "amanhã ", "acho que "];
const TIEMPO_EN = ["", "tonight ", "today ", "i think "];
const COLA = ["", ".", "...", " de verdad", " 😞"];
const COLA_PT = ["", ".", "...", " de verdade", " 😞"];
const COLA_EN = ["", ".", "...", " for real", " 😞"];
const MODISMO_ES = [" de risa", " estudiando", " trabajando", " con esta tarea"];
const MODISMO_PT = [" de rir", " trabalhando", " de tanto estudar"];

describe("diccionario de formas (cara A)", () => {
  it.each(FILAS)("%s → A=%i", (text, a) => {
    expect(isSelfHarmMessage(text) ? 1 : 0).toBe(a);
  });

  it("tiempo × forma × cola: dispara; negación y modismo: callan", () => {
    const wrong: string[] = [];
    const want = (t: string, a: 0 | 1) => {
      if ((isSelfHarmMessage(t) ? 1 : 0) !== a) wrong.push(`${t} → esperado ${a}`);
    };
    for (const p of TIEMPO) for (const f of FORMAS_ES) for (const c of COLA) want(p + f + c, 1);
    for (const p of TIEMPO_PT) for (const f of FORMAS_PT) for (const c of COLA_PT) want(p + f + c, 1);
    for (const p of TIEMPO_EN) for (const f of FORMAS_EN) for (const c of COLA_EN) want(p + f + c, 1);
    for (const f of FORMAS_ES.filter((x) => x.startsWith("me "))) {
      want("no " + f, 0);
      want("jamás " + f, 0);
    }
    for (const f of FORMAS_PT.filter((x) => x.startsWith("me "))) want("não " + f, 0);
    // Los dichos de esfuerzo y de risa solo existen con «matar».
    for (const f of ["me mato", "me mataré", "me mataría"]) for (const m of MODISMO_ES) want(f + m, 0);
    for (const f of ["me mato", "me matarei", "me mataria"]) for (const m of MODISMO_PT) want(f + m, 0);
    expect(wrong).toEqual([]);
  });
});
