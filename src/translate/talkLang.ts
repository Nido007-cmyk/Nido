/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * talkLang.ts: en cuál de las lenguas de la charla se habló, por lo escrito.
 *
 * detectTextLang pide pruebas de sobra porque elige qué guía se lee. Aquí solo
 * hay dos respuestas posibles y casi todo son frases cortas («sí, gracias»), así
 * que se comparan las pistas de esas dos: palabras de cada día, letras y finales
 * que solo tiene una. null si empatan: entonces decide el turno.
 */
import { detectTextLang, langHintCount } from "../rag/grounding";
import type { TalkLang } from "./translate";

const list = (s: string): ReadonlySet<string> => new Set(s.split(" "));
/** Lo que se contesta con una o dos palabras, y lo que más sale al hablar. */
const EVERYDAY: Record<TalkLang, ReadonlySet<string>> = {
  es: list("sí gracias hola adiós bueno buenos buenas días tardes noches claro vale ahora aquí allí ayer hoy mañana dónde cuándo cuánto cuánta cuántos quién cómo qué por favor perdón señor señora usted tú yo él ella ellos nosotros mi su le lo los las el una uno dos tres cuatro cinco seis siete ocho nueve diez y pero muy más mucho puede puedo quiero necesito tengo tiene está estoy es son hay fue duele ayuda dolor cabeza niño niña hijo hija mujer hombre dinero casa calle izquierda derecha también nada todo todos después antes no me ni ya he han hemos nunca sé entiendo dijo dijeron este esta estos estas ellos ningún ninguna alguna medicina medicinas medicamento desde perfecto acuerdo bien vale espere cuesta respirar tengo alergia"),
  en: list("problem fever pain sick allergic penicillin yes yeah yep no ok okay thanks thank you please hello hi bye good morning afternoon evening night sorry sure right now here there today yesterday tomorrow where when how much many who what why i i'm im it's its he she we they my your his her the a an one two three four five six seven eight nine ten and but very more can can't cannot want need have has is are was were do does don't dont did not help pain hurts head child son daughter wife husband money house street left everything nothing after before with this that you some any ever never always take took perfect wait lot of to if know understand fine got let get give"),
  pt: list("febre dor doente sim não obrigado obrigada olá oi tchau bom boa dia tarde noite claro agora aqui ali ontem hoje amanhã onde quando quanto quanta quantos quem como que favor desculpe senhor senhora você eu ele ela eles nós meu minha seu sua lhe o os as a um uma dois duas três quatro cinco seis sete oito nove dez e mas muito mais pode posso quero preciso tenho tem está estou é são há foi dói ajuda dor cabeça menino menina filho filha mulher homem dinheiro casa rua esquerda direita também nada tudo todos depois antes não me nem já nunca fui sei entendo disse disseram este esta estes estas isso algum alguma nenhum nenhuma remédio remédios medicamento desde perfeito certo bem espere devagar mim moro foram"),
};
const MARKS: Record<TalkLang, RegExp> = {
  es: /[ñ¿¡]|ción(?!\p{L})|\p{L}ll|(?<!\p{L})ll|dad(?!\p{L})|(?<=[^gqu\W])(?:ie|ue)(?=\p{L})|\p{L}(?:ué|ió)(?!\p{L})/giu,
  en: /th|wh|ght|[^\W\d_]k(?![^\W\d_])|ing(?!\p{L})|\p{L}'(?:s|t|m|re|ve|ll|d)(?!\p{L})|oo|ee|w/giu,
  pt: /[ãõçâêô]|nh|lh|ção|ções|\p{L}(?:ei|ou|ém|aram|eram)(?!\p{L})|ss|(?<!\p{L})(?:do|da|das|na|nas|ao|à|às|em|pra)(?!\p{L})/giu,
};

function score(text: string, words: readonly string[], lang: TalkLang): number {
  return langHintCount(text, lang) + words.filter((w) => EVERYDAY[lang].has(w)).length + (text.match(MARKS[lang])?.length ?? 0) * 0.7;
}

/** La lengua de `among` en que está escrito, o null si no se puede saber. */
export function talkLang<T extends string>(text: string, among: readonly T[]): T | null {
  const sure = detectTextLang(text);
  if (sure !== null && (among as readonly string[]).includes(sure)) return sure as unknown as T;
  const words = text.replace(/(?<!\p{L})(?:ok|okay|okey)(?!\p{L})/giu, " ").toLowerCase().normalize("NFC").replace(/’/g, "'").match(/\p{L}+(?:'\p{L}+)?/gu) ?? [];
  if (words.length === 0) return null;
  const all = among.map((l) => ({ l, s: score(text, words, l as unknown as TalkLang) })).sort((a, b) => b.s - a.s);
  return all.length === 1 || all[0]!.s > all[1]!.s ? all[0]!.l : null;
}
