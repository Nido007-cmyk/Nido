/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * urgentPhrases.ts: lo que no puede esperar ni salir mal traducido.
 *
 * Frases ya escritas en las tres lenguas de NIDO, para tocar en vez de hablar.
 * No las traduce el modelo: salen siempre igual, al momento y sin modelo.
 *
 * Una línea por frase: grupo | es | en | pt.
 */
import type { TalkLang } from "./translate";

export type UrgentGroup = "help" | "health" | "ask" | "officer" | "talk";
export const URGENT_GROUPS: readonly UrgentGroup[] = ["help", "health", "ask", "officer", "talk"];

const TABLE = `
help|Necesito ayuda ahora.|I need help now.|Preciso de ajuda agora.
help|Llame a emergencias, por favor.|Please call emergency services.|Ligue para a emergência, por favor.
help|Hay una persona herida.|Someone is hurt.|Há uma pessoa ferida.
help|Hay una persona que no respira.|Someone isn't breathing.|Há uma pessoa que não está respirando.
help|¡Fuego! Hay que salir.|Fire! We have to get out.|Fogo! Temos que sair.
help|Mi hijo está perdido.|My son is lost.|Meu filho está perdido.
help|Mi hija está perdida.|My daughter is lost.|Minha filha está perdida.
help|Me han robado.|I've been robbed.|Me roubaram.
help|No estoy a salvo aquí.|I'm not safe here.|Não estou em segurança aqui.
help|¿Me puede prestar un teléfono, por favor?|May I borrow a phone, please?|Pode me emprestar um telefone, por favor?
health|Me duele mucho aquí.|It hurts a lot here.|Dói muito aqui.
health|Me cuesta respirar.|I'm having trouble breathing.|Estou com dificuldade para respirar.
health|Me duele el pecho.|My chest hurts.|Estou com dor no peito.
health|Estoy embarazada.|I'm pregnant.|Estou grávida.
health|Tengo diabetes.|I have diabetes.|Tenho diabetes.
health|Tengo alergia a este medicamento.|I'm allergic to this medicine.|Tenho alergia a este medicamento.
health|Ya tomo estas medicinas.|I already take these medicines.|Já tomo estes remédios.
health|Necesito un intérprete, por favor.|I need an interpreter, please.|Preciso de um intérprete, por favor.
ask|¿Dónde le duele? Señálelo, por favor.|Where does it hurt? Please point to it.|Onde dói? Aponte, por favor.
ask|¿Desde cuándo le pasa?|How long have you had this?|Há quanto tempo sente isso?
ask|¿Tiene alguna alergia?|Do you have any allergies?|Tem alguma alergia?
ask|¿Toma algún medicamento?|Do you take any medicine?|Toma algum remédio?
ask|¿Está embarazada?|Are you pregnant?|Está grávida?
ask|¿Hay alguien más herido?|Is anyone else hurt?|Há mais alguém ferido?
ask|No se mueva. La ayuda viene en camino.|Don't move. Help is on the way.|Não se mexa. A ajuda está a caminho.
officer|No entiendo. ¿Hay alguien que hable mi idioma?|I don't understand. Is there someone who speaks my language?|Não entendo. Há alguém que fale a minha língua?
officer|No voy a firmar nada que no entienda.|I won't sign anything I don't understand.|Não vou assinar nada que eu não entenda.
officer|Quiero hablar con un abogado.|I want to speak to a lawyer.|Quero falar com um advogado.
officer|¿Puede escribirlo, por favor?|Could you write it down, please?|Pode escrever, por favor?
officer|¿Puedo irme?|Am I free to go?|Posso ir embora?
officer|Quiero llamar a mi familia.|I want to call my family.|Quero ligar para a minha família.
talk|Sí.|Yes.|Sim.
talk|No.|No.|Não.
talk|No lo sé.|I don't know.|Não sei.
talk|Más despacio, por favor.|More slowly, please.|Mais devagar, por favor.
talk|¿Puede repetirlo?|Can you say that again?|Pode repetir?
talk|Esto lo traduce mi teléfono. Puede equivocarse.|My phone is translating this. It can make mistakes.|Meu telefone está traduzindo isto. Pode errar.
talk|Muchas gracias.|Thank you very much.|Agradeço muito.
`;

export interface UrgentPhrase {
  group: UrgentGroup;
  text: Record<TalkLang, string>;
}

export const URGENT_PHRASES: readonly UrgentPhrase[] = TABLE.trim()
  .split("\n")
  .map((line) => {
    const [group, es, en, pt, ...rest] = line.split("|");
    if (!group || !es || !en || !pt || rest.length > 0) throw new Error(`frases urgentes: ${line}`);
    return { group: group as UrgentGroup, text: { es, en, pt } };
  });
