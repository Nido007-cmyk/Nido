/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Una urgencia dicha en cuatro palabras: «creo que me rompí el brazo», «he is
 * drowning», «me perdi na mata». Tan corta, la búsqueda por significado no la
 * separa del fondo y NIDO contestaba que no tenía guía.
 *
 * Es un rescate: solo se mira cuando ninguna guía salió elegida
 * (guideAnswerRun.ts). Las marcadas mandan también sobre lo elegido: quien se
 * tragó algo nombra el producto y quien tiene fuego en casa nombra el fuego, y
 * la búsqueda se iba a potabilizar agua con lejía y a encender una hoguera. Si la
 * frase pregunta qué es una cosa, ninguna: eso es de la enciclopedia.
 */
import { foldText } from "./packFacts";

const LIMB_ES = "(?:brazo|pierna|mano|pie|muneca|tobillo|dedos?|hueso|costillas?|clavicula|codo|rodilla|cadera|nariz)";
const LIMB_EN = "(?:arm|leg|hand|foot|wrist|ankle|finger|toe|bone|ribs?|collarbone|elbow|knee|hip|nose)";
const LIMB_PT = "(?:braco|perna|mao|pe|pulso|tornozelo|dedos?|osso|costelas?|clavicula|cotovelo|joelho|quadril|nariz)";
const TOXIC_ES = "(?:cloro|lejia|veneno|detergente|jabon|gasolina|insecticida|raticida|limpiador|(?:demasiad|much)[oa]s (?:pastillas|medicinas|medicamentos))";
const TOXIC_EN = "(?:bleach|poison|detergent|soap|gasoline|cleaner|chemicals?|(?:too many|a lot of|a bunch of) (?:pills|tablets|medicines?))";
const TOXIC_PT = "(?:agua sanitaria|veneno|detergente|sabao|gasolina|inseticida|produto de limpeza|muit[oa]s (?:comprimidos|remedios|pilulas)|remedios? demais)";

const HOME_ES = "(?:casa|cocina|edificio|departamento|apartamento|piso|cuarto|recamara|habitacion|garaje|cochera|sofa|colchon)";
const HOME_EN = "(?:house|home|kitchen|building|apartment|flat|room|bedroom|garage|couch|mattress)";
const HOME_PT = "(?:casa|cozinha|predio|apartamento|quarto|garagem|sofa|colchao)";

const BITER_ES = "(?:abeja|avispa|alacran|escorpion|arana|medusa|garrapata|serpiente|vibora|culebra|perro|gato|rata|murcielago)";

/** La clave de la guía de NIDO Esencial o NIDO Niños, y cómo lo dice la gente, sin acentos. Gana la primera. */
const SAID: ReadonlyArray<readonly [string, string, "manda"?]> = [
  ["esencial-rcp-adultos", "(?:no|ya no) respira(?! (?:bien|mejor))|no esta respirando|(?:dejo|paro) de respirar|(?:not|isnt|isn t|stopped) breathing(?! (?:well|right))|nao (?:esta )?respira(?:ndo)?(?! (?:bem|direito))|parou de respirar"],
  ["esencial-atragantamiento", "atragant|heimlich|(?:is|am|are) choking|engasgad[oa]|(?:se |esta )engasg|no (?:puede|puedo|logra) (?:ni )?toser|(?:cannot|cant|can t|can not) (?:even )?cough|nao (?:consegue|consigo|pode) (?:nem )?tossir"],
  ["esencial-ahogamiento", "ahogando en (?:el|la|un|una) (?:agua|mar|rio|playa|alberca|piscina|lago|tina)|(?:is|are|am) drowning|afogando|se afogou"],
  ["esencial-intoxicaciones-y-monoxido", `(?:trago|tomo|bebio|comio|trague|tome|bebi) (?:\\p{L}+ ){0,2}${TOXIC_ES}|(?:swallowed|drank|ate) (?:\\p{L}+ ){0,2}${TOXIC_EN}|took (?:\\p{L}+ )?(?:too many|a lot of|a bunch of) (?:pills|tablets|medicines?)|(?:engoliu|bebeu|tomou|comeu|engoli|bebi|tomei) (?:\\p{L}+ ){0,2}${TOXIC_PT}`, "manda"],
  ["esencial-intoxicaciones-y-monoxido", "intoxic|envenen|sobredosis|poisoned|overdosed?"],
  ["esencial-fracturas-y-esguinces", `(?:rompi|rompio|quebre|quebro|fracture|fracturo) (?:el|la|un|una|los|las) ${LIMB_ES}|fractura|hueso roto|esguince|torci el (?:tobillo|pie)|(?:broke|broken|fractured) (?:my|his|her|their|a|the) ${LIMB_EN}|broken ${LIMB_EN}|sprained|(?:quebrei|quebrou|fraturei|fraturou) (?:o|a|um|uma|os|as|meu|minha) ${LIMB_PT}|fratura|torci o (?:tornozelo|pe)`],
  ["esencial-mordeduras-y-picaduras", `(?:pico|mordio) (?:un|una) ${BITER_ES}|${BITER_ES} (?:me |lo |la |le |nos )?(?:pico|mordio)|(?:bee|wasp|hornet|scorpion|spider|jellyfish|tick|snake|dog|cat|rat|bat) (?:stung|bit)|(?:stung|bitten) by|(?:abelha|vespa|marimbondo|escorpiao|aranha|agua viva|cobra|cachorro|gato|rato|morcego) (?:me |o |a )?(?:picou|mordeu)|fui (?:picad|mordid)[oa]`],
  ["esencial-shock-y-desmayos", "desmay|(?:i|he|she|they) (?:fainted|passed out)|desmai"],
  ["esencial-nariz-ojos-dientes-oidos", "algo en (?:el|los|mi|mis) ojos?|something in (?:my|his|her|the) eyes?|(?:algo|alguma coisa) n[oa]s? (?:meus? )?olhos?"],
  ["esencial-perdido-y-senales-de-socorro", "(?:perdi|perdimos|perdid[oa]s?) en (?:el|la|un|una) (?:monte|bosque|montana|cerro|desierto|selva|campo|sierra)|lost in the (?:woods|forest|mountains?|desert|wilderness|jungle)|(?:perdi|perdemos|perdid[oa]s?) n[oa] (?:mata|mato|floresta|trilha|montanha|serra|deserto|selva)"],
  ["esencial-agua-potable", "(?:purific|potabiliz)\\p{L}* (?:el |la |a |o )?agua|agua potable|purify(?:ing)? (?:the |my )?water|water safe to drink|agua potavel"],
  ["esencial-incendio-casa", `(?:en|durante) (?:un|caso de) incendio (?!forestal|de (?:monte|bosque))|en caso de fuego|(?:salgo|salir|escapo|escapar|salimos) de un incendio (?!forestal)|(?:hay|tengo) (?:un )?(?:fuego|incendio) en (?:la|el|mi|tu) ${HOME_ES}|${HOME_ES} (?:se (?:esta )?(?:quema|quemando|incendia|incendiando|incendio|prendio) |en llamas)|se (?:(?:me|nos|le) )?(?:esta )?(?:quemando|incendiando|incendia|incendio) (?:la|el|mi|su) ${HOME_ES}|(?:what (?:do|should) (?:i|we|you) do|what to do|(?:escape|survive|act|trapped|caught|stuck)) (?:in|during) a (?:house )?fire (?:$|at |in |inside |if )|${HOME_EN} (?:is|caught) (?:on )?fire|(?:theres|there s|there is) a fire in (?:the|my) ${HOME_EN}|(?:num|em um|durante um|em caso de) incendio (?!florestal|n[ao] (?:mata|floresta))|em caso de fogo|(?:saio|sair|escapo|escapar|saimos) de um incendio (?!florestal)|${HOME_PT} (?:(?:esta )?pegando fogo|pegou fogo|em chamas)`, "manda"],
  ["esencial-salud-mental-y-estres", "(?:estoy|me siento|ando) (?:\\p{L}+ )?(?:triste|deprimid[oa]|estresad[oa]|ansios[oa]|angustiad[oa]|agobiad[oa])|(?:i am|im|i m|i feel) (?:\\p{L}+ )?(?:sad|depressed|stressed|anxious|overwhelmed)|(?:estou|me sinto|ando) (?:\\p{L}+ )?(?:triste|deprimid[oa]|estressad[oa]|ansios[oa]|angustiad[oa])"],
  ["ninos-golpes-caidas", "vomit\\p{L}* .{0,40}(?:caer|caida|cayo|golpe|fall|fell|hit (?:his|her|the)|cair|caiu|queda|batida|bater)"],
  ["ninos-deshidratacion", "(?:fontanela|mollera) hundida|moleira (?:a?fundada|funda)|sunken (?:fontanelle|fontanel|soft spot)"],
];
const RULES = SAID.map(([key, said, leads]) => ({ key, said: new RegExp(` (?:${said})`, "u"), leads: leads !== undefined }));

/** «¿Qué es una fractura?», «historia de…»: pide saber, no ayuda. La mollera hundida solo la pregunta quien la está viendo. */
const ABOUT = /^ (?:que (?:es|son|significa)|what (?:is|are|does)|o que (?:e|sao|significa)|quien|who|quem|historia|history) /;

/** `leads`: solo las que mandan también sobre la guía que eligió la búsqueda. */
export function guideForStatement(text: string, leads = false): string | null {
  const t = foldText(text ?? "");
  const hit = RULES.find((r) => (r.leads || !leads) && r.said.test(t))?.key ?? null;
  return hit && ABOUT.test(t) && hit !== "ninos-deshidratacion" ? null : hit;
}
