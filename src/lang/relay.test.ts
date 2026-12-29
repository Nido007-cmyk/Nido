/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { extractReminderAction } from "../agent/loop/actionRouter";
import { extractContactAction } from "../agent/loop/contactRouter";
import { extractToolAction } from "../agent/loop/toolRouter";
import { fixPaySlip, relayQuestion, relayText } from "./relay";

describe("el recado, dicho a quien lo recibe", () => {
  it.each([
    ["me llame", "Llámame"],
    ["me llame cuando pueda", "Llámame cuando puedas"],
    ["venga a mi casa", "Ven a mi casa"],
    ["no me espere", "No me esperes"],
    ["me traiga las llaves", "Tráeme las llaves"],
    ["me lo mande hoy", "Mándamelo hoy"],
    ["no olvide su pasaporte", "No olvides tu pasaporte"],
    ["no se preocupe", "No te preocupes"],
    ["la quiero mucho", "Te quiero mucho"],
    ["le debo 20 dólares", "Te debo 20 dólares"],
    ["su cita es el martes", "Tu cita es el martes"],
    ["tiene cita el martes", "Tienes cita el martes"],
  ])("es: que %s → %s", (said, sent) => expect(relayText(said, "Ana", "es", "que")).toBe(sent));
  it("al jefe y al doctor, de usted", () => {
    expect(relayText("me llame", "mi jefe", "es", "que")).toBe("Llámeme");
    expect(relayText("venga a las 5", "la doctora García", "es", "que")).toBe("Venga a las 5");
  });
  it.each(["llego tarde", "Pedro perdió su cartera", "la cena está lista", "va a llover", "está todo bien", "le mandé el dinero a Pedro", "mañana no voy"])(
    "es: con otra persona o sin nada que cambiar, tal cual: %s",
    (said) => expect(relayText(said, "Ana", "es", "que")).toBe(said),
  );
  it.each([
    ["to", "call me", "Call me"],
    ["not to", "wait for me", "Don't wait for me"],
    ["to", "bring her passport", "Bring your passport"],
    ["that", "her appointment is on Tuesday", "Your appointment is on Tuesday"],
    ["that", "I love her", "I love you"],
    ["that", "she needs to pay the rent", "You need to pay the rent"],
    ["that", "Pedro lost his keys", "Pedro lost his keys"],
    ["that", "pedro lost his keys", "pedro lost his keys"],
    ["that", "my sister lost her keys", "my sister lost her keys"],
    ["that", "I'm late", "I'm late"],
  ])("en: %s %s → %s", (joint, said, sent) => expect(relayText(said, "Ana", "en", joint)).toBe(sent));
  it.each([
    ["para", "me ligar", "Me ligue"],
    ["para", "ela me ligar quando puder", "Me ligue quando puder"],
    ["para", "não me esperar", "Não me espere"],
    ["que", "a consulta dela é na terça", "Sua consulta é na terça"],
    ["que", "eu amo ela", "Eu amo você"],
    ["que", "estou na casa dela", "Estou na sua casa"],
    ["que", "chego tarde", "chego tarde"],
  ])("pt: %s %s → %s", (joint, said, sent) => expect(relayText(said, "Ana", "pt", joint)).toBe(sent));
  it.each([
    ["es", "si", "viene mañana", "¿Vienes mañana?"],
    ["es", "si", "ya comió", "¿Ya comiste?"],
    ["es", "a qué hora", "viene", "¿A qué hora vienes?"],
    ["es", "cómo", "está su mamá", "¿Cómo está tu mamá?"],
    ["es", "si", "Pedro llegó", "¿Pedro llegó?"],
    ["en", "if", "she's coming tomorrow", "Are you coming tomorrow?"],
    ["en", "if", "she wants pizza", "Do you want pizza?"],
    ["en", "if", "she has my keys", "Do you have my keys?"],
    ["en", "what time", "she arrives", "What time do you arrive?"],
    ["pt", "se", "ela vem amanhã", "Você vem amanhã?"],
    ["pt", "a que horas", "chega", "A que horas você chega?"],
  ] as const)("%s: %s %s → %s", (l, ask, said, sent) => expect(relayQuestion(said, "Ana", l, ask)).toBe(sent));
});

describe("de la frase entera al mensaje", () => {
  it.each([
    ["dile a Ana que me llame", "Ana", "Llámame"],
    ["dile a mi mamá que la quiero mucho", "mamá", "Te quiero mucho"],
    ["avísale a Ana que ya voy", "Ana", "ya voy"],
    ["pídele a Ana que me traiga las llaves", "Ana", "Tráeme las llaves"],
    ["pregúntale a Ana si viene mañana", "Ana", "¿Vienes mañana?"],
    ["manda un mensaje a Ana que diga llego tarde", "Ana", "llego tarde"],
    ["dile a Ana hola que tal", "Ana", "hola que tal"],
    ["tell Ana to call me", "Ana", "Call me"],
    ["ask my brother not to wait for me", "brother", "Don't wait for me"],
    ["ask Ana if she's coming", "Ana", "Are you coming?"],
    ["let Ana know I'm on my way", "Ana", "I'm on my way"],
    ["diz para a Ana me ligar", "Ana", "Me ligue"],
    ["pergunta para a Ana se ela vem amanhã", "Ana", "Você vem amanhã?"],
  ])("NIDO · %s", (said, to, text) => expect(extractToolAction(said)).toMatchObject({ kind: "nidoSend", to, text }));
  it.each([
    ["dile a Ana por SMS que me llame cuando pueda", "Ana", "Llámame cuando puedas"],
    ["mándale un sms a Ana diciendo que llego tarde", "Ana", "llego tarde"],
    ["text Ana to call me", "Ana", "Call me"],
    ["text Ana that her appointment is on Tuesday", "Ana", "Your appointment is on Tuesday"],
    ["manda um sms para a Ana pedindo para ela me ligar", "Ana", "Me ligue"],
  ])("SMS · %s", (said, target, message) => expect(extractContactAction(said)).toMatchObject({ kind: "sms", target, message }));
  it.each(["tell me to breathe", "ask me a question", "ask the doctor if I should take it", "let me know when it rains"])("no es un recado: %s", (said) =>
    expect(extractToolAction(said)).toBeNull(),
  );
  it("recordar algo a otra persona es un aviso para quien lo pide", () => {
    expect(extractReminderAction("recuérdale a mi mamá tomar su pastilla a las 8")?.text).toBe("recordarle a mi mamá tomar su pastilla");
    expect(extractReminderAction("remind my mom to take her pill at 8")?.text).toBe("remind my mom to take her pill");
    expect(extractReminderAction("lembra a minha mãe de tomar o remédio às 8")?.text).toBe("lembrar a minha mãe de tomar o remédio");
    expect(extractReminderAction("me lembre que tenho que ligar para minha filha amanhã às 9")?.text).toBe("ligar para minha filha");
  });
});

describe("«quiere que te pagues»", () => {
  it.each([
    ["Tu casero quiere que te pagues 900 dólares antes del viernes.", "Tu casero quiere que le pagues 900 dólares antes del viernes."],
    ["La compañía pide que te pagues la factura.", "La compañía pide que le pagues la factura."],
    ["Tu mamá quiere que te pagues un curso.", "Tu mamá quiere que te pagues un curso."],
    ["Tu jefe quiere que te vayas temprano.", "Tu jefe quiere que te vayas temprano."],
    ["Tu casero quiere que le pagues.", "Tu casero quiere que le pagues."],
  ])("%s", (said, right) => expect(fixPaySlip(said)).toBe(right));
});
