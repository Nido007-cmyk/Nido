/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ¿Le pasa a un perro o a un gato, y a ninguna persona?
 *
 * 2026-12-23 (tablet): «My dog is sick» acababa en el texto de salud para
 * personas, y «my dog has a fever» enseñaba la guía de fiebre de personas.
 * Las guías de primeros auxilios que NIDO enseña tal cual son de personas;
 * para un animal contesta el modelo, sin esas guías entre sus fuentes y con
 * la de NIDO Campo («Primeros auxilios para perros y gatos») si la búsqueda
 * la trae.
 *
 * Solo cuenta cuando el animal es quien está mal («mi perro está enfermo»,
 * «my cat is throwing up», «o meu cachorro comeu chocolate»). Una mordedura
 * o un arañazo, o una persona nombrada en la frase, la dejan como estaba:
 * entonces el herido es una persona.
 */
const PET =
  "(?:mi|mis|my|meu|minha|meus|minhas|el|la|los|las|the|our|nuestr[oa]s?|o|a|os|as|su|sus|his|her|their|nosso|nossa) (?:[a-z0-9]+ (?:year|month|week)s? old )?" +
  "(?:perr[oa]s?|perrit[oa]s?|gat[oa]s?|gatit[oa]s?|gatinh[oa]s?|mascotas?|cachorr[oa]s?|cachorrinh[oa]s?|caes|cao|dogs?|doggy|pupp(?:y|ies)|cats?|kittens?|kitty|pets?)";

const STATE = [
  "enferm[oa]s?|sick|ill|unwell|doente|malit[oa]",
  "vomit[a-z]*|throwing up|throws up|threw up|diarrea|diarrhea|diarrhoea|diarreia",
  "fiebre|calentura|fever|febre|tos|tose|tosiendo|cough(?:s|ing)?|tosse|tossindo",
  "herid[oa]s?|hurt|injured|ferid[oa]s?|machucad[oa]|lastimad[oa]|cojea[a-z]*|limp(?:s|ing)?|mancando|manca",
  "sangr[a-z]*|bleed[a-z]*|envenen[a-z]*|poison[a-z]*|intoxic[a-z]*|convuls[a-z]*|seizur[a-z]*",
  "atragant[a-z]*|chok[a-z]*|engasg[a-z]*|(?:no|not|nao|isn t|isnt) (?:esta )?(?:respira|breathing|respirando)",
  "(?:no|not|nao) (?:quiere |quer )?(?:come|comer|eating|eat)|(?:won t|wont|doesn t|doesnt) eat",
  "atropell[a-z]*|hit by a car|atropelad[oa]|golpe de calor|heat ?stroke|insolacion|insolacao",
  "(?:comio|ate|comeu|trago|swallowed|engoliu) (?:[a-z]+ ){0,2}(?:chocolate|uvas|grapes|veneno|poison|raticida|rat poison|anticongelante|antifreeze|pastillas?|pills?|comprimidos?|ibuprofeno?|paracetamol)",
].join("|");

/** «Tiene 3 años y…», entre el animal y lo que le pasa. */
const PET_AGE = "(?:(?:is|tiene|tem|de) [a-z0-9]+ (?:years? old|months? old|weeks? old|anos?|mes|meses|semanas?) (?:and |y |e )?)?";

const PET_PATIENT_RE = new RegExp(` ${PET} ${PET_AGE}(?:(?!(?:no|not|nao|never|nunca|t) )[a-z0-9]+ ){0,3}(?:${STATE}) `);
/** Muerde, araña o ataca: el herido es una persona. */
const ANIMAL_HURTS_SOMEONE_RE = / (?:mordi[a-z]*|muerde|bit|bites|bitten|mordeu|morde|aran[a-z]*|scratch[a-z]*|arranh[a-z]*|ataco|atacou|attack[a-z]*) /;
/**
 * Otra persona en la frase, o quien escribe diciendo lo que le pasa a sí
 * mismo: entonces también le puede pasar a una persona. «I» o «yo» solos
 * no cuentan («my dog is sick, what do I do»).
 */
const PERSON_RE =
  / (?:me duele|me duelen|me siento|me sinto|i feel|i have|i ve got|tengo|tenho|estoy enferm[oa]|estou doente|i m sick|im sick|i am sick|hij[oa]s?|bebes?|nin[oa]s?|son|daughter|baby|kid|child|filh[oa]|crianca|mama|madre|mom|mother|mae|papa|padre|dad|father|pai|espos[oa]|wife|husband|marido|mulher|abuel[oa]|grand(?:ma|pa|mother|father)|avo|herman[oa]|brother|sister|irma|irmao|amig[oa]|friend|alguien|someone|somebody|alguem|persona|person|pessoa) /;

/** `folded`: el texto ya pasado por foldText (minúsculas, sin acentos, entre espacios). */
export function petIsThePatient(folded: string): boolean {
  const t = folded.startsWith(" ") ? folded : ` ${folded} `;
  return PET_PATIENT_RE.test(t) && !ANIMAL_HURTS_SOMEONE_RE.test(t) && !PERSON_RE.test(t);
}
