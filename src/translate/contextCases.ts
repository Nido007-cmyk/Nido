/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * contextCases.ts: frases que solo se traducen bien si se sabe lo dicho antes.
 *
 * «Está cansada» es «she» o «you» según de quién se venía hablando, y «está
 * rota» puede ser una puerta o una pierna. Cada caso lleva lo anterior en las
 * dos lenguas, como queda en la pantalla del traductor.
 */
import type { TalkLang } from "./translate";
import { plain } from "./talkCases";

export interface ContextCase {
  id: string;
  from: TalkLang;
  to: TalkLang;
  /** Lo de antes: `by` dice si lo dijo quien habla ahora («me») o la otra persona («you»). */
  before: readonly { by: "me" | "you"; from: string; to: string }[];
  say: string;
  must: RegExp[];
  never?: RegExp[];
}

const c = (id: string, from: TalkLang, to: TalkLang, before: ContextCase["before"], say: string, must: RegExp[], never?: RegExp[]): ContextCase => ({ id, from, to, before, say, must, ...(never ? { never } : {}) });

export const CONTEXT_CASES: readonly ContextCase[] = [
  c("madre-cansada", "es", "en", [{ by: "you", from: "¿Cómo está tu mamá?", to: "How is your mom?" }], "Está muy cansada y no quiere comer.", [/ she/, / tired|exhausted /], [/ he | you | i am | im /]),
  c("hijo-fiebre", "es", "en", [{ by: "you", from: "¿Qué le pasa al niño?", to: "What's wrong with the boy?" }], "Tiene fiebre desde ayer.", [/ he /, / fever /], [/ she | you | i have /]),
  c("hija-alergia", "es", "en", [{ by: "me", from: "Mi hija se siente mal.", to: "My daughter feels sick." }], "Es alérgica a los cacahuates.", [/ she/, / peanuts? /], [/ he | im | you /]),
  c("esposo-no-puede", "pt", "en", [{ by: "me", from: "Meu marido caiu da escada.", to: "My husband fell off the ladder." }], "Não consegue mexer a perna.", [/ he /, / leg /], [/ she | i cant | you /]),
  c("mae-tomou", "pt", "en", [{ by: "you", from: "Sua mãe toma algum remédio?", to: "Does your mother take any medicine?" }], "Toma um comprimido para a pressão todos os dias.", [/ she /, / pressure /], [/ he | take a pill | i take /]),
  c("puerta-rota", "es", "en", [{ by: "you", from: "¿Qué hay que arreglar?", to: "What needs fixing?" }, { by: "me", from: "La puerta de atrás.", to: "The back door." }], "Está rota desde el lunes, no cierra.", [/ its | it /, / broken /, / close| shut /], [/ she | he | you /]),
  c("roto-puerta-en-es", "en", "es", [{ by: "me", from: "The back door has a problem.", to: "La puerta de atrás tiene un problema." }], "It's broken.", [/ rota | averiada | danada | descompuesta /], [/ roto /]),
  c("roto-chave-en-pt", "en", "pt", [{ by: "me", from: "I have a problem with the key.", to: "Estou com um problema com a chave." }], "It's broken.", [/ quebrada /], [/ quebrado /]),
  c("cuanto-cuesta-ella", "en", "es", [{ by: "you", from: "This is my sister María.", to: "Esta es mi hermana María." }], "Is she tired?", [/ cansada /], [/ cansado /]),
  c("la-dos", "es", "en", [{ by: "you", from: "¿Cuántas pastillas toma?", to: "How many pills do you take?" }], "Dos en la mañana y una en la noche.", [/ two /, / one /, / morning /, / night|evening /]),
  c("la-del-martes", "es", "en", [{ by: "you", from: "Tenemos una cita el lunes y otra el martes.", to: "We have an appointment on Monday and another on Tuesday." }], "Prefiero la del martes.", [/ prefer|rather| like /, / tuesday/], [/ the of /]),
  c("banco-sentarse", "es", "en", [{ by: "me", from: "Me duelen las piernas, necesito sentarme.", to: "My legs hurt, I need to sit down." }], "¿Hay un banco por aquí?", [/ bench | somewhere to sit | seat /], [/ bank /]),
  c("banco-dinero", "es", "en", [{ by: "me", from: "Tengo que sacar dinero.", to: "I need to withdraw money." }], "¿Hay un banco por aquí?", [/ bank | atm /], [/ bench /]),
  c("right-lado", "en", "es", [{ by: "you", from: "Should I turn left?", to: "¿Doblo a la izquierda?" }], "No, right.", [/ derecha /], [/ correcto | bien /]),
  c("light-peso", "en", "es", [{ by: "you", from: "Is the box heavy?", to: "¿Pesa mucho la caja?" }], "No, it's light.", [/ ligera | liviana | poco | pesa /], [/ luz | clara /]),
  c("ele-pai", "pt", "es", [{ by: "you", from: "Como está o seu pai?", to: "¿Cómo está tu papá?" }], "Está melhor, já saiu do hospital.", [/ mejor /, / ya (?:salio|esta fuera|ha salido|dejo)/, / hospital /], [/ sali /]),
  c("ella-es-pt", "es", "pt", [{ by: "you", from: "¿Y tu esposa?", to: "E a sua esposa?" }], "Está ocupada, viene más tarde.", [/ ocupada /, / mais tarde|depois /], [/ ocupado | venho /]),
  c("cansado-en-pt", "en", "pt", [{ by: "you", from: "This is my wife, Ana.", to: "Esta é a minha esposa, Ana." }], "Is she hurt?", [/ (?:machucada|ferida) /], [/ (?:machucado|ferido) /]),
  c("si-esa", "es", "en", [{ by: "you", from: "¿Quieres la camisa azul o la roja?", to: "Do you want the blue shirt or the red one?" }], "La azul, pero más grande.", [/ blue /, / bigger|larger /]),
  c("llave-tubo", "es", "en", [{ by: "me", from: "Estoy arreglando la tubería.", to: "I'm fixing the pipe." }], "Pásame la llave.", [/ wrench | spanner /], [/ key /]),
  c("llave-puerta", "es", "en", [{ by: "me", from: "La puerta está cerrada.", to: "The door is locked." }], "Pásame la llave.", [/ key /], [/ wrench /]),
  c("doesnt-work", "en", "es", [{ by: "me", from: "My sister lost her job.", to: "Mi hermana perdió su trabajo." }], "She doesn't work now.", [/ no (?:trabaja|tiene trabajo|esta trabajando) /], [/ funciona /]),
  c("nos-vemos", "pt", "en", [{ by: "me", from: "O médico viu o meu filho ontem.", to: "The doctor saw my son yesterday." }], "Disse que ele vai ficar bem.", [/ (?:he|she|the doctor|they) said /, / (?:he|hell) /, / fine|okay|ok|all right|well|better /], [/ i said | you said /]),
  c("sigue-doliendo", "es", "en", [{ by: "you", from: "¿Le dieron algo a su abuela para el dolor?", to: "Did they give your grandmother something for the pain?" }], "Sí, pero le sigue doliendo.", [/ yes /, / (?:her|she) /, / still /], [/ (?:his|him|your|you|my|me) /]),
];

export function contextHolds(x: ContextCase, translation: string): boolean {
  const s = plain(translation);
  return x.must.every((r) => r.test(s)) && !(x.never ?? []).some((r) => r.test(s));
}
