/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Dos ejemplos cortos para que un modelo pequeño no confunda a las personas.
 *
 * A «Mi casero quiere que le pague. ¿Qué quiere?» Qwen contestaba «que te
 * pague». Las reglas escritas en el prompt no lo arreglaron (se probaron en
 * inglés y en la lengua del turno); dos ejemplos delante, sí: con 36 frases
 * que no se habían usado para escribirlos, el 1.5B pasó de 37 a 65 aciertos
 * de 108, y el 0.5B, de 15 a 50 (scripts/idiomas/README.md).
 *
 * Solo van cuando la frase los pide, porque son unos 90 tokens más de lectura:
 * un mensaje que escribir en nombre de la persona, o algo que cuenta de sí
 * misma con una pregunta detrás. Y solo con los modelos en que se midió.
 */
import { turnLanguage } from "./pure";

type Lang = "es" | "en" | "pt";
interface Turn {
  role: "user" | "assistant";
  text: string;
}

const MEASURED = /^(?:qwen2\.5-(?:0\.5|1\.5)b|lfm3-1\.7b-br)-/i;

const WHO: Record<Lang, [string, string][]> = {
  es: [
    ["Mi jefe me debe dos días de paga. ¿Quién le debe a quién?", "Tu jefe te debe a ti dos días de paga."],
    ["Perdí mi paraguas en casa de mi abuela. ¿Qué te conté?", "Me contaste que perdiste tu paraguas en casa de tu abuela."],
  ],
  pt: [
    ["Meu chefe me deve dois dias de pagamento. Quem deve para quem?", "Seu chefe deve a você dois dias de pagamento."],
    ["Perdi meu guarda-chuva na casa da minha avó. O que eu te contei?", "Você me contou que perdeu seu guarda-chuva na casa da sua avó."],
  ],
  en: [
    ["My boss owes me two days of pay. Who owes whom?", "Your boss owes you two days of pay."],
    ["I lost my umbrella at my grandmother's house. What did I tell you?", "You told me that you lost your umbrella at your grandmother's house."],
  ],
};
const WRITE: Record<Lang, [string, string][]> = {
  es: [
    ["Escribe un mensaje para mi prima: no puedo ir a su fiesta porque trabajo.", "Hola, prima. No puedo ir a tu fiesta porque trabajo. ¡Que la pases muy bien!"],
    ["Escribe un mensaje para mi tío: mi hijo dejó su gorra en su carro y necesito que la busque.", "Hola, tío. Mi hijo dejó su gorra en tu carro. ¿Puedes buscarla, por favor?"],
  ],
  pt: [
    ["Escreva uma mensagem para a minha prima: não posso ir à festa dela porque trabalho.", "Oi, prima. Não posso ir à sua festa porque trabalho. Aproveite muito!"],
    ["Escreva uma mensagem para o meu tio: meu filho deixou o boné no carro dele e preciso que ele procure.", "Oi, tio. Meu filho deixou o boné no seu carro. Você pode procurar, por favor?"],
  ],
  en: [
    ["Write a message to my cousin: I can't go to her party because I'm working.", "Hi! I can't go to your party because I'm working. Have a great time!"],
    ["Write a message to my uncle: my son left his cap in his car and I need him to look for it.", "Hi, uncle. My son left his cap in your car. Could you look for it, please?"],
  ],
};

/** «Escríbele un mensaje a mi jefe…», «write a reply…», «escreva um e-mail…». */
export const ASKS_WRITING =
  /(?<!\p{L})(?:escr[ií]b(?:e(?:me|le|les)?|eme|ir)|redacta(?:me|r)?|contesta(?:le)?|resp[oó]nde(?:le)?|prepara(?:me)?|write|draft|compose|reply|escrev[ae]r?|redija|responda|prepare)(?!\p{L})[^.?!]{0,60}(?<!\p{L})(?:mensajes?|mensajito|correo|carta|nota|respuesta|texto(?=\s+(?:para|a)\s)|whatsapp|messages?|e-?mails?|letter|note|reply|text(?=\s+to\s)|mensage[mn]s?|cartas?|bilhete|resposta)(?!\p{L})/iu;
/** La persona habla de sí misma. */
const SELF: Record<Lang, RegExp> = {
  es: /(?<!\p{L})(?:yo|mis?|me|conmigo|mí[oa]s?|nos|nuestr[oa]s?)(?!\p{L})/iu,
  en: /(?<!\p{L})(?:i|i['’](?:m|ve|ll|d)|my|me|mine|we|our|us)(?!\p{L})/iu,
  pt: /(?<!\p{L})(?:eu|meus?|minhas?|me|mim|comigo|nós|noss[oa]s?)(?!\p{L})/iu,
};
/** Lo cuenta y luego pregunta: «Mi suegra me invitó. ¿Quién invitó a quién?». */
const TELLS_THEN_ASKS = /[.!;…»”"]\s*([¿]?[^.?!¿]*\?)\s*$/u;
/** La pregunta es de personas o de algo suyo. «Me siento triste. ¿Qué hago?» no es de aquí. */
const ABOUT_PEOPLE =
  /(?<!\p{L})(?:(?:de |a |para |con )?qui[eé]n(?:es)?|who(?:m|se)?|(?:de |para |com |a )?quem|mis?|my|m(?:eus?|inhas?)|quiere|pide|dice|dijo|necesita|wants?|says?|said|asks?|asked|quer|pede|diz|disse|precisa|tengo que|have to|tenho (?:que|de))(?!\p{L})/iu;
const asksAboutPeople = (q: string): boolean => {
  const ask = TELLS_THEN_ASKS.exec(q);
  return !!ask && ABOUT_PEOPLE.test(ask[1]!);
};
/** «Resume en una frase lo que te conté». */
const SUM_UP = /(?<!\p{L})(?:lo que te (?:cont[eé]|dije)|what i (?:told|said)|o que (?:eu )?(?:te )?(?:contei|disse))(?!\p{L})/iu;
/** «¿Cuántas me quedan?», «quantos bichos»: es una cuenta, y ahí los ejemplos no ayudan. */
const COUNTS = /(?<!\p{L})(?:cu[aá]nt[oa]s?|how (?:many|much|long)|quant[oa]s?|a qu[eé] hora|what time|que horas)(?!\p{L})/iu;

/** Los turnos de ejemplo que van delante de la conversación, o ninguno. */
export function personExamples(query: string, modelId: string | undefined): Turn[] {
  const q = query.trim();
  if (!modelId || !MEASURED.test(modelId) || q.length > 600) return [];
  const lang = turnLanguage(q);
  if (!lang) return [];
  const set = ASKS_WRITING.test(q) ? WRITE : SELF[lang].test(q) && !COUNTS.test(q) && (asksAboutPeople(q) || SUM_UP.test(q)) ? WHO : null;
  return set ? set[lang].flatMap(([user, assistant]): Turn[] => [{ role: "user", text: user }, { role: "assistant", text: assistant }]) : [];
}
