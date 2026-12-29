/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * llamaEmergencia.ts: «llama a una ambulancia» (auditoría del móvil,
 * 2026-12-29, EM-1).
 *
 * El router de contactos lo tomaba por una persona y contestaba «No encontré a
 * «una ambulancia» en tus contactos», sin dar ningún número. Un servicio de
 * emergencia no es un contacto: se responde con el número del país elegido y
 * su botón, sin modelo.
 */

/** El servicio, plegado (sin acentos ni mayúsculas). */
const SERVICE =
  "(?:(?:el |los |la |the |os |as |o |a |um |uma |una |un |an? |al )?(?:numero (?:de |do )?|servicios? de |servico de |servicos de )?(?:(?:de |das? )?(?:emergencias?|emergency|emergencies|urgencias?|urgencia)(?: services?| number| line| room)?|ambulancias?|ambulance|paramedicos?|paramedics?|policias?|police|cops|patrulla|bomberos|bombeiros|fire (?:department|brigade|service)|firefighters?|samu|cruz roja|red cross|cruz vermelha|911|112|9 1 1|1 1 2|999|190|192|193|061|091|080|060|066|123))";
const TAIL =
  "(?: (?:ya|ahora|ahora mismo|rapido|pronto|urgente|por favor|porfa|ayuda|aqui|a mi casa|now|right now|please|quick|quickly|asap|help|here|for me|to my house|agora|ja|rapido|socorro|aqui em casa|para mi|por mi|pra mim))*";
const ASK = [
  "(?:por favor |porfa |ayuda |rapido |urgente |socorro |oye |nido )*(?:puedes |podrias )?(?:llama(?:r|le|les|me)?|llamen|marca(?:r|le|les|me)?|pide(?:me)?|pedir|pidan|manda(?:me|r)?|manden|habla(?:le|les|r)?|contacta(?:r)?|avisa(?:r|le|les)?)(?: a| al| por| con)?",
  "(?:necesito|necesitamos|quiero|hay que|tengo que) (?:llamar (?:a |al )?|(?:a )?)?",
  "(?:please |help |quick |hey |nido )*(?:can you |could you |will you )?(?:someone |somebody )?(?:call|phone|dial|ring|get|send|contact)(?: me| us)?(?: for)?",
  "(?:i |we )(?:need|want|have) (?:to (?:call|phone|dial) )?",
  "(?:por favor |ajuda |socorro |rapido )*(?:pode |voce pode )?(?:liga(?:r)?|ligue|ligue|chama(?:r)?|chame|disca|disque|manda|mande|pede|peca|contata)(?: para| pra| pro| ao| a| por)?",
  "(?:preciso|precisamos|quero) (?:de |ligar (?:para |pra |pro )?|chamar )?",
].join("|");
const CALL_SERVICE_RE = new RegExp(`^(?:${ASK}) ?${SERVICE}${TAIL}$`);
const SERVICE_TARGET_RE = new RegExp(`^${SERVICE}(?= |$)`);

function foldWhole(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** ¿Pide, y nada más, llamar a un servicio de emergencia? Pura. */
export function asksToCallEmergency(text: string): boolean {
  if (!text || text.length > 160) return false;
  return CALL_SERVICE_RE.test(foldWhole(text));
}

/** ¿El destinatario de la llamada es un servicio y no una persona? Lo mira el router de contactos. */
export function isEmergencyServiceTarget(target: string): boolean {
  return SERVICE_TARGET_RE.test(foldWhole(target ?? ""));
}

/** Delante del texto de «llama ahora»: la verdad de quién llama. */
export const CANT_CALL_TEXT: Record<"es" | "en" | "pt", string> = {
  es: "Yo no puedo hacer esta llamada: tienes que marcar tú, o alguien que esté contigo.",
  en: "I can't make this call: you need to dial, or someone who is with you.",
  pt: "Eu não posso fazer esta ligação: você precisa discar, ou alguém que esteja com você.",
};
