/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * turnLanguage.ts: en qué lengua está escrita una frase corta.
 *
 * El juez de la búsqueda (detectLexicalLang) pide cuatro palabras y pistas
 * claras, y hace bien: de él depende qué documentos se comparan. Pero a «Yo le
 * enseñé a manejar a mi hija. ¿Quién enseñó a quién?» no le daba lengua, el
 * modelo se quedaba sin la orden de contestar en español y a veces contestaba
 * en inglés. Esto decide con lo que se ve: las letras que solo tiene una
 * lengua y las palabras más comunes de cada una. Si empatan, null.
 */
export type TurnLang = "es" | "en" | "pt";

const COMMON: Record<TurnLang, Set<string>> = {
  es: new Set("yo mi mis tu tus su sus el la los las un una unos unas le les lo y e del al con sin es son está están estoy soy eres hay qué que quién quien cómo como cuál cuándo cuando dónde donde cuánto cuántos por porque para pero muy más hola gracias buenos buenas días no sí me te se nos ella él ellos usted ustedes tengo tiene quiero puedo puedes hoy mañana ayer ahora dime hazme cuéntame ayúdame escribe explícame".split(" ")),
  pt: new Set("eu meu meus minha minhas você vocês seu sua o a os as um uma uns umas e do da dos das no na nos nas em com sem é são está estão estou sou há que quem como qual quando onde quanto quantos por porque para mas muito mais oi olá obrigado obrigada bom boa dia não sim me te se nós ela ele eles tenho tem quero posso pode hoje amanhã ontem agora diga faça conte ajude escreva explique ao à".split(" ")),
  en: new Set("i i'm my mine me you your he she it we they him her his the a an and or but of to in on at for from with without is are was were am be do does did don't have has had what who whom whose how which when where why can could will would should hi hello thanks thank please not no yes this that these those there today tomorrow yesterday now tell make write help explain give show".split(" ")),
};

/**
 * Las letras que solo tiene una lengua, antes que ninguna cuenta: a «¿Qué
 * significa «me da igual»?» el juez de la búsqueda le daba portugués, y el
 * modelo contestaba en portugués.
 */
export function languageByLetters(text: string): TurnLang | null {
  const t = text.normalize("NFC").toLowerCase();
  if (/[¿¡ñ]/u.test(t)) return "es";
  if (/[ãõ]/u.test(t)) return "pt";
  // «llegaré», «canción», «escríbele»: en portugués, «chegarei», «canção», «escreva».
  return /(?:[aei]ré|[cs]ión|\p{L}{2}(?:íbe|áma|íde|íse|ánda)(?:le|les|me))(?!\p{L})/u.test(t) ? "es" : null;
}

export function languageByWords(text: string): TurnLang | null {
  const t = text.normalize("NFC").toLowerCase().replace(/’/g, "'");
  if (/[ãõ]|ç/u.test(t)) return "pt";
  if (/[¿¡ñ]/u.test(t)) return "es";
  const words = t.match(/[\p{L}']+/gu) ?? [];
  const score = (l: TurnLang): number => words.filter((w) => COMMON[l].has(w)).length;
  const order = (["es", "en", "pt"] as const).map((l) => ({ l, n: score(l) })).sort((a, b) => b.n - a.n);
  return order[0]!.n > order[1]!.n ? order[0]!.l : null;
}
