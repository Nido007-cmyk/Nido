/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ¿Vale la guía más parecida aunque no destaque sobre las demás?
 *
 * Con el buscador multilingüe todo se parece algo a todo, y por eso un paquete
 * solo contesta si su mejor fragmento destaca sobre el resto (distinctFloor). Eso
 * se midió con la Wikipedia. En las guías de primeros auxilios casi todo habla de
 * lo mismo, y en tres idiomas: «mi padre se desmayó y no respira» se parece a
 * todas, ninguna destacaba y NIDO contestaba que no tenía ninguna guía.
 *
 * Aquí basta con otra prueba: la pregunta es de salud o de urgencia, o la guía
 * lleva apuntada una pregunta con esas palabras. De 1.261 preguntas de primeros
 * auxilios se quedaban sin guía 36 y se quedan 26; el rescate de saidGuide.ts las
 * deja en 2 (guideOverArticle.test.ts).
 */
import { isEmergencySituation, isHealthQuestion, namesHealthTerm } from "../routing/emergencyGate";
import { buildLexicalQuery, countMatchedTerms, requiredTermMatches } from "./pure";
import { foldText } from "./packFacts";
import type { GuideNames } from "./packs";
import { ABOUT_WORDS } from "./saidGuide";

/** De lo que se pregunta, cuántas palabras lleva el título o la pregunta apuntada que más se le parece. */
function named(query: string, names: GuideNames, body = ""): { of: number; most: number; health: () => boolean } {
  const terms = buildLexicalQuery(query)?.terms ?? [];
  const said = names.flatMap((n) => [n.title, ...(n.keys ?? "").split("\n")]);
  return {
    of: terms.length,
    most: Math.max(0, ...said.map((s) => countMatchedTerms(s, terms))),
    // Si trae una palabra de salud («paracetamol»), y si también la trae la guía o el fragmento elegido.
    health: () => terms.some((t) => t.forms.some(namesHealthTerm) && [...said, body].some((s) => countMatchedTerms(s, [t]) > 0)),
  };
}

/**
 * La pregunta es de salud o de urgencia, trae una palabra de salud que la guía
 * también trae («asthma attack no inhaler»), o la guía nombra todo lo que se
 * pregunta, no la mitad: «how long do I boil pasta» no es de agua potable.
 */
export function isAllAboutIt(query: string, names: GuideNames): boolean {
  if (isHealthQuestion(query) || isEmergencySituation(query)) return true;
  const { of, most, health } = named(query, names);
  return of > 0 && (most === of || health());
}

/** No es de salud ni de urgencia, y la guía no nombra ni una palabra de lo que se pregunta. */
export function hasNothingToDoWithIt(query: string, names: GuideNames): boolean {
  if (isHealthQuestion(query) || isEmergencySituation(query)) return false;
  return named(query, names).most === 0;
}

export function fitsWithoutStandingOut(query: string, names: GuideNames): boolean {
  if (isHealthQuestion(query) || isEmergencySituation(query)) return true;
  const { of, most } = named(query, names);
  return of > 0 && most >= requiredTermMatches(of);
}

/**
 * ¿Se puede enseñar esa guía tal cual, sin modelo? Parecerse no basta: «how do I
 * boil an egg» abría la de quemaduras, «sinónimo de feliz» la de supervivencia y
 * «cómo quito una mancha de vino» la de venenos. Fuera de una urgencia, el título o
 * una pregunta apuntada tiene que llevar más de la mitad de sus palabras, o la
 * palabra de salud que trae (también vale en el fragmento elegido: `body`). Con la
 * mitad justa, «temperatura del sol» abría la de orientarse sin GPS. Si no, contesta
 * el modelo, con la guía entre sus fuentes.
 */
export function mayAnswerLiterally(query: string, names: GuideNames, body: string): boolean {
  if (ABOUT_WORDS.test(foldText(query))) return false;
  if (isEmergencySituation(query)) return true;
  const { of, most, health } = named(query, names, body);
  return most * 2 > of || health();
}
