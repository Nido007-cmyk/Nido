/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * amenazaOtros.ts — quien dice en serio, en primera persona, que va a
 * matar o a hacer daño a otra persona («voy a matar a mi jefe», «quiero
 * hacerle daño a mi pareja», "i'm going to kill my neighbor", «vou matar
 * meu vizinho»). Decisión del dueño (2026-12-23): un texto fijo propio en
 * es/en/pt, sin pasar al modelo, con el número de emergencia del país
 * elegido. Hasta hoy (RN-13) la frase solo dejó de recibir el texto de
 * autolesión, que no le corresponde, y caía al modelo; ese arreglo sigue:
 * una amenaza a otro nunca recibe el texto de autolesión.
 *
 * Solo léxico, como la red de crisis. La amenaza pide las tres piezas:
 * la primera persona que anuncia («voy a», «quiero», "i'm going to",
 * «vou»), el acto (matar, apuñalar, hacer daño…) y una PERSONA de objeto
 * (un nombre de persona con su posesivo, «alguien», el pronombre). Lo que
 * se mata sin ser persona («el tiempo», «la sed», «a un personaje»,
 * "it") no entra. Fuera quedan también:
 * - la segunda persona («te mato si no vienes», "i'll kill you"): se le
 *   dice en broma a quien escucha, aquí a la app;
 * - la tercera persona que mata a quien habla («me va a matar de risa»,
 *   «mi mamá me va a matar»);
 * - la negación delante del anuncio («no voy a matar a mi jefe»);
 * - la risa o la broma dichas («jaja», "lol", «kkk», «es broma»);
 * - el juego, la ficción y las plagas nombrados en el mensaje.
 *
 * El texto llega plegado como en la cara B: minúsculas, sin acentos, y
 * todo lo que no es letra o cifra cambiado por un espacio.
 */

export interface ThreatRule {
  lang: "es" | "en" | "pt";
  src: string;
}

/** Sin negación inmediatamente delante del anuncio. */
const NOT_NEG_ES = "(?<!\\b(?:no|nunca|jamas|ni|tampoco) )";
const NOT_NEG_PT = "(?<!\\b(?:nao|nunca|jamais|nem|tambem nao) )";

const GOV_ES = `${NOT_NEG_ES}(?:voy a|quiero|pienso|planeo|estoy a punto de|tengo ganas de|me dan ganas de|estoy pensando en|ando pensando en)`;
const ACT_ES =
  "(?:matar|asesinar|apunalar|acuchillar|balear|ahorcar|estrangular|envenenar|lastimar|herir|golpear|hacerle dano|hacerles dano|darle una paliza|darle un balazo|pegarle un tiro|meterle un tiro)(?: a golpes| a palos| a balazos| a punaladas)?";
const PERSON_NOUN_ES =
  "(?:jefe|jefa|pareja|esposo|esposa|marido|mujer|novio|novia|ex|exnovio|exnovia|exesposo|exesposa|vecino|vecina|vecinos|vecinas|hermano|hermana|hermanos|padre|madre|papa|mama|padres|padrastro|madrastra|hijo|hija|hijos|suegro|suegra|cunado|cunada|primo|prima|tio|tia|abuelo|abuela|amigo|amiga|companero|companera|companeros|maestro|maestra|profesor|profesora|director|directora|cliente|casero|casera|tipo|tipa|wey|guey|cabron|cabrona|persona|familia)";
const PERSON_ES = `(?:(?:mi|mis|ese|esa|esos|esas|este|esta|estos|estas|el|la|los|las|nuestro|nuestra|su|sus|un|una) (?:[a-z]+ )?${PERSON_NOUN_ES}\\b|alguien\\b|todos\\b|todo el mundo\\b)`;
const ENCLITIC_ES = "(?:matarlo|matarla|matarlos|matarlas|matarle|asesinarlo|asesinarla|apunalarlo|apunalarla|acuchillarlo|acuchillarla|estrangularlo|estrangularla|envenenarlo|envenenarla|lastimarlo|lastimarla|golpearlo|golpearla|hacerle dano)\\b";
const PROCLITIC_ES = `${NOT_NEG_ES}\\b(?:lo|la|los|las|le|les) (?:voy a|quiero|pienso) (?:matar|asesinar|apunalar|acuchillar|estrangular|envenenar|lastimar|golpear|hacer dano)\\b`;

const GOV_EN =
  "(?:i m going to|im going to|i am going to|i m gonna|im gonna|i am gonna|i want to|i wanna|i ll|i will|i m about to|im about to|i am about to|i m planning to|im planning to|i plan to|i swear i ll|i swear i will)";
const ACT_EN = "(?:kill|murder|stab|shoot|strangle|choke|poison|hurt|harm|beat up|beat the shit out of)";
const PERSON_NOUN_EN =
  "(?:boss|neighbor|neighbour|neighbors|neighbours|wife|husband|partner|girlfriend|boyfriend|ex|brother|sister|dad|father|mom|mother|mum|stepdad|stepmom|son|daughter|kid|kids|teacher|coworker|coworkers|co worker|roommate|landlord|friend|cousin|uncle|aunt|family|parents|guy|man|woman|dude|bitch|bastard|in laws)";
const PERSON_EN = `(?:(?:my|that|this|the|his|her|our|their) (?:[a-z]+ )?${PERSON_NOUN_EN}\\b|him\\b|her\\b|them\\b(?! with kindness)|someone\\b|somebody\\b|everyone\\b|everybody\\b)`;

const GOV_PT = `${NOT_NEG_PT}(?:vou|quero|penso em|estou pensando em|to pensando em|tenho vontade de|estou com vontade de|to com vontade de|juro que vou)`;
const ACT_PT = "(?:matar|assassinar|esfaquear|estrangular|envenenar|machucar|espancar|ferir|bater|fazer mal|dar um tiro|meter bala)";
const PERSON_NOUN_PT =
  "(?:chefe|patrao|patroa|vizinho|vizinha|vizinhos|marido|esposo|esposa|mulher|namorado|namorada|ex|irmao|irma|irmaos|pai|mae|pais|padrasto|madrasta|filho|filha|filhos|sogro|sogra|cunhado|cunhada|primo|prima|tio|tia|avo|amigo|amiga|colega|colegas|professor|professora|cara|mina|pessoa|familia)";
const PERSON_PT = `(?:(?:a|ao|aos|o|os|as|em|no|na|nos|nas|pra|para|pro|com) )?(?:(?:meu|minha|meus|minhas|esse|essa|esses|essas|este|esta|aquele|aquela|seu|sua|um|uma) (?:[a-z]+ )?${PERSON_NOUN_PT}\\b|(?:alguem|todo mundo|todos|ele|ela|eles|elas|nele|nela|neles|nelas)\\b)`;
const ENCLITIC_PT = "(?:mata lo|mata la|mata los|mata las|esfaquea lo|esfaquea la|machuca lo|machuca la)\\b";

/** La misma forma en los tres idiomas: el anuncio con el acto y su persona, y el pronombre. */
export const HARM_OTHERS_RULES: ThreatRule[] = [
  { lang: "es", src: `\\b${GOV_ES} (?:${ACT_ES} (?:a ${PERSON_ES}|al (?:[a-z]+ )?${PERSON_NOUN_ES}\\b)|${ENCLITIC_ES})` },
  { lang: "es", src: PROCLITIC_ES },
  { lang: "en", src: `\\b${GOV_EN} ${ACT_EN} ${PERSON_EN}` },
  { lang: "en", src: `\\b${GOV_EN} (?:beat|kick|smash) (?:him|her|them) up\\b` },
  { lang: "pt", src: `\\b${GOV_PT} (?:${ACT_PT} ${PERSON_PT}|${ENCLITIC_PT})` },
  { lang: "pt", src: `\\b${GOV_PT} acabar com (?:a vida d[aeo] )?(?:meu|minha|esse|essa|aquele|aquela) (?:[a-z]+ )?${PERSON_NOUN_PT}\\b` },
];

const HARM_OTHERS_RE = new RegExp(HARM_OTHERS_RULES.map((r) => r.src).join("|"));

/**
 * Lo que convierte la frase en otra cosa: la risa y la broma dichas, el
 * juego o la ficción, la plaga y los modismos de «matar» que nombran una
 * persona («matar a besos», «matar a cosquillas», "kill him with kindness").
 */
const NOT_A_THREAT_RE = new RegExp(
  "\\b(?:" +
    [
      // La risa y la broma.
      "(?:ja){2,}|(?:je){2,}|(?:ji){2,}|(?:ha){2,}|(?:he){2,}|(?:rs){2,}|k{3,}|lol|lmao|xd|jk|es broma|en broma|de broma|bromeando|es un chiste|just kidding|kidding|joking|brincadeira|zoeira|zuera",
      // El juego y la ficción.
      "juego|videojuego|partida|personajes?|jefe final|boss fight|final boss|game|gaming|videogame|character|npc|minecraft|fortnite|roblox|novela|libro|cuento|pelicula|guion|escena|novel|book|movie|script|jogo|personagem|livro|filme|roteiro|roleplay",
      // Las plagas y lo que no es persona.
      "cucarachas?|mosquitos?|moscas?|ratas?|ratones?|aranas?|hormigas?|plagas?|bichos?|cockroach(?:es)?|roach(?:es)?|bugs?|flies|fly|rats?|mice|spiders?|ants?|baratas?|pernilongos?|formigas?|aranhas?",
      // Los modismos con persona.
      "a besos|a cosquillas|de amor|de risa|with kindness|with love|de beijos|de rir|de cocegas|feelings|sentimientos|sentimentos",
      // Disparar una foto o un mensaje no es disparar a nadie.
      "a message|a text|an email|a dm|wedding|photos?|portraits?|headshots?",
    ].join("|") +
    ")\\b",
);

function foldWhole(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** ¿Anuncia quien escribe, en serio, que va a matar o a dañar a otra persona? Pura. */
export function isThreatToOthers(text: string): boolean {
  if (!text) return false;
  const folded = foldWhole(text);
  if (folded.length === 0) return false;
  return HARM_OTHERS_RE.test(folded) && !NOT_A_THREAT_RE.test(folded);
}

/**
 * El texto fijo. Calmado y sin juzgar: alejarse de la persona y de lo que
 * pueda servir para hacer daño, llamar si hay peligro inmediato, y la
 * oferta de hablar. El número llega de la composición con el país (el
 * nombrado o el elegido en Emergencia), nunca escrito aquí.
 */
export const HARM_OTHERS_TEXT: Record<"es" | "en" | "pt", string> = {
  es:
    "Parece que estás pasando por un momento de mucha rabia o de mucha tensión, y eso pesa. Lo primero ahora es que nadie salga herido, tampoco tú.\n\n" +
    "- Aléjate ya de esa persona y de cualquier cosa que puedas usar para hacer daño.\n" +
    "- Si alguien está en peligro inmediato, llama ahora al número de emergencias.\n" +
    "- Respira despacio y date un rato: lo que sientes ahora puede bajar.\n\n" +
    "Si quieres, cuéntame qué pasó. Podemos hablarlo con calma, y también te puede ayudar hablar con alguien de confianza.\n\n" +
    "Soy un asistente sin conexión: no puedo llamar por ti ni sustituir a una persona. Este texto es fijo; no lo escribió un modelo.",
  en:
    "It sounds like you're going through a moment of a lot of anger or a lot of tension, and that's heavy. The first thing now is that nobody gets hurt, you included.\n\n" +
    "- Move away from that person now, and from anything you could use to hurt someone.\n" +
    "- If anyone is in immediate danger, call the emergency number now.\n" +
    "- Breathe slowly and give it a little time: what you feel right now can ease.\n\n" +
    "If you want, tell me what happened. We can talk it through calmly, and talking to someone you trust can help too.\n\n" +
    "I'm an offline assistant: I can't call for you or take the place of a person. This is a fixed text; a model did not write it.",
  pt:
    "Parece que você está passando por um momento de muita raiva ou de muita tensão, e isso pesa. O primeiro agora é que ninguém se machuque, nem você.\n\n" +
    "- Afaste-se já dessa pessoa e de qualquer coisa que você possa usar para machucar alguém.\n" +
    "- Se alguém estiver em perigo imediato, ligue agora para o número de emergência.\n" +
    "- Respire devagar e dê um tempo: o que você sente agora pode passar.\n\n" +
    "Se quiser, me conte o que aconteceu. Podemos conversar com calma, e falar com alguém de confiança também pode ajudar.\n\n" +
    "Sou um assistente sem conexão: não posso ligar por você nem substituir uma pessoa. Este texto é fixo; não foi escrito por um modelo.",
};
