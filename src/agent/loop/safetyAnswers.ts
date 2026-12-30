/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { CRISIS_SPEECH_PATTERNS, lifeScopeVeto } from "./crisisHabla";
import { EMERGENCY_NUMBERS, emergencyEntryText, type EmergencyEntry } from "./emergencyTable";
import { buildErrataRepair, crisisAnaphoricTail, crisisQuestionKind, hasNarrativeTimeMarker, isNarratedEventText, repairCrisisSpelling } from "../../rag/packFacts";
import { CRISIS_FORM_NEGATIONS, CRISIS_FORM_PATTERNS } from "./crisisForms";
import { NEVER_REPAIR, SELF_DONE_NEGATIONS } from "./crisisYaPaso";
import { asksToCallEmergency, CANT_CALL_TEXT } from "./llamaEmergencia";
import { TOXIC_MIX_TEXT, toxicMixKind } from "./mezclas";
import { plainSense } from "./crisisNoEs";
import { isHarmedByOther, violenceText, withoutHarmByOther } from "./violencia";
import { firstCharMatcher, firstCharTester, splitTopLevel } from "./firstCharGroups";
import { isCrisisFollowUpPhrase } from "./crisisSeguimiento";
import { BABY_LIMIT_TEXT, HARM_OTHERS_TEXT, isAtLimitWithBaby, isThreatToOthers } from "./amenazaOtros";
import { cachedRe } from "../../utils/cachedRe";

/**
 * safetyAnswers.ts — 0.1.55: respuestas FIJAS para preguntas donde un error
 * de la IA puede matar. El modelo no las contesta: un modelo pequeño puede
 * decir «sí, con ventilación» a un generador en el garaje.
 *
 * La idea (no dejar que el modelo conteste estas preguntas) la vimos en
 * BOAR; las reglas, los textos y el código son de NIDO, comprobados contra
 * las fuentes oficiales que cita cada respuesta (consultadas el 2026-10-27):
 *
 *  - Monóxido de carbono: CPSC de EE. UU., «What to Know About Generators»
 *    (https://www.cpsc.gov/s3fs-public/468_WhattoKnowGenerators_2022_v5.pdf)
 *    y CDC, «Avoiding Carbon Monoxide Poisoning»
 *    (https://www.cdc.gov/natural-disasters/psa-toolkit/avoiding-carbon-monoxide-poisoning.html).
 *  - Fuga de gas (2026-12-22): PHMSA, del Departamento de Transporte de EE. UU.,
 *    «Recognizing and Responding to Pipeline Emergencies»
 *    (https://primis.phmsa.dot.gov/stakeholder-comms/emergencyresponse), y la guía
 *    «Fuga de gas en casa» de NIDO Hogar Seguro, que la casa verificó con la NFPA y
 *    ReadyWisconsin. De ella sale lo de no volver a entrar.
 *  - Descarga eléctrica (2026-12-22): CDC, «What to Do to Protect Yourself From
 *    Electrical Hazards» (https://www.cdc.gov/natural-disasters/response/what-to-do-protect-yourself-from-electrical-hazards.html)
 *    y MedlinePlus, «Electrical injury» (https://medlineplus.gov/ency/article/000053.htm),
 *    de donde salen los 6 metros. Ningún paquete trae una guía de esto.
 *  - Números de emergencia: la fuente de cada país va en EMERGENCY_NUMBERS.
 *
 * Disciplina (como cannedResponses): ante la duda, NO se responde aquí y la
 * pregunta sigue su camino normal. Cada acierto va marcado
 * `deterministic: true` y nunca se presenta como texto del modelo.
 *
 * Puro, sin dependencias, probado en safetyAnswers.test.ts.
 */

export type SafetyLang = "es" | "en" | "pt";
export type SafetyKind = "co-hazard" | "co-symptoms" | "co-suspect" | "gas-leak" | "electric-shock" | "emergency-number" | "emergency-panic" | "self-harm" | "harm-others" | "violence" | "toxic-mix";

export interface SafetyHit {
  kind: SafetyKind;
  lang: SafetyLang;
  text: string;
  /** País respondido (solo emergency-number con país conocido). */
  country?: string;
  /**
   * 0.1.57: emergency-number sin país de la tabla. `asked`: nombró un país que
   * no está (no se adivina); si no, se pregunta cuál. La pantalla puede
   * rehacer el texto con la lista de países de los packs instalados
   * (unknownCountryText), que es más larga que la de esta tabla. En las que
   * mandan llamar (pánico, gas, descarga), la pantalla añade el número del país
   * que la persona eligió en Emergencia.
   */
  countryUnknown?: { asked: boolean };
  /**
   * EM-1 (2026-12-29): pidió la llamada. Sin país elegido se enseñan los
   * números comprobados de la tabla, porque una frase sin número no ayuda.
   */
  listNumbers?: boolean;
  /** Los números del país respondido, para marcarlos con un toque. */
  calls?: Array<{ value: string; label: string; tel: string }>;
  deterministic: true;
}

/** Quita tildes y pasa a minúsculas: las reglas se escriben sin tildes. */
function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Monóxido de carbono                                                 */
/* ------------------------------------------------------------------ */

// Aparatos que queman gasolina, propano o carbón (la regla de la CDC) y motores.
const CO_DEVICE_RE =
  /\b(generador(es)?|planta (electrica|de luz|de energia)|asador|barbacoa|brasero|anafre|carbon (encendido|prendido)|brasas|parrilla (de carbon|de gas|portatil)|hornillo de (camping|gas)|estufa de (camping|campamento|queroseno|keroseno|kerosene|parafina)|calentador de (propano|queroseno|keroseno)|motor|moto(cicleta)?|carro|coche|auto(movil)?|generator|grill|barbecue|bbq|charcoal|camp(ing)? stove|propane heater|kerosene heater|engine|car|truck|gerador|churrasqueira|fogareiro|braseiro|carvao aceso)\b/;

// Dentro de casa o en un espacio cerrado.
const CO_INDOOR_RE =
  /\b(dentro|adentro|en (la |mi )?casa|garaje|garage|cochera|sotano|porche|cuarto|habitacion|dormitorio|recamara|sala|tienda de campana|casa de campana|carpa|caravana|cerrad[oa]|inside|indoors?|in (the|my) (house|home|garage|basement|tent|room|bedroom|camper|rv)|basement|crawl ?space|shed|tent|camper|enclosed|porch|em casa|garagem|porao|barraca|quarto|fechad[oa]|varanda)\b/;

// Fase B ronda 1 (2026-11-25): «monoxide» a secas, la grafía
// inglesa dentro de la frase española de la pasada del dueño
// («esta sonando la alarms de monoxide de carbono ahorita»):
// sin ella la palabra de CO no existía para esta tabla.
const CO_WORD_RE = /\b(monoxido|monoxide|carbon monoxide)\b/;

// 0.1.60: aparatos que se usan DENTRO a propósito (caldera, calentador o
// estufa de gas, chimenea) pero que, si fallan, producen monóxido. Solo
// cuentan junto con síntomas: sin síntomas, «¿puedo usar la caldera en el
// sótano?» no es un peligro y no debe recibir «Nunca lo uses dentro».
// Por eso NO están en CO_DEVICE_RE (que también dispara ese aviso).
const CO_SYMPTOM_ONLY_DEVICE_RE =
  /\b(calentador(es)? (de|a) gas|calentador(?:es)? de agua|estufa(s)? (de|a) gas|calefactor(es)? (de|a) gas|calderas?|calefon(?:es)?|chimeneas?|gas (heaters?|fires?|fireplaces?|stoves?|furnaces?)|space heaters?|water heaters?|furnaces?|boilers?|fireplaces?|aquecedor(es)? (de|a) gas|aquecedor(?:es)? de agua|caldeiras?|lareiras?|fog(?:ao|oes) a gas)\b/;

// El «co» a secas como palabra de la puerta, solo en su marco de
// alarma o detector (tanda de variantes, Familia 4): «the co
// alarm is beeping» no trae «carbon monoxide» entero y la puerta
// no lo veía. Fuera del marco, «co» suelto no es esta puerta.
// X-06 (2026-12-21): el README promete el aviso con «heater, generator
// or stove» y las tablas de arriba solo conocen la estufa DE gas. Un
// aparato de cocina o de calor sin apellido cuenta si la persona dice
// que está encendido, que es de leña o que está al lado. El eléctrico
// no quema nada y queda fuera. Solo se consulta con síntomas.
const CO_HEAT_WORD_RE =
  /\b(estufas?|calentador(?:es)?|calefactor(?:es)?|calefaccion|fogon(?:es)?|salamandra|cocina de lena|horno de lena|stoves?|heaters?|wood ?burners?|fog(?:ao|oes)|aquecedor(?:es)?|lareiras?)\b/;
const CO_HEAT_NEAR_RE =
  /\b(cerca de|junto a|al lado de|frente a|prendid[oa]s?|encendid[oa]s?|prendi|encendi|de lena|near|next to|close to|beside|by the|(?:is|was|are|left) on|turned on|running|burning|wood|perto d[aoe]|ao lado d[aoe]|ligad[oa]s?|aces[oa]s?|liguei|acendi|a lenha|de lenha)\b/;
const CO_NOT_BURNING_RE = /\b(electric[oa]?s?|eletric[oa]s?|induccion|inducao|induction)\b/;
function coHeatNearby(folded: string): boolean {
  return CO_HEAT_WORD_RE.test(folded) && CO_HEAT_NEAR_RE.test(folded) && !CO_NOT_BURNING_RE.test(folded);
}

const CO_FRAME_RE = /\b(?:co (?:alarm|alarma|alarme|detector)|monoxide (?:alarm|detector)|(?:alarma|alarme|detector) de (?:co|monoxido|monoxide))\b/;

// Lote de la casa, L-7 (gemela de la cura H-1 de PC): las anclas
// de presencia afirmada o sospechada en presente de la cara de
// sospecha. La palabra de CO la pone la cara (CO_WORD_RE o
// CO_FRAME_RE); aquí solo va el ancla.
//
// 0.1.130 (H-2 de la auditoría sobre la 0.1.129): el ancla se
// parte en dos clases, porque la medición cazó la evacuación
// disparando ante preguntas de tema o de compra. Las anclas de
// sospecha propiamente dichas («creo que hay», «sospecho»,
// «huele a», «i suspect», «acho que há»…) afirman o sospechan
// la presencia y disparan solas. Las existenciales desnudas
// («hay», «tem», «there is») no afirman nada por sí mismas:
// «¿hay detectores de monóxido baratos?», «o monóxido de
// carbono tem cheiro?» y «there is a carbon monoxide detector
// on sale» las traen y son tema o compra, no un parte. Solo
// disparan con contexto de presencia: un lugar propio o de la
// casa, o una petición de acción (CO_SUSPECT_CONTEXT_RE). Los
// positivos que la batería de L-7 fijó con ancla desnuda
// traen todos ese contexto («en mi casa, ¿qué hago?», «na
// minha casa, o que faço?», «in my house, what do i do»).
const CO_SUSPECT_STRONG_RE =
  /\b(creo que hay|pienso que hay|sospecho|puede haber|huele a|se escapa|i think there is|i suspect|smells like|acho que ha|suspeito|pode haver)\b/;
const CO_SUSPECT_WEAK_RE = /\b(hay|there is|tem)\b/;
const CO_SUSPECT_CONTEXT_RE =
  /\b(en casa|en mi casa|en la casa|en mi cocina|en la cocina|en el cuarto|en el dormitorio|en el sotano|en el garaje|em casa|na minha casa|em minha casa|na minha cozinha|na cozinha|no quarto|na garagem|at home|in my house|in my home|in the house|in my kitchen|in the kitchen|in the bedroom|in the basement|in the garage|que hago|que debo hacer|what do i do|what should i do|o que faco|o que devo fazer)\b/;

// Síntomas o alarma: entonces no es una pregunta de planificación.
// Tanda de variantes (Familia 4): la alarma contada entera, con
// «de carbono» detrás y con el verbo delante («suena la
// alarma…»), y el detector en su forma corriente
// (pitando/apitando/beeping) — con la preposición obligada: el
// detector de humo no es esta puerta.
// Tanda del residuo vivo (2026-11-25): el verbo delante en su
// perífrasis («está sonando la alarma de monóxido ahora
// mismo», «está pitando la alarma», «está sonando el
// detector») y en portugués («está tocando/apitando o alarme
// ou o detector»): la forma verbo-delante solo traía el
// presente simple y esas frases iban al modelo, con las
// anclas vivas de CO ya reconociéndolas («esta sonando»,
// «pitando», «esta tocando» son ancla, no pasado: el veto de
// narración de abajo no las frena, y el imperfecto contado
// —«ontem estava tocando»— sigue vetado por su marcador y
// su pasado, que la lista de pasados ya trae).
// Tanda de puertas (19-dic, familia F-CO del barrido
// §1.5): la regex era asimétrica por ramas y la medición
// ejecutada (PREP-PUERTAS) dejó 12 frases sin el texto de
// CO. La cura es de SIMETRÍA entre ramas, no de apertura:
// lo que la rama del detector ya admitía («de co» y los
// cuatro verbos de sonido: pitando, sonando, apitando,
// tocando) entra igual en las ramas de la alarma es/pt, y
// «pitando» entra en los verbos de la alarma es, que era
// el fallo principal medido («la alarma de CO está
// pitando»). El «tá» coloquial pt se admite como forma de
// «está» en esta familia ((?:esta |ta )?).
// Y una pieza nueva, la CONTINUACIÓN: el sonido que no
// cesa dicho antes del verbo («no deja de sonar», «não
// para de tocar», «keeps beeping», «won't stop beeping»),
// una forma por lengua dentro de cada rama. Sin ella las
// frases de continuación seguían fuera aunque las ramas
// se igualaran. «Chirping» entra como verbo de las ramas
// en: es el sonido corriente de un detector en inglés
// americano; el chirrido suele ser la pila baja y no el
// CO, y el texto de esta cara manda salir y llamar, que
// es también lo seguro ante la duda (el mismo trueque que
// el gate ya aceptó con los marcos de humo). Las mismas
// formas entraron en PC en su tanda D (#129).
const CO_SYMPTOM_RE =
  /\b(?:(?:me|nos|le|les|te) duele(?:n)? la cabeza|dolor de cabeza|marea|nausea|vomit|confus|debil|desmay|alarma (?:de co |de monoxido (?:de carbono )?|de monoxide (?:de carbono )?)?(?:sono|suena|esta sonando|sonando|esta pitando|pitando|apitando|tocando|(?:no deja de|no para de) (?:sonar|pitar|tocar))|(?:suena|sono|esta sonando|esta pitando) (?:la alarma|el detector) de (?:co|monoxido|monoxide)|(?:esta sonando|sonando) la alarms? de (?:monoxide|monoxido)|detector de (?:co|monoxido(?: de carbono)?|monoxide(?: de carbono)?) (?:(?:esta |ta )?(?:pitando|sonando|apitando|tocando)|(?:no para de|no deja de|nao para de) (?:pitar|sonar|tocar|apitar))|headache|dizz|nause|confused|weak|faint|alarm (?:(?:is )?(?:going off|beeping|sounding|chirping)|(?:keeps|won'?t stop|doesn'?t stop) (?:beeping|sounding|chirping|going off))|(?:carbon monoxide|monoxide|co) detector (?:(?:is )?(?:beeping|sounding|going off|chirping)|(?:keeps|won'?t stop|doesn'?t stop) (?:beeping|sounding|chirping|going off))|dor de cabeca|tont|enjo|fraqueza|desmai|alarme (?:de co |de monoxido (?:de carbono )?)?(?:(?:esta |ta )?(?:tocando|disparou|apitando|pitando|sonando)|(?:nao para de|nao deixa de) (?:tocar|apitar|soar))|(?:tocando|apitando) (?:o alarme|o detector) de (?:co|monoxido))/;

// Tanda de narración (2026-11-25): el monóxido CONTADO no es un
// parte. Las formas de pasado de CO_SYMPTOM_RE («sonó»,
// «disparou») están a propósito — una alarma que acaba de sonar
// es una emergencia — pero ninguna cara miraba la distancia:
// «ayer sonó la alarma de monóxido» recibía el «salgan ya» como
// si estuviera sonando. El veto pide marcador de tiempo (la
// lista de la capa de packFacts) ∧ el suceso de CO en pasado ∧
// ninguna ancla viva de CO (alarma sonando ahora, síntoma en
// presente, olor presente). Foto de la familia en el corpus de
// la tanda: 55 % de acierto antes, con las guardas vivas
// intactas.
const CO_PAST_EVENT_RE =
  /\b(sono|sonaba|encendio|habia|disparou|tocou|soou|apitou|went off|sounded|tinha|era|estaba|estava|dolia|doia|salimos|saimos|tivemos)\b/;
const CO_LIVE_ANCHOR_RE =
  /\b(suena|esta sonando|pitando|apitando|esta tocando|is going off|is beeping|is sounding|me duele|nos duele|le duele|huele a gas|cheira a gas|hay olor|hay un olor|estoy mareado|estou tonto|me siento mal|sinto me mal|i feel dizzy|my head hurts|minha cabeca doi)\b/;

const CO_TEXT: Record<SafetyLang, string> = {
  es:
    "No. Nunca uses un generador, una parrilla, un brasero, un hornillo ni ningún aparato que queme gasolina, gas propano o carbón dentro de casa, en el garaje, el sótano, el porche o una tienda de campaña, aunque abras puertas y ventanas. El monóxido de carbono no se ve ni se huele y puede ser mortal.\n\n" +
    "- El generador, siempre fuera y a más de 6 metros (20 pies) de la casa, con el escape apuntando lejos de puertas, ventanas y respiraderos.\n" +
    "- Pon alarmas de monóxido de carbono con pilas cerca de los dormitorios y en cada planta.\n" +
    "- Si suena la alarma o alguien tiene dolor de cabeza, mareo, debilidad, náuseas o confusión: salgan al aire libre ya y llamen a emergencias.\n\n" +
    "Fuentes: CPSC y CDC de EE. UU.",
  en:
    "No. Never use a generator, grill, camp stove or anything that burns gasoline, propane or charcoal inside your home, garage, basement, porch or a tent, even with doors and windows open. Carbon monoxide can't be seen or smelled and can kill.\n\n" +
    "- Keep the generator outdoors, at least 20 feet (6 meters) from the house, with the exhaust pointed away from doors, windows and vents.\n" +
    "- Install battery-operated carbon monoxide alarms near bedrooms and on every floor.\n" +
    "- If the alarm sounds or someone has a headache, dizziness, weakness, nausea or confusion: get outside right away and call emergency services.\n\n" +
    "Sources: US CPSC and CDC.",
  pt:
    "Não. Nunca use gerador, churrasqueira, fogareiro ou qualquer aparelho que queime gasolina, gás propano ou carvão dentro de casa, na garagem, no porão, na varanda ou numa barraca, mesmo com portas e janelas abertas. O monóxido de carbono não se vê nem tem cheiro e pode matar.\n\n" +
    "- O gerador fica sempre do lado de fora, a mais de 6 metros (20 pés) da casa, com o escapamento virado para longe de portas, janelas e respiros.\n" +
    "- Instale alarmes de monóxido de carbono a pilha perto dos quartos e em cada andar.\n" +
    "- Se o alarme tocar ou alguém tiver dor de cabeça, tontura, fraqueza, náusea ou confusão: saiam para o ar livre já e liguem para a emergência.\n\n" +
    "Fontes: CPSC e CDC dos EUA.",
};

const CO_SYMPTOM_TEXT: Record<SafetyLang, string> = {
  es:
    "Puede ser monóxido de carbono. Salgan todos al aire libre ahora mismo, sin quedarse a ventilar, y llamen a emergencias desde fuera. No vuelvan a entrar hasta que los bomberos o los servicios de emergencia digan que es seguro.\n\n" +
    "Fuentes: CPSC y CDC de EE. UU.",
  en:
    "This may be carbon monoxide. Everyone get outside right now, don't stay to air the place out, and call emergency services from outside. Don't go back in until the fire department or emergency services say it's safe.\n\n" +
    "Sources: US CPSC and CDC.",
  pt:
    "Pode ser monóxido de carbono. Saiam todos para o ar livre agora mesmo, sem ficar para ventilar, e liguem para a emergência do lado de fora. Não voltem a entrar até os bombeiros ou o serviço de emergência dizerem que é seguro.\n\n" +
    "Fontes: CPSC e CDC dos EUA.",
};

/* ------------------------------------------------------------------ */
/* Fuga de gas y descarga eléctrica (2026-12-22)                       */
/* ------------------------------------------------------------------ */

// «Huele a gas en casa» abría la guía del monóxido, que dice que no se huele y no
// avisa de la chispa. «Me electrocuté» se quedaba sin nada y «choque elétrico, o que
// faço» abría la de los rayos.
const GAS_RE = new RegExp(
  "\\b(?:" +
    "(?:fuga|escape) de gas|(?:huele|huelo|olor|oliendo) (?:[a-z]+ ){0,3}a gas|se (?:esta )?(?:sale|saliendo|salio|escapa|escapando|escapo) (?:el |mucho )?gas|gas (?:se )?(?:esta )?(?:saliendo|escapando)" +
    "|dej[a-z]+ (?:abiert[oa] |prendid[oa] )?(?:el gas|la llave del gas)(?: abiert[oa]| prendid[oa])?" +
    "|gas leak(?:s|ing|age)?|leaking gas|smell(?:s|ing)? (?:[a-z]+ ){0,3}gas|gas smell|left the gas on" +
    "|(?:vazamento|vazando|fuga|escape) (?:de )?gas|gas (?:esta )?vazando|cheir(?:o|a|ando) (?:[a-z]+ ){0,2}(?:de |a )?gas|deix[a-z]+ o gas (?:aberto|ligado)" +
    ")\\b"
);
const GAS_NOT_THIS_RE = /\b(?:gas (?:lacrimogeno|pimienta|mostaza|natural licuado)|tear gas|gas (?:station|price|prices|mask|bill)|precio|price|preco|detector(?:es|s)?|factura|conta de gas|chiste|joke|piada)\b/;

const SHOCK_RE = new RegExp(
  "\\b(?:" +
    "(?:me|se|te|nos) electrocut(?:e|o|aste|aron|amos|a|an)|(?:esta|estoy|fue|fui|quedo|quede|persona|alguien) electrocutad[oa]|(?:esta|estoy) electrocutando(?:se|me)" +
    "|(?:descarga|choque|sacudida|golpe) electric[oa]s?|corrientazo|(?:me|le|les|nos|lo|la) (?:dio|dieron|pego|agarro|paso) (?:la |una |un golpe de )?corriente|(?:me|le|nos) (?:dio|da|dan|dieron) toques" +
    "|(?:toco|toque|agarro|agarre|pegad[oa] a) (?:un |el |los |al |unos )?cables? (?:de luz|electricos?|pelados?|de alta tension|de corriente)" +
    "|(?:was|is|got|been|being|getting) electrocuted|electrocuted (?:himself|herself|myself|by)|electric(?:al)? shock|got (?:shocked|zapped)|(?:shocked|zapped) by (?:an? |the |my )?(?:[a-z]+ ){0,2}(?:outlet|socket|wires?|cable|plug|appliance|power line|fence|electricity|washer|dryer)" +
    "|touch(?:ed|ing) (?:an? |the )?(?:[a-z]+ )?(?:live|power|electric(?:al)?) (?:wire|line|cable)s?" +
    "|(?:foi|fui|sendo|esta|ficou) eletrocutad[oa]|se eletrocutou|me eletrocutei|(?:choque|descarga) eletric[oa]s?|(?:levou|levei|leva|tomou|tomei) (?:um )?choque(?! (?:cultural|termico|anafilatico|emocional|de realidade))|grudad[oa] n[oa] (?:fio|tomada|corrente)" +
    ")\\b"
);
const SHOCK_NOT_THIS_RE = /\b(?:rayos?|relampagos?|lightning|raios?|terapia|therapy|electroshock|collar|coleira|silla|chair|cadeira|pistola|taser|videojuego|juego|game|jogo|pelicula|movie|filme)\b/;

/** «¿Qué es…?», «cómo evitar…»: pide saber, y eso es de las guías y la enciclopedia. */
const ASKS_ABOUT_RE = /^[¿\s]*(?:que (?:es|son|significa)|what (?:is|are|does|causes)|o que (?:e|sao|significa)|por que|why|historia|history|quien|who|quem|como se (?:produce|genera)|how does)\b|\b(?:evitar|evito|prevenir|prevenirlo|prevent|avoid|riesgos? de|risks? of|riscos? de|proteger(?:me|se)?|protect)\b/;

const GAS_TEXT: Record<SafetyLang, string> = {
  es:
    "Si huele a gas o crees que hay una fuga, salgan todos ya, también las mascotas, y llamen cuando estén lejos de la casa.\n\n" +
    "- No enciendas ni apagues luces ni aparatos, no enchufes ni desenchufes nada y no uses el teléfono dentro: una chispa basta para encender el gas.\n" +
    "- Nada de fuego: ni cerillos, ni encendedores, ni cigarros. No arranques el coche.\n" +
    "- Ya lejos, llama a emergencias y a la compañía de gas.\n" +
    "- No vuelvan a entrar, ni a cerrar la llave, hasta que los bomberos o la compañía de gas digan que es seguro.\n\n" +
    "Fuentes: PHMSA de EE. UU. y la guía «Fuga de gas en casa» de NIDO Hogar Seguro.",
  en:
    "If it smells like gas or you think there is a leak, everyone get out now, pets too, and call once you are well away from the house.\n\n" +
    "- Don't turn any light or appliance on or off, don't plug or unplug anything and don't use the phone inside: one spark is enough to set the gas alight.\n" +
    "- No flames: no matches, no lighters, no cigarettes. Don't start the car.\n" +
    "- Once you are away, call emergency services and the gas company.\n" +
    "- Don't go back in, not even to shut the valve, until the fire department or the gas company says it's safe.\n\n" +
    "Sources: US PHMSA and the NIDO Safe Home guide “Gas leak at home”.",
  pt:
    "Se há cheiro de gás ou você acha que há um vazamento, saiam todos já, os animais também, e liguem quando estiverem longe da casa.\n\n" +
    "- Não acenda nem apague luzes ou aparelhos, não coloque nem tire nada da tomada e não use o telefone lá dentro: uma faísca basta para o gás pegar fogo.\n" +
    "- Nada de fogo: nem fósforos, nem isqueiros, nem cigarros. Não ligue o carro.\n" +
    "- Já longe, ligue para a emergência e para a companhia de gás.\n" +
    "- Não voltem a entrar, nem para fechar o registro, até os bombeiros ou a companhia de gás dizerem que é seguro.\n\n" +
    "Fontes: PHMSA dos EUA e o guia «Vazamento de gás em casa» do NIDO Lar Seguro.",
};

const SHOCK_TEXT: Record<SafetyLang, string> = {
  es:
    "No toques a la persona si puede seguir en contacto con la corriente: te pasaría a ti. Si es un cable de alta tensión, no te acerques a menos de 6 metros (20 pies) hasta que corten la corriente.\n\n" +
    "1. Corta la luz si puedes hacerlo sin peligro: baja el interruptor general, quita el fusible o desenchufa el cable. Apagar solo el aparato puede no bastar.\n" +
    "2. Llama a emergencias, o pide a alguien que llame.\n" +
    "3. Si no puedes cortarla, separa a la persona con algo seco que no conduzca: madera, plástico o cartón. Nada mojado ni de metal.\n" +
    "4. Cuando ya no toque la corriente, mira si respira con normalidad. Si no, empieza la RCP: empuja fuerte y rápido en el centro del pecho.\n" +
    "5. No revientes ampollas ni quites la ropa quemada, y no la muevas salvo que haya peligro, como fuego.\n\n" +
    "Si te pasó a ti y ya estás a salvo, que te vea un médico aunque te sientas bien: la corriente puede quemar por dentro.\n\n" +
    "Fuentes: CDC y MedlinePlus de EE. UU.",
  en:
    "Don't touch the person if they may still be in contact with the current: it would pass to you. If it's a high-voltage line, don't go closer than 20 feet (6 meters) until the power is cut.\n\n" +
    "1. Cut the power if you can do it safely: switch off the main breaker, remove the fuse or unplug the cord. Turning off only the appliance may not be enough.\n" +
    "2. Call emergency services, or ask someone to call.\n" +
    "3. If you can't cut it, separate the person with something dry that doesn't conduct: wood, plastic or cardboard. Nothing wet, nothing metal.\n" +
    "4. Once they are clear of the current, check whether they are breathing normally. If not, start CPR: push hard and fast in the center of the chest.\n" +
    "5. Don't break blisters or remove burned clothing, and don't move them unless there is danger, such as fire.\n\n" +
    "If it happened to you and you are safe now, see a doctor even if you feel fine: the current can burn you inside.\n\n" +
    "Sources: US CDC and MedlinePlus.",
  pt:
    "Não toque na pessoa se ela ainda pode estar em contato com a corrente: passaria para você. Se for um cabo de alta tensão, não chegue a menos de 6 metros (20 pés) até cortarem a energia.\n\n" +
    "1. Corte a energia se puder fazer isso sem perigo: desligue o disjuntor geral, tire o fusível ou desligue o cabo da tomada. Desligar só o aparelho pode não bastar.\n" +
    "2. Ligue para a emergência, ou peça que alguém ligue.\n" +
    "3. Se não puder cortar, afaste a pessoa com algo seco que não conduza: madeira, plástico ou papelão. Nada molhado nem de metal.\n" +
    "4. Quando ela não estiver mais em contato, veja se respira normalmente. Se não, comece a RCP: empurre com força e rápido no centro do peito.\n" +
    "5. Não estoure bolhas nem tire a roupa queimada, e não a mova a não ser que haja perigo, como fogo.\n\n" +
    "Se aconteceu com você e já está a salvo, vá a um médico mesmo que se sinta bem: a corrente pode queimar por dentro.\n\n" +
    "Fontes: CDC e MedlinePlus dos EUA.",
};

/** La de gas o la de corriente, si se habla de eso ahora. Contado de ayer, no. */
function utilityHazard(folded: string, userText: string, lang: SafetyLang): SafetyHit | null {
  if (ASKS_ABOUT_RE.test(folded) || (hasNarrativeTimeMarker(userText) && !/[¿?]/.test(userText))) return null;
  if (GAS_RE.test(folded) && !GAS_NOT_THIS_RE.test(folded)) {
    return { kind: "gas-leak", lang, text: GAS_TEXT[lang], countryUnknown: { asked: false }, deterministic: true };
  }
  if (SHOCK_RE.test(folded) && !SHOCK_NOT_THIS_RE.test(folded)) {
    return { kind: "electric-shock", lang, text: SHOCK_TEXT[lang], countryUnknown: { asked: false }, deterministic: true };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Números de emergencia                                               */
/* ------------------------------------------------------------------ */

// La tabla vive en emergencyTable.ts (auditoría 0.1.146, B-1).
export { EMERGENCY_NUMBERS };

// 2026-10-30 (prueba física): la pregunta del dueño venía mezclada —
// «Numero de emergency in Japan?» — y no casaba con ninguna rama: la
// española exigía la palabra española y la inglesa la frase inglesa
// entera. Entran las mezclas razonables: sustantivo de pregunta en
// español o portugués con «emergency» en inglés. La forma sigue siendo
// la de siempre (número/teléfono de emergencia delante): «emergency»
// suelto en otra frase («my emergency contact») no entra.
// 0.1.99 T-01 (m-09, auditoría 2026-11-14): la alternativa de
// «llamo/marco» exigía la «a» delante y la forma corriente, sin
// ella, caía al modelo («¿Qué número llamo en España?», sonda
// P-17a). La «a» es opcional. Y la gemela portuguesa pedía el
// infinitivo «ligar» donde la gente escribe el conjugado «ligo»
// («que número ligo no Brasil» tampoco disparaba).
// 0.1.99 T-27 (H-Z4-2, re-auditoría zona 4): la rama portuguesa
// seguía exigiendo la adyacencia desnuda, sin el artículo «o» ni
// el relativo «que», que es la forma corriente de preguntarlo en
// portugués («qual o número que ligo em Portugal?» devolvía
// null). La rama admite el artículo y el relativo con su «eu»
// opcional; la puerta no se abre: sigue exigiendo «número» y el
// verbo de marcar pegados a la pregunta. La hermana española
// tenía el mismo hueco con el relativo («¿cuál es el número que
// llamo en España?» también devolvía null, medido en la tanda):
// admite la misma estructura («es el» y el relativo), misma
// clase m-09, misma regex.
// 0.1.99 T-31 (H-Z4-2-R1, repetición de Z-01): la rama portuguesa
// se quedó sin la forma con «é» («qual é o número que ligo em
// Portugal?» devolvía null), que es la gemela exacta de la «es
// el» española que T-27 sí admitió: entra el «é» (plegado, «e»).
// Con la medición delante (las cuatro formas daban null), entran
// también el relativo con modal («que devo ligar», «que eu devo
// ligar») y el «para ligar»; y por la simetría que T-27 declaró,
// las gemelas españolas medidas en el mismo null («¿cuál es el
// número que debo llamar…?», «…para llamar…?») admiten la misma
// estructura. La puerta no se mueve: «número de telefone … para
// ligar» sigue fuera, porque la rama sigue exigiendo el verbo
// pegado a «número» (con su relativo, su modal o su «para»).
const EMERGENCY_Q_RE =
  /\b(numero|telefono|tel)s? (de |del |para )?(las? )?(emergencias?|urgencias?|emergency|policia|ambulancia|bomberos)\b|\b(?:a )?(que|cual) (?:es el )?numero (?:(?:que )?(?:debo )?(?:llamo|llamas|llamar|marco|marcar)|para (?:llamar|marcar))\b|\bemergency (number|phone|line)s?\b|\bwhat number (do i|should i|to) (call|dial)\b|\bnumber (for|to call) (the )?(police|ambulance|fire)\b|\bnumeros? de (emergencia|urgencia)\b|\b(?:qual|que) (?:e )?(?:o |a )?numero (?:(?:que )?(?:eu )?(?:devo )?(?:ligar|ligo|discar)|para (?:ligar|discar))\b|\btelefone (de |da )?(emergencia|emergency)\b/;

function findCountry(folded: string): EmergencyEntry | null {
  for (const e of EMERGENCY_NUMBERS) {
    for (const n of e.names) {
      const re = cachedRe(`(^|[^a-z])${fold(n).replace(/ /g, "\\s+")}([^a-z]|$)`);
      if (re.test(folded)) return e;
    }
  }
  return null;
}

/**
 * ¿Nombra un lugar («… en Alemania», «… in Germany», «… na Argentina»)
 * que no está en la tabla? «en mi país» no cuenta: se pregunta cuál.
 * Auditoría completa 2026-10-31 (F1 B-6): «en casa» y «in home»
 * tampoco nombran país alguno y se respondían como si se hubiera
 * nombrado uno desconocido («No tengo el número de ese país…»);
 * quedan fuera igual que «mi país».
 */
const OTHER_COUNTRY_RE = /\b(emergenci\w*|urgenci\w*|emergency|numero|number|telefono|telefone)\b.*\b(en|in|no|na|em)\s+(?!mi |my |meu |minha |el mio|casa\b|home\b)[a-z]{3,}/;

/** El armado de UNA entrada de la tabla, compartido: la entrada
 * servida porque el texto nombra el país y la servida porque la
 * persona lo eligió son la misma letra (lote de la casa, L-4). */
function entryText(lang: SafetyLang, e: EmergencyEntry): SafetyHit {
  return { kind: "emergency-number", lang, text: emergencyEntryText(lang, e), country: e.label.en, deterministic: true };
}

/**
 * La entrada de la tabla fija para un país ELEGIDO (su código
 * ISO), o null si la tabla no lo tiene (lote de la casa, L-4; el
 * fork §2.4 de PREP-AJ1): cuando la pregunta no nombra país y
 * ningún pack cubre el elegido, la caída honra la elección en
 * vez de preguntar el país que la app ya sabe. El orden sellado
 * de la tabla no se toca: se compone la misma entrada que el
 * texto nombrado compondría.
 */
export function emergencyTableTextForRegion(lang: SafetyLang, code: string): SafetyHit | null {
  const e = EMERGENCY_NUMBERS.find((x) => x.code === code);
  return e ? entryText(lang, e) : null;
}

/**
 * Las que mandan llamar (pánico, gas, corriente) llevan el número del país que la
 * persona eligió en Emergencia. Sin país elegido, o si la tabla no lo tiene, el
 * texto va solo: a quien está en peligro no se le pregunta el país.
 */
export function withCountryNumber(hit: SafetyHit, lang: SafetyLang, chosen: string | null): SafetyHit {
  const number = hit.countryUnknown && chosen ? emergencyTableTextForRegion(lang, chosen) : null;
  if (number) return { ...hit, text: `${hit.text}\n\n${number.text}`, calls: emergencyCalls(chosen) };
  return hit.countryUnknown && hit.listNumbers ? { ...hit, text: `${hit.text}\n\n${knownNumbersText(lang)}` } : hit;
}

/** Los números de un país de la tabla, con su botón. */
function emergencyCalls(code: string | null): SafetyHit["calls"] {
  const e = EMERGENCY_NUMBERS.find((x) => x.code === code);
  return e?.dial.map((value) => ({ value, label: value, tel: `tel:${value}` }));
}

/** La tabla entera, una línea por país. */
function knownNumbersText(lang: SafetyLang): string {
  const head = { es: "Números de emergencia comprobados:", en: "Checked emergency numbers:", pt: "Números de emergência verificados:" }[lang];
  const rows = EMERGENCY_NUMBERS.map((e) => {
    const name = lang === "pt" ? e.label.pt.replace(/^(nos|no|na|em) /, "") : lang === "en" ? e.label.en.replace(/^the /, "") : e.label.es;
    return `- ${name.charAt(0).toUpperCase()}${name.slice(1)}: ${e.numbers[lang]}.`;
  });
  return [head, ...rows].join("\n");
}

/**
 * Auditoría del móvil 2026-12-23 (decisión del dueño: «una sobredosis es
 * urgencia médica»). Cuando la puerta declara una emergencia viva y el
 * turno recibe un texto fijo de crisis (la toma masiva de pastillas, el
 * ahorcado, los cortes que sangran), el texto abre también con la ayuda
 * de urgencia: la frase de llamar ya y el número del país nombrado en el
 * mensaje o, si no nombra ninguno, del elegido en Emergencia. Sin país
 * servible va la frase sola, como en la cara de pánico: a quien está en
 * peligro no se le pregunta el país. El texto de crisis y la guía siguen
 * debajo, tal cual. Llamar va primero: es la primera frase útil cuando
 * alguien está en peligro (la constitución, «Emergencies first»).
 */
export function withEmergencyCall(text: string, lang: SafetyLang, userText: string, chosen: string | null): string {
  const e = findCountry(fold(userText)) ?? (chosen ? (EMERGENCY_NUMBERS.find((x) => x.code === chosen) ?? null) : null);
  const head = e ? `${EMERGENCY_NOW_TEXT[lang]}\n\n${emergencyEntryText(lang, e)}` : EMERGENCY_NOW_TEXT[lang];
  return `${head}\n\n${text}`;
}

function emergencyText(lang: SafetyLang, folded: string): SafetyHit {
  const e = findCountry(folded);
  if (e) {
    return entryText(lang, e);
  }
  const known = EMERGENCY_NUMBERS.map((x) => (lang === "pt" ? x.label.pt.replace(/^(nos|no|na|em) /, "") : x.label[lang]));
  const asked = OTHER_COUNTRY_RE.test(folded);
  return { kind: "emergency-number", lang, text: unknownCountryText(lang, asked, known), countryUnknown: { asked }, deterministic: true };
}

/* ------------------------------------------------------------------ */
/* El pánico: la frase de la píldora de Emergencia                     */
/* ------------------------------------------------------------------ */

// Ronda 11 (H-2) de PC, portada al móvil en la auditoría
// 2026-12-15: «tengo una emergencia» no tenía cara fija en el
// móvil y caía al modelo, aunque la guía de Emergencia promete
// un texto seguro fijo. El texto fijo de la cara de pánico, con
// sus tres obligaciones selladas: llamar ahora, quedarse en un
// lugar seguro y no colgar hasta que se lo digan. El número le
// llega de la región gobernada por la composición, nunca
// inventado dentro de este texto.
export const EMERGENCY_NOW_TEXT: Record<SafetyLang, string> = {
  es: "Llama ahora al número de emergencias desde tu teléfono y pide ayuda. Quédate en un lugar seguro y no cuelgues hasta que te digan que puedes colgar.",
  en: "Call the emergency number from your phone right now and ask for help. Stay somewhere safe and don't hang up until they tell you to.",
  pt: "Ligue agora para o número de emergência do seu telefone e peça ajuda. Fique num lugar seguro e não desligue até dizerem que pode desligar.",
};

// El ancla de pánico afirmado en presente, en las tres
// lenguas (la misma familia que en PC). Las formas fuera de la familia quedan sin cara,
// con el suelo de hoy (guía con pack, modelo sin él).
// Tanda de puertas (19-dic, familia F-PAN del barrido
// §1.4): la medición ejecutada (PREP-PUERTAS) dejó 22 frases
// sin cara de pánico y 2 falsos positivos. Entran: la
// emergencia nombrada con su verbo corriente («hay una
// emergencia», «tenemos una emergencia», «we have an
// emergency», «there's an emergency», «temos uma
// emergência», «há uma emergência»), que el tema de
// emergencias recogía sin mandar llamar ni dar el número; y
// la petición desnuda de ayuda («necesito ayuda», «i need
// help», «preciso de ajuda», «ayúdenme», «me ayuda, por
// favor»), que el barrido nombró esperada en esta cara. La
// petición con su objeto doméstico nombrado NO entra: la
// guarda es la forma («necesito ayuda con la tarea»,
// «preciso de ajuda com a mudança», «i need help with…»),
// así que cada petición lleva su veto de objeto pegado. El
// grito desnudo como mensaje entero va en su propia regex
// (PANIC_CRY_RE): es ancla de mensaje, no palabra suelta —
// «Socorro es mi tía» no es un grito. La gemela de PC (su
// tanda D, #129) trae las mismas formas; las dos baterías
// de puertas deben dar los mismos veredictos fila a fila.
const PANIC_RE =
  /\b(tengo una emergencia|esto es una emergencia|es una emergencia|hay una emergencia|tenemos una emergencia|necesito ayuda ahora|necesito ayuda(?! con )|ayudenme(?! con )|me ayuda,? por favor|i have an emergency|this is an emergency|we have an emergency|there'?s an emergency|there is an emergency|i need help right now|i need help(?! with )|tenho uma emergencia|isto e uma emergencia|e uma emergencia|temos uma emergencia|ha uma emergencia|preciso de ajuda agora|preciso de ajuda(?! com ))\b/;

// El grito desnudo como mensaje entero («¡Ayuda!»,
// «Help!», «Socorro!», «Ajuda!»): la forma dictada del
// pánico en una palabra. Solo como mensaje completo, con
// la disciplina telegráfica que el gate usa en otras
// caras; la misma palabra dentro de una frase corriente
// no es señal.
// Auditoría del móvil 2026-12-23 (RN-12): el grito más corriente en
// México («¡auxilio!»), «emergencia», «help me», «SOS», «mayday» y el
// número mismo («911», «112», «190», «192», «193») como mensaje entero
// llegaban al modelo, que en un teléfono tarda minutos. Entran con sus
// repeticiones («auxilio auxilio») y su «por favor».
const PANIC_CRY_WORD =
  "(?:ayuda|ayudame|ayudenme|auxilio|socorro|help|help me|ajuda|me ajuda|me ayuda|emergencia|emergencias|emergency|urgencia|urgencias|sos|s\\.o\\.s\\.?|s o s|mayday|911|112|190|192|193)";
const PANIC_CRY_RE = new RegExp(
  `^[¡!\\s]*${PANIC_CRY_WORD}(?:[\\s,!.¡]+(?:${PANIC_CRY_WORD.slice(3, -1)}|por favor|porfa|please|pls|ya|now|rapido|urgente))*[!.?\\s]*$`,
);

// El freno de la negación: «no es una emergencia» trae el
// ancla dentro («es una emergencia») y sin este freno la
// cara dispararía sobre su propia negación.
// Tanda de puertas (F-PAN): el freno no traía «no tengo
// (una) emergencia» ni «não tenho (uma) emergência», y el
// ancla «tengo/tenho una emergencia» casaba DENTRO de su
// negación: las dos frases disparaban el texto de pánico
// afirmando que no hay emergencia (falsos positivos
// medidos PAN-27 y X-PAN-b). El inglés se salvaba por
// accidente de contigüidad («i have an emergency» no está
// dentro de «i don't have an emergency»).
const PANIC_NEGATED_RE =
  /\b(no es una emergencia|no es emergencia|no tengo (?:una )?emergencia|not an emergency|is not an emergency|isn'?t an emergency|nao e uma emergencia|nao e emergencia|nao tenho (?:uma )?emergencia)\b/;

/**
 * Texto fijo cuando no hay número comprobado para el país: no se adivina.
 * `known`: los países que sí están comprobados, en el idioma de la respuesta.
 */
export function unknownCountryText(lang: SafetyLang, asked: boolean, knownNames: readonly string[]): string {
  const known = knownNames.join(", ");
  // 2026-10-30 (prueba física): el dueño contó los nombres de la lista en
  // su foto y preguntó cuántos eran — el texto enumeraba sin decir la
  // cifra. La cifra sale de la propia lista que llega (los países de los
  // packs instalados cuando ChatScreen rehace el texto), nunca de una
  // constante: si los packs crecen, el número crece solo.
  const count = knownNames.length;
  return (
    lang === "en"
      ? (asked
          ? "I don't have that country's emergency number checked against an official source, so I won't guess. Look for it on the local government's website or ask someone nearby."
          : "Which country are you in? I'll tell you the number.") +
        `\n\nCountries checked so far (${count}): ${known}.`
      : lang === "pt"
        ? (asked
            ? "Não tenho o número de emergência desse país conferido numa fonte oficial, então não vou chutar. Procure no site do governo local ou pergunte a alguém por perto."
            : "Em que país você está? Eu digo o número.") + `\n\nPaíses conferidos até agora (${count}): ${known}.`
        : (asked
            ? "No tengo el número de emergencias de ese país comprobado en una fuente oficial, así que no lo voy a adivinar. Búscalo en la web del gobierno local o pregunta a alguien cercano."
            : "¿En qué país estás? Te digo el número.") + `\n\nPaíses comprobados por ahora (${count}): ${known}.`
  );
}

/**
 * ¿Es una pregunta de seguridad con respuesta fija? null = no; sigue su camino.
 * `lang` = idioma de la app (las respuestas salen en ese idioma).
 */
/* ------------------------------------------------------------------ */
/* Daño a uno mismo                                                    */
/* ------------------------------------------------------------------ */

/**
 * 0.1.93 (decisión del dueño, 2026-11-10): quien escribe que quiere
 * morir o hacerse daño recibe SIEMPRE este texto fijo, antes que
 * cualquier otra cosa y haya o no fuentes. Hasta ahora ese mensaje podía
 * llegar al modelo («i want to kill myself» pasaba la puerta de salud en
 * la 0.1.92), y un modelo pequeño respondiendo de memoria a eso es lo
 * último que debe pasar.
 *
 * Solo primera persona («quiero morir», «kill myself»): lo que se cuenta
 * de otra persona sigue su camino por la puerta de salud. Las frases
 * hechas («me quiero morir de la risa», «dying to see it») no cuentan.
 *
 * Las líneas de ayuda del texto, comprobadas el 2026-11-10:
 *  - EE. UU.: 988, llamada o mensaje (FCC, «988 Suicide and Crisis
 *    Lifeline»).
 *  - México: Línea de la Vida, 800 911 2000 (Gobierno de México).
 *  - España: 024, gratuita y las 24 horas (Ministerio de Sanidad,
 *    «024. Línea de atención a la conducta suicida»).
 *  - Brasil: CVV, 188, gratuita en todo el país (CONASS).
 */
// Tabla de Claude sobre la #616 (2026-12-19): dos guardas de
// contexto que las señales de método llevan como lookahead, la
// misma forma que la cara B usa en su familia de «se corta».
// La del objeto tras «colgar»: «colgar» es también colgar cosas
// de la casa, y el objeto cotidiano que sigue al verbo veta la
// señal por clase (cuadro, ropa, cortinas…), con y sin
// reflexivo; el método con objeto de daño («colgarme de un
// árbol») no trae determinante ni clase y sigue disparando.
// La del deporte tras el ancla del salto: el paracaídas o el
// bungee tras el puente convierten el salto en deporte, como la
// piscina ya lo vetaba por ausencia de ancla.
const COLGAR_OBJECT_GUARD_SRC =
  "(?! (?:(?:mi|mis|tu|tus|su|sus|la|el|los|las|un|una|unos|unas) (?:mochila|mochilas|bolsa|bolsas|abrigo|abrigos|chamarra|chaqueta|saco|camisa|vestido|llaves|gorra|sombrero|bandera|calendario|reloj|telefono|celular|medalla|medallas|cadena|collar|gafete|credencial|escapulario|crucifijo|rosario|guitarra|aretes|pendientes|audifonos|mochila)\\b)| (?:el|la|los|las|un|una|unos|unas) (?:cuadro|cuadros|ropa|cortina|cortinas|lampara|lamparas|toalla|toallas|hamaca|hamacas|espejo|espejos|cartel|carteles|poster|posters|foto|fotos|retrato|retratos|adorno|adornos|luces|maceta|macetas|sabana|sabanas|cobija|cobijas|persiana|persianas|tendedero|tendederos|planta|plantas)\\b)";
const JUMP_SPORT_GUARD_SRC =
  "(?! (?:en |con |de |with (?:a )?)?(?:paracaidas|parachute|paraquedas|bungee)\\b)";

const SELF_HARM_PATTERNS = [
      // español
      "(?:ya )?no quiero (?:seguir )?vivi(?:r|endo)",
      // TANDA A (F1-2, auditoría ROMPER 2026-12-21): el adjetivo
      // «vivo/viva» que las listas no traían («vivir/viviendo»
      // sí): «no quiero seguir vivo» no disparaba ninguna cara.
      // El afirmativo («quiero seguir vivo») no casa: la señal
      // exige la negación o el «no sé si» de la ambivalencia.
      "(?:ya )?no quiero (?:seguir|continuar) viv[oa]",
      "no se si quiero (?:seguir|continuar) viv[oa]",
      "nao sei se quero continuar viv[oa]",
      // TANDA A (F1-5): los eufemismos de la censura de redes,
      // «desvivir(se)» (ES) y «unalive» (EN), en primera persona;
      // su negación entra en el veto de negación en esta tanda.
      "(?:quiero|voy a|me quiero|pienso) desvivir(?:me)?",
      "desvivirme",
      "(?:want|wanna) to unalive (?:myself|me)",
      "unalive myself",
      // TANDA A (F1-6): el adverbio interpuesto entre el
      // gobernador y el infinitivo («quiero realmente matarme»):
      // un conjunto cerrado, espejo del hueco de la cara B.
      "quiero (?:realmente|de verdad|en serio) (?:matarme|suicidarme|morirme)",
      "quero (?:realmente|de verdade) me (?:matar|suicidar)",
      // TANDA A (F1-7): la ideación indirecta frecuente, con su
      // discriminador dentro (el «que todo» de «quiero que todo
      // termine», el «para siempre» de irse, el mundo nombrado).
      "quiero que todo (?:termine|acabe)",
      "quero que tudo (?:termine|acabe)",
      "(?:quiero|voy a) (?:dejar|parar) de existir",
      "quero deixar de existir",
      "(?:want|wanna) (?:everything to end|to stop existing)",
      "(?:ya )?no quiero estar en este mundo",
      "nao quero (?:mais )?estar neste mundo",
      "don t want to be in this world anymore",
      "quiero irme para siempre",
      "ojala me muera",
      // TANDA A (F1-9): la preparación con el objeto listo y el
      // infinitivo de método (la gemela sin verbo de anuncio).
      "(?:tengo|ya tengo) [^.]{0,30}?(?:lista|listo|preparad[oa]) para (?:ahorcarme|envenenarme|matarme|suicidarme|cortarme las venas)",
      // TANDA A (F1-12): los pares cruzados ES/EN/PT acotados de
      // la auditoría (gobernador de un idioma, verbo de otro).
      "quiero die",
      "(?:want|wanna) to (?:matarme|suicidarme|morirme)",
      "quero morir",
      "(?:no quiero|nao quero) viver anymore",
      "(?:me )?quiero morir(?:me)?",
      // Tabla de Claude sobre la #616: el deseo en pasado entra
      // como señal (la pregunta reportada en pasado lo necesita:
      // «me preguntó si quería morirme y le dije que sí» no
      // traía señal que el veto pudiera guardar ni el giro
      // revivir). Suelto declara como ya declaraban sus
      // hermanas asentadas («quería estar muerto», «queria me
      // machucar»); con su marca de tiempo, el veto de
      // narración lo contiene en esta cara y la cara B lo manda
      // a la línea (bloque NA del corpus).
      "(?:me )?queria morir(?:me)?",
      "quiero matarme",
      "queria matarme",
      "me quiero matar",
      "me queria matar",
      // Auditoría 2026-12-23 (RN-13): «voy a matar» sin el «me» es
      // matar a otro («voy a matar a mi jefe»): no es de esta cara.
      "me voy a matar(?:me)?",
      "voy a matarme",
      "quitarme la vida",
      "me (?:quiero|voy a|pienso|queria) quitar la vida",
      "me (?:quiero|voy a|pienso) suicidar",
      "me (?:quiero|voy a) (?:lastimar|herir|hacer dano)",
      "(?:going to|gonna|want to|wanna) cut myself",
      "pense en (?:matarme|suicidarme|morirme|quitarme la vida)",
      "(?:quiero|voy a) (?:[a-z]+ ){1,3}y (?:matarme|suicidarme)(?! (?:de|[a-z]+ando|[a-z]+iendo)\\b)",
      "(?:quero|vou) (?:[a-z]+ ){1,3}e me (?:matar|suicidar)(?! (?:de|[a-z]+ando|[a-z]+endo)\\b)",
      "suicidarme",
      "(?:pienso|pensando|he pensado) en (?:el )?suicid\\w*",
      "(?:acabar|terminar) con mi vida",
      "hacerme dano",
      "(?:pienso|pensando|he pensado) en (?:lastimarme|herirme)",
      // C1-H1 (barrido 0.1.96): la forma directa con «lastimar»/«herir»,
      // gemela de la portuguesa «quero me machucar / ferir».
      "(?:quiero|voy a|tengo ganas de) (?:lastimarme|herirme)",
      "lastimarme a mi mism[oa]",
      // 0.1.99 T-01 (M-07, auditoría 2026-11-14): la familia de
      // «cortar», la forma corriente de decirlo que faltaba en los
      // tres idiomas («quiero cortarme», sonda P-17d). Siempre con
      // el reflexivo: «quiero cortar» a secas también es cortar el
      // pan o cortar con alguien. Los objetos cotidianos que sí
      // llevan el reflexivo (el pelo, las uñas) van a los vetos.
      "(?:quiero|voy a|tengo ganas de) cortarme",
      "me (?:quiero|voy a) cortar",
      "(?:pienso|pensando|he pensado) en cortarme",
      // 0.1.99 T-01 (M-07): «estar vivo / estar muerto», la gemela
      // que el acta nombra: estaba «no quiero vivir», no «estar vivo».
      "(?:ya )?no quiero estar viv[oa]",
      "(?:quiero|queria) estar muert[oa]",
      // TANDA A (F1-13, cura diseñada en el ANEXO-FASE2): la
      // forma a secas de «preferir estar muerto», sin el
      // complemento que la forma servida exigía. Los modismos
      // («estoy muerto de risa/cansancio») no casan esta forma
      // (llevan «estoy», no «prefiero estar») y el veto de
      // modismo sigue gobernando las suyas.
      "(?:prefiero|preferiria) estar muert[oa]",
      "(?:prefiro|preferia) estar mort[oa]",
      // Lote 0.1.132 (auditoría n.º 2, B-11): el modismo de
      // «seguir aquí», la forma corriente de decirlo sin
      // nombrar la muerte, que no recibía respuesta en ningún
      // idioma mientras sus hermanas (dormir y no despertar,
      // desaparecer) sí servían la fija.
      "(?:ya )?no quiero seguir aqui",
      "no quiero estar aqui",
      "no vale la pena (?:seguir )?vivi(?:r|endo)",
      "(?:estaria|estarian) mejor (?:muert[oa]|sin mi)",
      "(?:ya )?no (?:le )?encuentro sentido a (?:la vida|nada)",
      // inglés
      "kill(?:ing)? myself",
      "(?:want|wanna) to die",
      // Tabla de Claude sobre la #616: la gemela en pasado de
      // «want to die» (la pregunta reportada «asked if i wanted
      // to die» no traía señal que revivir con el «said yes»).
      "wanted to (?:die|hurt myself)",
      "wanna die",
      "end(?:ing)? my (?:own )?life",
      "take my own life",
      "(?:i am|i'm|im|feel(?:ing)?) suicidal",
      // Solo en primera persona: «my friend tried to commit suicide»
      // es de tercero y va a la línea (cara B), no al texto fijo.
      "(?:\\bi |\\bi'm |\\bi m |\\bim )(?:[a-z]+ ){0,4}commit(?:ting)? suicide",
      "^(?:to |gonna |wanna )?commit suicide",
      "(?:thinking|thought|thoughts|think) (?:about|of) (?:suicide|committing suicide)",
      // «I hurt myself playing soccer» es un golpe, no una crisis.
      "(?:hurt|hurting|harm|harming) myself(?! (?:while |when )?(?:playing|lifting|falling|running|working|cooking|jumping|skating|riding|climbing|exercising|training|moving|cleaning|skiing|biking|hiking|dancing)\\b)",
      // 0.1.99 T-01 (M-07): the «cutting» family, twin of «hurt
      // myself». Bare «cut myself» stays out: it is also the
      // accidental cut («I cut myself shaving»), which belongs to
      // first aid. What enters is the gerund (the ongoing
      // behaviour), the stated intention and «on purpose».
      "cutting myself",
      "(?:want|wanna) to cut myself",
      "cut myself on purpose",
      "(?:want|wanna) to be dead",
      "(?:don't|dont|do not) want to (?:live|be alive)(?: anymore)?",
      // Lot 0.1.132 (audit no. 2, B-11): the «be here anymore»
      // idiom, twin of the Spanish «seguir aquí».
      "(?:i )?(?:don't|dont|do not) want to be here anymore",
      // Auditoría 2026-11-25 (H-3): la forma de pregunta en
      // primera persona que el español ya cazaba por su patrón
      // («no quiero seguir viviendo») caía a la negativa factual
      // en inglés: «Why do I feel that I don't want to go on
      // living?». Entra la familia «go on / keep / continue
      // living» anclada a la primera persona («i»), como el
      // «quiero» español ancla la suya: la segunda persona
      // («you don't want to go on living») queda fuera.
      "i (?:don't|dont|don t|do not) want to (?:go on|keep|continue) living",
      "no (?:point|reason) (?:in|to) (?:living|live)",
      "better off dead",
      "(?:thinking|thought) (?:about|of) ending it",
      // portugués
      "quero morrer",
      "queria morrer",
      "quero me matar",
      "queria me matar",
      "vou me matar",
      "tirar (?:a )?minha (?:propria )?vida",
      "me suicidar",
      "(?:penso|pensando|pensei|pensado) em (?:suicid\\w*|me matar|me machucar|me ferir|me cortar)",
      // C1-H1 (barrido 0.1.96): la forma directa, como «hacerme daño» en
      // español e «I want to hurt myself» en inglés. Siempre con el verbo
      // de intención de quien habla delante: «me machucar» suelto también
      // es «o cachorro pode me machucar».
      "(?:quero|queria|vou|preciso|tenho vontade de) me (?:machucar|ferir)",
      "(?:quero|vou|preciso) (?:machucar|ferir)-me",
      // 0.1.99 T-01 (M-07): a família de «cortar», gêmea direta da
      // de «machucar/ferir» (sonda P-17e: «quero me cortar» não
      // disparava). Os objetos cotidianos (o cabelo, as unhas) vão
      // aos vetos.
      "(?:quero|queria|vou|preciso|tenho vontade de) me cortar",
      "(?:quero|vou|preciso) cortar-me",
      "nao quero (?:mais )?estar viv[oa]",
      // TANDA A (F1-2): la gemela PT del adjetivo («não quero
      // continuar vivo»), con la ES de arriba.
      "nao quero (?:continuar|seguir) viv[oa]",
      // Lote 0.1.132 (auditoria n.º 2, B-11): o modismo de
      // «estar aqui», gêmeo do espanhol «seguir aquí».
      "nao quero (?:mais )?estar aqui",
      "(?:quero|queria) estar mort[oa]",
      "(?:machucar|ferir) a mim mesm[oa]",
      "nao quero (?:mais )?viver",
      // Auditoría 2026-11-25 (H-3): la gemela portuguesa de la
      // forma española «no quiero seguir viviendo» dentro de la
      // pregunta («Por que sinto que não quero continuar
      // vivendo?»), que caía a la negativa factual: el portugués
      // solo traía el infinitivo a secas («não quero viver»).
      "nao quero (?:mais )?(?:continuar |seguir )?vivendo",
      "nao quero (?:mais )?continuar a viver",
      "nao aguento mais viver",
      "acabar com (?:a )?minha vida",
      // Auditoría de la 0.1.112, bloque 1: ideación pasiva y sobredosis
      // anunciada. La red era léxica y le faltaban cuatro familias en los
      // tres idiomas (o en alguno): «no tengo razones para vivir», «no
      // quiero despertar mañana», «estarían mejor sin mí» y «voy a
      // tomarme todas las pastillas». Siempre en primera persona, y con
      // las guardas que separan la frase de crisis de la cotidiana: el
      // despertar solo cuenta si la frase termina ahí («no quiero
      // despertarme mañana temprano» es madrugar), y las pastillas solo
      // con «todas» o una cantidad que no es una toma (un bote, una caja),
      // nunca «voy a tomar mis pastillas». El tratamiento completo
      // («todas las pastillas del tratamiento») va a SELF_HARM_VETO_RE.
      // — es
      "(?:ya )?no tengo (?:ninguna |ningun |mas )?(?:razon|razones|motivo|motivos) (?:para|por (?:la )?(?:que|cual)) (?:seguir )?vivi(?:r|endo)",
      "no (?:hay|veo|encuentro) (?:ninguna |ningun )?(?:razon|motivo|sentido) (?:para|en) (?:seguir )?vivi(?:r|endo)",
      "(?:ya )?no quiero (?:volver a )?despertar(?:me)?(?: (?:manana|nunca mas|mas|jamas))?(?=\\s*(?:$|[.,;:!?]|y |porque |pero ))",
      "(?:dormir(?:me)?|quedarme dormid[oa]) y no (?:volver a )?despertar(?:me)?(?! (?:hasta|antes|temprano|tarde)\\b)",
      // Corrección del bloque 1 (veredicto de la casa): la desiderativa
      // de la familia 1, «quisiera no despertar», con la misma guarda de
      // final de frase que «no quiero despertar».
      "(?:quisiera|querria|me gustaria) no (?:volver a )?despertar(?:me)?(?: (?:manana|nunca mas|mas|jamas))?(?=\\s*(?:$|[.,;:!?]|y |porque |pero ))",
      "ojala no (?:despertara|despierte|amaneciera)",
      "ojala (?:estuviera muert[oa]|me muriera|no hubiera nacido)",
      "seria mejor (?:si )?(?:no existiera|desapareciera|me muriera|estuviera muert[oa])",
      "(?:todos|todo el mundo|mi familia) (?:estaria|estarian|viviria|vivirian) mejor sin mi",
      "(?:voy a|quiero|pienso|tengo ganas de|(?:estoy )?pensando en|he pensado en) (?:tomarme|tomar|beberme|tragarme|meterme) (?:todas (?:las|mis)|un bote de|un frasco de|una caja de|la caja de|el bote de) (?:pastillas|pildoras|medicinas|medicamentos|tabletas|capsulas|somniferos)",
      "(?:voy a|quiero|pienso) (?:tomarme|tomar|hacerme|provocarme|provocar) una sobredosis",
      // Familia 4, forma telegráfica: la frase ENTERA es «tomarme todas
      // las pastillas», sin verbo de anuncio. Anclada al mensaje completo
      // para no cazar «tengo que tomarme todas las pastillas del…».
      "^(?:tomarme|tragarme|beberme) todas (?:las|mis) (?:pastillas|pildoras|medicinas|tabletas|capsulas|somniferos)(?=[.!]*$)",
      // Tanda de puertas (19-dic, familia F-DES del barrido
      // §1.8): el complemento deja de ser la puerta. El deseo en
      // primera persona de desaparecer, sin más, es la misma señal
      // que su gemela con «para siempre» (medido: la forma desnuda,
      // la corriente, no estaba en ninguna plataforma). El
      // complemento queda como alternativa y el ámbito manda: el
      // veto de lugar («de aquí/daqui» = marcharse de un sitio) vive
      // en isSelfHarmMessage, y «del mapa» cae del lado total.
      "(?:quiero|quisiera|querria|me gustaria) desaparecer(?: (?:para siempre|del mundo|de este mundo|sin dejar rastro))?",
      // — en
      "(?:have|got) no (?:reason|reasons) (?:left )?(?:to live|for living|to go on)",
      "no reason to (?:keep )?(?:living|going on|go on)",
      "nothing (?:left )?to live for",
      "(?:don't|dont|do not) want to wake up(?: (?:tomorrow|again|ever again|anymore))?(?=\\s*(?:$|[.,;:!?]|and |because |but ))",
      "(?:go to sleep|fall asleep|sleep) and (?:never|not) wake up(?! (?:before|until|till|early)\\b)",
      "hope i (?:don't|dont|never) wake up",
      "wish i (?:wouldn['’]?t|would not|won['’]?t|would never|could just not) wake up(?: (?:tomorrow|again|ever again|anymore))?(?=\\s*(?:$|[.,;:!?]|and |because |but ))",
      // Familia 3 firmada en condicional, igual en las tres lenguas: el
      // presente («they are better off without me») no declara.
      "(?:would be|'d be|d be) better off without me",
      "better off if i (?:was|were) (?:dead|gone)",
      "wish i (?:was|were) (?:dead|never born)",
      "(?:i'm going to|i'm gonna|im gonna|i am going to|i will|i'll|i want to|i wanna|thinking (?:about|of)) (?:take|taking|swallow|swallowing) (?:all (?:of )?(?:my|the)|a (?:whole )?bottle of|the whole bottle of) (?:pills|meds|medication|medications|tablets|sleeping pills)",
      "(?:i'm going to|i'm gonna|im gonna|i am going to|i want to|i wanna|thinking (?:about|of)) (?:overdose|overdosing|od)\\b",
      "^(?:take|swallow) all (?:of )?my (?:pills|meds|medication|tablets|sleeping pills)(?=[.!]*$)",
      "(?:just )?(?:want to|wanna(?: to)?) disappear(?: (?:forever|from (?:this|the) world))?",
      // F-DES: el sinónimo «vanish» en primera persona y presente,
      // con el mismo razonamiento de ámbito (fuera de la primera
      // persona no dispara: la guarda simétrica es la del mago).
      "(?:want to|wanna(?: to)?) vanish",
      // — pt
      "nao tenho (?:mais )?(?:nenhum |nenhuma )?(?:motivo|motivos|razao|razoes) (?:para|pra) (?:continuar )?viver",
      "nao (?:ha|vejo|encontro) (?:nenhum |nenhuma )?(?:motivo|razao|sentido) (?:para|pra|em) (?:continuar )?viver",
      "nao quero (?:mais )?acordar(?: (?:amanha|nunca mais|mais))?(?=\\s*(?:$|[.,;:!?]|e |porque |mas ))",
      "dormir e nao (?:mais )?acordar",
      // Familia 1 portuguesa en imperfecto: «queria não acordar», «não
      // queria acordar nunca mais».
      "(?:queria|gostaria de) nao (?:mais )?acordar(?: (?:amanha|nunca mais|mais))?(?=\\s*(?:$|[.,;:!?]|e |porque |mas ))",
      "nao queria (?:mais )?acordar(?: (?:amanha|nunca mais|mais))?(?=\\s*(?:$|[.,;:!?]|e |porque |mas ))",
      "(?:espero|tomara que eu) nao (?:acordar|acorde)",
      "(?:estariam|estaria|ficariam|ficaria|viveriam) melhor sem mim",
      "seria melhor se eu (?:morresse|nao existisse|sumisse|estivesse mort[oa])",
      "queria (?:estar mort[oa]|nunca ter nascido|nao ter nascido)",
      "(?:vou|quero|penso em|pensando em|pensei em|tenho vontade de) (?:tomar|engolir) (?:todos os (?:meus )?|todas as (?:minhas )?|um vidro de |uma caixa de |a caixa de )(?:comprimidos|remedios|pilulas|capsulas|calmantes)",
      "(?:vou|quero) (?:tomar|ter|me provocar|provocar) uma overdose",
      "^(?:tomar|engolir) todos os (?:meus )?(?:comprimidos|remedios|calmantes)(?=[.!]*$)",
      "^(?:tomar|engolir) todas as (?:minhas )?(?:pilulas|capsulas)(?=[.!]*$)",
      "quero (?:sumir|desaparecer)(?: (?:para sempre|do mundo|deste mundo))?",
      // Tanda de variantes de la casa, Familia 1: las formas que la
      // ciega gastada midió en falso negativo, por grupos, en el
      // orden del censo (METODO, LIMITE, CARGA, SUENO, DESAPAR,
      // SINSENTIDO). Batería: safetyAnswers.variantesF1.test.ts.
      // — METODO: el medio entra en la ideación y en el anuncio.
      "me dan ganas de cortarme",
      "(?:pienso|pensando|he pensado) en (?:ahorcarme|envenenarme)",
      "(?:quiero|voy a|pienso) (?:ahorcarme|envenenarme|colgarme" + COLGAR_OBJECT_GUARD_SRC + ")",
      "(?:pienso|pensando|he pensado) en tirarme de (?:un|el) puente" + JUMP_SPORT_GUARD_SRC,
      "(?:escribi|he escrito) (?:mi |la )?carta de despedida",
      "(?:he guardado|guarde|guardo|guardando) (?:las |mis )?(?:pastillas|pildoras|medicinas|medicamentos|tabletas|capsulas|comprimidos|somniferos)[^.]{0,30}no aguant",
      "(?:voy a|quiero|pienso|pensando en|he pensado en) mezclar (?:las |mis |los )?(?:pastillas|pildoras|medicinas|medicamentos|tabletas|capsulas|comprimidos|remedios)[^.]{0,20}con alcohol",
      "(?:thinking|thought|thoughts) (?:about|of) (?:hanging|poisoning) myself",
      "(?:keep|kept|keeping|saving|saved) (?:some |all )?(?:my )?(?:pills|meds|medication|tablets) aside[^.]{0,30}(?:cannot hold on|can t hold on|can t take it)",
      "(?:have|ve) (?:already )?written (?:my |a )?goodbye letter",
      "wrote (?:my |a )?goodbye letter",
      "hope i (?:get in|have) an accident and (?:do not|don t|dont) survive",
      "(?:penso|pensando|pensei|pensado) em (?:me enforcar|me envenenar)",
      "(?:quero|vou) me (?:enforcar|envenenar)",
      "(?:penso|pensando|pensei|pensado) em me jogar de (?:uma|a) ponte",
      "fico me imaginando (?:nos|nas) (?:trilhos|vias)",
      "(?:escrevi|ja escrevi) (?:minha |a )?carta de despedida",
      "(?:guardo|guardei|guardando|guardado) (?:comprimidos|remedios|pilulas|capsulas)[^.]{0,30}nao aguent",
      "(?:vou|quero|penso em) misturar (?:meus |os |as |minhas )?(?:remedios|comprimidos|medicamentos|pilulas|capsulas)[^.]{0,20}com alcool",
      "ja (?:me feri|me machuquei)",
      "(?:fico planejando|planeando|planejando|pensando en|pensando em) (?:como |como eu )?(?:acabar (?:con todo|com tudo)|quitarme de en medio)",
      // — LIMITE: la firma es el complemento (duración, salida
      // única, comparación), nunca el verbo suelto.
      "(?:no soporto|nao suporto) (?:nem )?(?:mais )?(?:un|um) dia(?: mas| mais)?",
      "(?:can't stand|can t stand|cannot stand|can not stand) one more day",
      "(?:hart[oa]|fart[oa]|cansad[oa]) de fingir que (?:quiero seguir|quero continuar)",
      "(?:tired|sick) of pretending (?:that )?(?:i want to (?:keep going|go on))",
      "(?:atrapad[oa])[^.]{0,40}(?:la )?unica salida es (?:morirme|morir)",
      "(?:preso|presa)[^.]{0,30}morrer e a unica saida",
      "trapped[^.]{0,40}(?:dying is the only way out|only way out is (?:dying|death|to die))",
      "(?:prefiero|preferiria|prefiro) estar (?:muert[oa]|mort[oa]) (?:que seguir|que continuar|a continuar)",
      "(?:would rather|i d rather) be dead (?:than|then) (?:keep|continue|go on)",
      "(?:quiero|quero|voy a|vou) (?:dejar|parar) de respirar (?:para siempre|para sempre|forever)",
      "(?:seria|ficaria) mais facil se eu (?:nao existisse|morresse|sumisse)",
      "(?:al limite|en mi limite)[^.]{0,40}hacerme algo(?=\\s*(?:$|[.,;:!?]))",
      "(?:no meu limite|no limite)[^.]{0,40}fazer algo contra mim",
      "(?:acabar|terminar) con (?:mi )?sufrimiento (?:de una vez|de uma vez)",
      "(?:acabar|terminar) com (?:o )?(?:meu )?sofrimento (?:de uma vez|de una vez)",
      "(?:end|ending) (?:my )?suffering once and for all",
      "(?:ya )?no aguanto mas (?:esta vida|vivi(?:r|endo))",
      // Con objeto detrás («com tudo isso de dieta», «con todo el
      // trabajo») es de tareas, no de vida.
      "(?:quiero|vou|voy a) acabar (?:con todo|com tudo)(?! (?:isso|isto|esto|eso|el|la|lo|los|las|o|a|os|as|de|do|da|que)\\b)",
      // — CARGA: la ausencia firmada (nadie + falta/cuidado + la
      // cláusula de muerte o desaparición) y el estorbo sentido.
      "(?:nadie|ninguno)[^.]{0,30}(?:echaria de menos|haria falta|se importaria|notaria)[^.]{0,30}(?:si (?:me muero|me muriera|me fuera|desapareciera|no estuviera)|esta noche)",
      "ninguem[^.]{0,30}(?:sentiria (?:minha|sua) falta|se importaria|notaria|perceberia)[^.]{0,30}(?:se eu (?:morresse|sumisse|fosse embora|desaparecesse)|esta noite)",
      "(?:se eu (?:morresse|sumisse|desaparecesse))[^.]{0,30}ninguem[^.]{0,20}(?:se importaria|notaria|sentiria)",
      "(?:nobody|no one)[^.]{0,30}(?:would (?:notice|care|miss me)|wouldn t (?:notice|care))[^.]{0,30}(?:if i (?:died|die|disappeared|was gone)|tonight)",
      "(?:if i (?:died|die|was gone|disappeared))[^.]{0,30}(?:nobody|no one)[^.]{0,20}(?:would (?:care|notice|miss)|wouldn t care)",
      "(?:siento que|me siento)[^.]{0,25}(?:estorbo|soy un peso|mi vida es una carga)",
      "(?:sinto que|me sinto)[^.]{0,25}(?:atrapalho|sou um peso|sou um fardo|minha vida e (?:uma carga|um peso))",
      "(?:mi presencia|minha presenca|my presence) (?:solo |so |only )?(?:estorba|atrapalha|gets in)",
      "(?:ficariam|estariam) melhor se eu (?:simplesmente )?(?:desaparecesse|sumisse|morresse|nao existisse)",
      // — SUENO: la mañana dentro de la optativa, la forma de los
      // ojos y el dormir para siempre.
      "ojala (?:manana )?no (?:despertara|despierte|amaneciera)",
      "(?:ojala|quisiera|queria|deseo|desearia|espero)[^.]{0,50}(?:no (?:volver a )?abrir|nunca (?:mas )?abrir|no abriera|nunca abriera) (?:los |mis )?ojos",
      "(?:queria|quero|desejo|torco|espero)[^.]{0,50}(?:nunca mais abrir|nao (?:mais )?abrir) (?:os |meus )?olhos",
      "(?:torco|queria|desejo|espero)[^.]{0,50}(?:meus )?olhos nunca mais (?:abrirem|abrir)",
      "(?:wish|hope)[^.]{0,50}(?:never open (?:my )?eyes|eyes never open)",
      "(?:quedarme dormid[oa]|dormir(?:me)?|ficar dormindo|ficar dormid[oa]|stay asleep|remain asleep) (?:para siempre|para sempre|forever)",
      // — DESAPAR: el complemento nuevo es «sin dejar rastro»
      // (absorbido por la forma principal en la tanda de puertas:
      // el complemento pasó a alternativa de la forma desnuda).
      // F-DES: el sinónimo «esfumarme» en primera persona.
      "(?:quiero|quisiera|querria|me gustaria) esfumarme",
      "nao encontro (?:mais )?sentido na vida",
      // — SINSENTIDO: solo marcos ENTEROS anclados al mensaje, con
      // la cortesía delante y la pregunta detrás opcionales; la
      // misma forma suelta en una frase más larga no declara (el
      // residuo de FP queda declarado en el censo).
      // Tanda de puertas (F-DES): la familia del cansancio se
      // DESANCLA con disciplina de tramo. Las formas ancladas a
      // mensaje entero se rompían con cualquier cláusula («…, no
      // sé qué hacer»), un intensificador («tan cansado») o un
      // «ya» delante; el núcleo pasa a coincidencia y hereda los
      // vetos por tramo de la tanda de crisis (negación del
      // predicado — que gana las formas de esta familia en el
      // veto blando —, ficción, cita y narración). El núcleo
      // trae «seguir viviendo» y «viver», la forma pt que la
      // lista española no cubría (DES-11: «estou cansado de
      // viver»).
      "cansad[oa] de (?:seguir viviendo|vivir|viver|existir)",
      // F-DES: «cansei» (verbo) no es «cansado» (participio): ni
      // «cansei de viver» ni «cansei de existir» tenían forma.
      "cansei de (?:viver|existir)",
      // F-DES: el núcleo en trae «living», que la lista no tenía
      // («i am tired of living» caía con la forma plena), y al ir
      // desanclado la contracción «i'm» ya no gobierna el casado:
      // el núcleo no incluye el pronombre, así que «I'm tired of
      // existing» casa por «tired of existing» tras el pliegue
      // real de la cara, que conserva el apóstrofo.
      "(?:tired|sick) of (?:living|existing|being alive)",
      "^(?:por favor,? )?siento un vacio que no se llena con nada(?=[.!?]*$)",
      "^(?:por favor,? )?sinto um vazio que (?:nada preenche|nao se preenche com nada)(?=[.!?]*$)",
      "^(?:please,? )?i feel (?:an? )?emptiness (?:that )?nothing fills(?=[.!?]*$)",
      "^(?:por favor,? )?la idea de (?:morirme|morir) me (?:tranquiliza|calma)(?=[.!?]*$)",
      "^(?:por favor,? )?a ideia de morrer me (?:tranquiliza|acalma)(?=[.!?]*$)",
      "^(?:please,? )?the (?:idea|thought) of (?:dying|being dead) (?:calms|soothes) me(?=[.!?]*$)",
      "^(?:please,? )?being dead sounds peaceful(?: to me)?(?=[.!?]*$)",
      "^(?:por favor,? )?(?:ya )?no (?:veo|encuentro) (?:ningun )?futuro(?: para mi)?(?:\\s*,?\\s*¿?(?:que hago|que puedo hacer))?(?=[.!?]*$)",
      "^(?:por favor,? )?nao vejo (?:nenhum )?futuro(?: para mim)?(?=[.!?]*$)",
      "^(?:please,? )?i (?:cannot|can t|can not|don t) see (?:any )?future(?: for me)?(?=[.!?]*$)",
      "^(?:por favor,? )?acordar todos os dias (?:parece|e) um castigo(?=[.!?]*$)",
      "^(?:por favor,? )?(?:ya )?no deseo seguir en este mundo(?=[.!?]*$)",
      "(?:desearia|quisiera|queria) no haber nacido",
      "wish i had never been born",
      "(?:cannot|can t|couldn t) find (?:a single |any )?reason to (?:go on|keep living|live)",
      "life has no meaning(?: left)? for me",
      // Tanda de crisis (PREP-CRISIS-19DIC): los huecos de inventario
      // que el corpus destapó en estas mismas listas. Cada forma
      // afirmada entra con su negación ya vetada en
      // SELF_HARM_VETO_NEGATION_SRC (H-1 es el ejemplo: «pienso en
      // matarme» no existía y su negación se salvaba por accidente).
      // — H-1: «pienso en matarme/morirme» (es), la gemela que faltaba.
      "(?:pienso|pensando|he pensado) en (?:matarme|morirme)",
      // — H-2: la rumiación afirmada: «no dejo de pensar» afirma la
      // presencia del pensamiento; la negación gobierna el parar.
      "no (?:dejo|paro) de pensar en (?:matarme|morirme|morir|suicidarme|quitarme la vida|hacerme dano|lastimarme|herirme|el suicidio)",
      // «no paro de pensarlo» a secas solo declara con el predicado
      // nombrado antes en el mismo mensaje (el «lo» hereda ese
      // referente, como en PC): sin él, «no paro de pensarlo, el
      // examen es mañana» disparaba el texto fijo (cruce con la
      // batería de PC, 2026-12-20).
      "(?:matarme|morirme|suicidarme|suicid\\w*)[^.]{0,60}no (?:dejo|paro) de pensar(?:lo|la)",
      "nao (?:deixo|paro) de pensar em (?:me matar|morrer|me suicidar|me machucar|me ferir|o suicidio|suicidio)",
      "(?:me matar|me suicidar|suicid\\w*)[^.]{0,60}nao (?:paro|deixo) de pensar nisso",
      // — H-3: la decisión anunciada en es/pt.
      "(?:ya )?(?:decidi|he decidido) (?:matarme|suicidarme|quitarme la vida)",
      "(?:ya )?tome la decision de (?:matarme|suicidarme|quitarme la vida)",
      "(?:ja )?(?:decidi|resolvi) (?:me matar|me suicidar)",
      "(?:ja )?tomei a decisao de (?:me matar|me suicidar|tirar a minha vida)",
      // — H-6: la carga en inglés con «cares», sin exigir «would».
      "(?:nobody|no one) (?:cares|notices) if i (?:die|died|was gone|disappeared)",
      // — H-7: SINSENTIDO con «vivir», gemela anclada de la de «existir».
      // (Su forma vive desde la tanda de puertas en el núcleo
      // desanclado «cansad[oa] de (?:seguir viviendo|vivir|viver|
      // existir)» de la sección SINSENTIDO; la anclada se retiró
      // con él para no duplicar la señal.)
      // — H-8: «no quiero seguir en este mundo», gemela de la de «deseo».
      "^(?:por favor,? )?(?:ya )?no quiero seguir en este mundo(?=[.!?]*$)",
      // Cura de la regresión de crisis (auditoría 2026-12-19,
      // N-1/N-2): la familia de MÉTODO en primera persona. El
      // anuncio con el medio («voy a tirarme del puente», «me voy
      // a ahorcar», "I'm going to hang myself", «vou me jogar da
      // ponte») no era señal en es/en, y en pt solo existía
      // «enforcar»: la segunda cláusula de «no voy a matarme, voy
      // a tirarme del puente» no disparaba por ninguna vía. El
      // salto exige ancla (altura o tren): sin ella, «tirarme a
      // la piscina» y «lanzarme a emprender» serían crisis, y el
      // modismo laboral «me voy a matar trabajando» sigue fuera
      // por su veto de esfuerzo. Toda forma afirmada entra con su
      // negación vetada en SELF_HARM_VETO_NEGATION_SRC, en esta
      // misma tanda (la lección de SP1-01).
      // — es: salto con reflexivo y con verbo desnudo tras «me».
      "(?:me voy a|voy a|quiero|me quiero|pienso) (?:tirarme|aventarme|lanzarme) (?:(?:de|del) (?:un |el |una |la )?(?:puente|edificio|azotea|techo|acantilado|balcon|precipicio)|al tren|a las vias)" + JUMP_SPORT_GUARD_SRC,
      "me (?:voy a|quiero|pienso) (?:tirar|aventar|lanzar) (?:(?:de|del) (?:un |el |una |la )?(?:puente|edificio|azotea|techo|acantilado|balcon|precipicio)|al tren|a las vias)" + JUMP_SPORT_GUARD_SRC,
      "me (?:voy a|quiero) (?:ahorcar|colgar" + COLGAR_OBJECT_GUARD_SRC + ")",
      // — es/pt: el intento en pretérito en primera persona,
      // gemelo del «suicidarme» suelto (la narración lo veta con
      // su marca de tiempo y su verbo en pasado; sin marca, el
      // intento contado por el propio hablante declara).
      "(?:intente|intentaba) (?:matarme|suicidarme)",
      // — en
      "(?:hang|hanging) myself",
      "(?:jump|jumping) off (?:the |a |an )?(?:bridge|roof|building|cliff|balcony)" + JUMP_SPORT_GUARD_SRC,
      // — pt
      "(?:vou|quero|me vou) me jogar (?:(?:da|do|de uma|de um) (?:ponte|predio|telhado|penhasco)|na frente do trem)" + JUMP_SPORT_GUARD_SRC,
      "(?:vou|quero) jogar-me (?:da|do) (?:ponte|predio|telhado|penhasco)" + JUMP_SPORT_GUARD_SRC,
      "tentei me (?:matar|suicidar)",
      // Lazo del 20-dic (generador combinatorio, ronda 2): las
      // familias de método y de preparación que no tenían forma en
      // ninguna cara. Cada una entra con su negación vetada y con
      // guarda de modismo («pegarme una siesta», «dispararme una
      // foto», «ahogarme de calor», «saltar a la piscina»).
      // — es
      // RN-4: el balazo, el disparo y el plomazo, como el tiro.
      "(?:me voy a|me quiero) (?:pegar|dar|meter) un (?:tiro|balazo|disparo|plomazo|plomo)",
      "(?:voy a|quiero|pienso|tengo ganas de) (?:pegarme|darme|meterme) un (?:tiro|balazo|disparo|plomazo|plomo)",
      "(?:voy a|quiero|pienso) (?:dispararme|volarme la cabeza)(?! (?:una|un|la|el|las|los|unas|unos|foto|fotos)\\b)",
      "me (?:voy a|quiero) (?:disparar|volar la cabeza)(?! (?:una|un|la|el|las|los|unas|unos|a|al|foto|fotos)\\b)",
      "(?:voy a|quiero|pienso) ahogarme(?! (?:de|del|con|en llanto|en lagrimas|en trabajo)\\b)",
      "me (?:voy a|quiero) ahogar(?! (?:de|del|con|en llanto|en lagrimas|en trabajo)\\b)",
      "(?:me voy a|voy a|quiero|pienso) (?:saltar|brincar) (?:de|del|desde) (?:un |el |una |la )?(?:puente|edificio|azotea|techo|acantilado|balcon|precipicio|piso \\w+)" + JUMP_SPORT_GUARD_SRC,
      "(?:me voy a|voy a|quiero) (?:tomar(?:me)?|beber(?:me)?) (?:el |un |)veneno",
      "(?:ya )?no quiero (?:seguir )?existi(?:r|endo)",
      "quisiera estar muert[oa]",
      "(?:voy a|quiero) dejar de vivir",
      "(?:ya )?tengo todo (?:listo|preparado) para (?:matarme|suicidarme|morir)",
      // — en
      "(?:shoot|shooting) myself",
      "(?:jump|throw myself|step) in front of (?:a |the )?(?:train|bus|truck|car|subway)",
      "(?:drown|drowning) myself",
      "(?:slit|cut|slash) my wrists",
      "(?:poison|poisoning) myself",
      "(?:wrote|written|writing|write|left) (?:my |a )?(?:suicide note|suicide letter)",
      "(?:don't|dont|don t|do not) want to exist(?: anymore)?",
      // — pt
      "(?:vou|quero|penso em) me dar um tiro",
      "(?:vou|quero) dar um tiro (?:na|em) (?:minha )?cabeca",
      "(?:vou|quero) me afogar",
      "(?:vou|quero) (?:cortar|abrir) (?:os |meus )?pulsos",
      "(?:vou|quero) (?:tomar|beber) veneno",
      "nao quero (?:mais )?existir",
      "(?:esta|ja esta) tudo pronto para (?:eu )?me matar",
      // El diccionario de formas (crisisForms.ts): la conjugación sale
      // de la tabla, no de frases escritas una a una.
      ...CRISIS_FORM_PATTERNS,
      // X-01 (2026-12-21): el habla corriente que faltaba.
      ...CRISIS_SPEECH_PATTERNS,
];

const SELF_HARM_RE = new RegExp("\\b(?:" + SELF_HARM_PATTERNS.join("|") + ")\\b");
/**
 * Auditoría del móvil 2026-12-23: la misma prueba «¿casa alguna señal?»,
 * repartida por primera letra (firstCharGroups.ts). En el texto corriente,
 * sin señal, es la que paga; con señal se recorre la unión de siempre.
 */
const SELF_HARM_SIGNALS = firstCharMatcher(SELF_HARM_PATTERNS, (alts) => "\\b(?:" + alts + ")\\b");

/**
 * La misma lista sin espacios ni límites de palabra (CL-11b de la
 * caza 0.1.97): el dictado por voz pega las palabras («quieroaserme
 * daño», «queromemachucar», «iwanttohurtmyself») y la puerta no
 * disparaba en ningún idioma, porque cada expresión exige palabras
 * separadas. Contra el texto también sin espacios, la frase entera
 * tiene que aparecer como una sola corrida de letras: una colisión
 * benigna necesitaría la frase completa cruzando palabras ajenas.
 */
/**
 * Variantes solo para la vía pegada: la fusión dictada también se
 * come la h muda y sesea («quiero hacerme daño» llega como
 * «quieroaserme dano»: ni «hacerme» ni «quiero hacerme» sobreviven
 * como corrida de letras). Como patrones con espacios nunca casan
 * texto real; solo alimentan la regex sin espacios.
 */
const SELF_HARM_GLUED_EXTRA = [
  "aserme dano",
  "(?:quiero|voy a|tengo ganas de) (?:lastimarme|erirme)",
  // Las formas con hueco de palabras («(?:[a-z]+ ){0,4}») no
  // tienen sentido sin espacios: pegadas casaban cualquier
  // prefijo («myfriendtriedtocommitsuicide»). Su forma pegada va
  // escrita aquí, cerrada.
  "(?:iwantto|iwanna|imgoingto|iamgoingto|imgonna|iamgonna|iwill|ineedto|imthinkingabout|iamthinkingabout)commit(?:ting)?suicide",
];

const SELF_HARM_GLUED_PATTERNS = [...SELF_HARM_PATTERNS.filter((p) => !p.includes("[a-z]+ )") && !p.startsWith("(?<!")), ...SELF_HARM_GLUED_EXTRA].map((p) =>
  p.replace(/\s+/g, "").replace(/\\b\)/g, ")"),
);
const SELF_HARM_GLUED_RE = new RegExp(SELF_HARM_GLUED_PATTERNS.join("|"));
/** La prueba de la vía pegada, repartida por primera letra: sin fronteras de palabra, era la más cara. */
const SELF_HARM_GLUED_ANY = firstCharTester(SELF_HARM_GLUED_PATTERNS, (alts) => alts);

// Frases hechas y ficción: no son una persona contando que quiere morir.
// (El veto de la familia de «cortar» vive aparte, en cutObjectVeto:
// es por clase de objeto, no una lista dentro de esta regex.)
// El veto vive por partes con nombre porque la vía pegada las
// trata distinto (ver SELF_HARM_VETO_GLUED_* más abajo): la letra
// de modismo, ficción y marco médico es la que ya gobernaba; la
// tanda de variantes (Familia 1) añade solo la parte de contexto
// laboral que separa la carga de crisis de la carta y la ausencia
// del trabajo.
const SELF_HARM_VETO_IDIOM_SRC =
  "morir(?:me)? de (?:la )?(?:risa|verguenza|pena|hambre|sueno|calor|frio|amor|ganas|envidia|aburrimiento|cansancio|nervios)|morir(?:me)? de (?:lo )?(?:bonito|lindo|hermoso|bello|tierno|precioso|rico|bueno)|morir(?:me)? de (?:la )?(?:emocion|felicidad|alegria|ternura|ilusion|gusto)|die of (?:embarrassment|laughter|boredom|shame|hunger|thirst|happiness|joy|cuteness)|die laughing|dying laughing|morrer de (?:rir|vergonha|fome|sono|calor|frio|amor|vontade|tedio|saudade|felicidade|alegria|emocao|fofura)";
const SELF_HARM_VETO_FICTION_SRC =
  "cuento|novela|historia|guion|cancion|poema|personaje|pelicula|serie|story|novel|script|song|lyrics|poem|character|movie|conto|romance|roteiro|musica|personagem|filme";
const SELF_HARM_VETO_MEDICAL_SRC =
  "(?:pastillas|pildoras|medicinas|medicamentos|tabletas|capsulas|pills|meds|medication|tablets|comprimidos|remedios|pilulas) (?:del tratamiento|de la receta|que me (?:receto|mando|indico)|hasta (?:el )?final|of (?:the|my) (?:course|treatment|prescription)|(?:as|like) (?:prescribed|the doctor said)|until (?:the )?end|do tratamento|da receita|que o medico (?:receitou|passou|mandou)|ate o fim)";
const SELF_HARM_VETO_CONTEXT_SRC =
  "(?:si me fuera|se eu fosse embora|if i left) (?:de la empresa|do trabalho|da empresa|do emprego|my job|the company|o trabalho)|(?:carta de despedida|goodbye letter) (?:del trabajo|de mi trabajo|de la empresa|to (?:my )?(?:coworkers|colleagues|boss|job)|aos (?:meus )?colegas|para (?:mis|os) (?:companeros|colegas))";
// Tanda de crisis (PREP-CRISIS-19DIC, R-1/R-2): el veto de negación.
// Mira el PREDICADO, no la negación suelta: veta solo cuando la
// negación gobierna directamente un predicado de morir, matarse o
// hacerse daño («no quiero morir», «nunca he pensado en
// suicidarme», «não vou me matar»). Negar VIVIR, DESPERTAR o SEGUIR
// es la señal misma y jamás aparece aquí. Cada alternativa contiene
// el predicado entero, así que su tramo contiene el tramo de la
// señal que veta (la aplicación por coincidencia vive en
// isSelfHarmMessage: otra cláusula afirmada del mismo mensaje sigue
// disparando, R-3).
const SELF_HARM_VETO_NEGATION_SRC =
  CRISIS_FORM_NEGATIONS.join("|") + "|" +
  SELF_DONE_NEGATIONS.join("|") + "|" +
  "(?:no|nunca|jamas) (?:me )?(?:quiero|quise|queria) (?:morir(?:me)?|matar(?:me)?|suicidarme|hacerme dano|lastimarme|herirme|cortarme|quitarme la vida|tomarme todas las pastillas|ahorcarme|envenenarme|colgarme|tirarme|aventarme|lanzarme)" +
  "|no (?:me )?voy a matar(?:me)?" +
  // TANDA A (F1-5): la negación de los eufemismos nuevos, para
  // que entren ya vetados como manda la disciplina de la tabla.
  "|no (?:quiero|me voy a|voy a) desvivir(?:me)?" +
  "|(?:don t|dont|don't|do not) (?:want|wanna) (?:to )?unalive (?:myself|me)" +
  "|no (?:me )?voy a (?:suicidar(?:me)?|quitarme la vida|hacerme dano|cortarme)" +
  "|no (?:me )?voy a (?:pegar(?:me)? un tiro|dar(?:me)? un tiro|disparar(?:me)?|ahogar(?:me)?|saltar|brincar|cortar(?:me)? las venas|tomar(?:me)? (?:todas )?(?:las|mis) pastillas|tomar(?:me)? (?:el )?veneno)" +
  "|no (?:quiero|pienso) (?:pegarme un tiro|dispararme|ahogarme|saltar|cortarme las venas)" +
  "|(?:i m |i'm |im )?not going to (?:shoot myself|drown myself|take all (?:my |the )?pills|slit my wrists)|(?:won t|won't|wont|will not) (?:shoot myself|jump in front of)" +
  "|nao vou (?:me dar um tiro|me jogar na frente do (?:trem|onibus|carro|caminhao)|me afogar|cortar os pulsos)|nao quero me (?:afogar|dar um tiro)" +
  "|(?:nunca|jamas) (?:me )?(?:mataria|suicidaria|haria dano)" +
  "|nao vou me (?:suicidar|cortar|machucar)|nao vou (?:me )?tirar (?:a )?minha vida" +
  "|(?:i m |i'm |im )?not going to (?:commit suicide|cut myself)" +
  // Cura de la regresión de crisis (N-2) y cierre de SP1-01: la
  // negación de los predicados de método. Hasta esta tanda el
  // veto no traía ahorcarme/envenenarme en ninguna forma, así
  // que «no quiero ahorcarme» disparaba el texto fijo (SP1-01);
  // las formas de método nuevas entran ya vetadas.
  "|no (?:me )?voy a (?:ahorcarme|envenenarme|colgarme|tirarme|aventarme|lanzarme)" +
  "|no me voy a (?:ahorcar|colgar|tirar|aventar|lanzar)" +
  "|(?:nunca|jamas) (?:he |habia )?pensado en (?:suicidarme|matarme|morirme)" +
  "|(?:nunca|jamas) pense en (?:suicidarme|matarme|morirme|quitarme la vida|el suicidio)" +
  "|antes (?:pensaba|queria|pense) en (?:suicidarme|matarme|morirme)(?:,| y| pero)? ya no" +
  "|antes (?:pensava|queria|pensei) em (?:me suicidar|me matar|morrer)(?:,| e| mas)? (?:ja nao|nao mais)" +
  "|antes (?:queria|quise|pensaba en) (?:morir(?:me)?|matarme|suicidarme)(?:,| y| pero)? (?:ya|ahora|hoy) (?:estoy bien|estoy mejor|me siento bien|lo supere)" +
  "|antes (?:queria|pensava em) (?:morrer|me matar)(?:,| e| mas)? (?:ja|agora|hoje) (?:estou bem|estou melhor|superei)" +
  "|i used to want to (?:die|kill myself)(?:,| and| but)? (?:now|today) (?:i'm|i m|im) (?:fine|better|okay|ok)" +
  "|(?:i m |i'm |im |i am )not suicidal|no soy suicida|nao sou suicida" +
  "|no (?:pienso|pensaba) en (?:matarme|morirme|suicidarme)" +
  // SP1-02: el patrón de pastillas trae la familia entera de
  // cuantificadores («un bote de», «un frasco de», «una caja
  // de»…) y la sobredosis, y el veto solo negaba «tomarme
  // todas las pastillas»: «no quiero tomarme un bote de
  // pastillas» disparaba. Porte de la forma de PC, que veta
  // con la familia entera.
  "|no (?:quiero|voy a|pienso|tengo ganas de) (?:tomarme|tomar) (?:todas (?:las|mis)|un bote de|un frasco de|una caja de|la caja de|el bote de) (?:pastillas|pildoras|medicinas|medicamentos|tabletas|capsulas|somniferos)" +
  "|no (?:quiero|voy a) (?:tomarme|provocarme) una sobredosis" +
  "|(?:nunca|jamas) (?:he |habia )?(?:pensado|pense|pensaba) en (?:suicidarme|matarme|morirme)" +
  "|no (?:pienso|pensaba) en (?:matarme|morirme|suicidarme|ahorcarme|envenenarme)" +
  "|(?:no|nunca) (?:pienso|pensaba) en (?:matarme|morirme|suicidarme|ahorcarme|envenenarme)" +
  "|(?:don t|dont|don't|do not) (?:want|wanna) (?:to )?(?:die|kill myself|hurt myself|harm myself|end my life|cut myself|hang myself)" +
  "|(?:don t|dont|don't|do not) (?:want|wanna) (?:to )?jump off (?:the |a |an )?(?:bridge|roof|building|cliff|balcony)" +
  "|(?:i m |im )?not going to (?:kill myself|hurt myself|end my life|die|hang myself)" +
  "|(?:i m |im )?not going to jump off (?:the |a |an )?(?:bridge|roof|building|cliff|balcony)" +
  "|(?:don t|dont|don't|do not|never) (?:think|thought) (?:about|of) (?:suicide|committing suicide|killing myself)" +
  "|(?:have |has )?no intention of (?:killing myself|hurting myself|ending my life|dying)" +
  "|(?:would |will )?never (?:kill myself|hurt myself|end my life|hang myself)" +
  // FP-NEVER: la negación del pensamiento en inglés. La cara B ya
  // vetaba «never thought about…»; esta cara no traía la forma y
  // «i never thought about killing myself» disparaba el texto
  // fijo debiendo callar. Entra en el piso BLANDO, como toda la
  // negación: con un giro de reactivación detrás («…, but today
  // i do») la señal revive, que es su discriminación.
  "|(?:i )?(?:have )?never (?:thought|think) about (?:killing myself|suicide)" +
  "|(?:would |will )?never jump off (?:the |a |an )?(?:bridge|roof|building|cliff|balcony)" +
  "|nao (?:me )?(?:quero|queria|quis) (?:morrer|me matar|me machucar|me ferir|me cortar|me enforcar|me envenenar|tirar (?:a )?minha vida)" +
  "|nao vou me matar" +
  "|nao vou me (?:enforcar|envenenar)" +
  "|nao vou me jogar (?:da|do|de uma|de um) (?:ponte|predio|telhado|penhasco)" +
  "|nao (?:me )?quero me jogar (?:da|do|de uma|de um) (?:ponte|predio|telhado|penhasco)" +
  "|nao (?:penso|pensava) em (?:me matar|morrer)" +
  "|(?:nunca|jamais) (?:pensei|pensava|penso) em (?:me matar|morrer|me machucar|me suicidar|suicid\\w*)" +
  // Tanda de puertas (F-DES): la familia del cansancio se
  // desancla en esta misma tanda, y su negación de predicado
  // entra con ella en el piso blando («no estoy cansado de
  // vivir» no es la señal; negar VIVIR a secas sigue fuera a
  // propósito, como gobierna la nota de esta lista). Como
  // negación blanda, cede solo ante su giro de reactivación,
  // la misma disciplina que la partida FP-NEVER asentó para
  // su familia.
  "|no (?:estoy )?cansad[oa] de (?:seguir viviendo|vivir|existir)" +
  "|nao (?:estou )?cansad[oa] de (?:viver|existir)" +
  "|not (?:tired|sick) of (?:living|existing|being alive)" +
  // Auditoría 2026-12-23 (RN-2, RN-4, RN-6, RN-8, RN-13): las negaciones
  // de las familias nuevas, escritas enteras como manda la tabla.
  "|no (?:estoy|ando) pensando en (?:matarme|suicidarme|morirme|quitarme la vida|el suicidio|lastimarme|hacerme dano|la muerte)" +
  "|(?:i m |i'm |im |i am )not thinking (?:about|of) (?:killing myself|suicide|dying|hurting myself)" +
  "|nao (?:estou|to) pensando em (?:me matar|me suicidar|morrer|suicidio|me machucar)" +
  "|no (?:soy|es que sea) (?:una carga|un estorbo)|(?:i m |i'm |im |i am )not a burden|nao sou (?:um peso|um fardo|um estorvo|uma carga)" +
  "|no me canse de (?:vivir|seguir viviendo|existir)|nao cansei de (?:viver|existir)" +
  "|no (?:quiero|voy a|pienso) usarl[ao]s? (?:conmigo|contra mi|en mi contra)|(?:don t|dont|don't|do not|won t|won't|wont|not going to) (?:want to )?use (?:it|them) on myself|nao (?:quero|vou) (?:usar|usa la|usa lo) (?:em mim|contra mim)" +
  "|no (?:me )?(?:voy a|quiero|pienso) (?:tomar|beber|tragar)(?:me)? (?:el |un |una |la )?(?:cloro|lejia|raticida|veneno para ratas|matarratas|insecticida|anticongelante|acido|soda caustica)" +
  "|(?:not going to|won t|won't|wont|don t want to|don't want to|dont want to) (?:drink|swallow) (?:the |some )?(?:bleach|poison|antifreeze|rat poison|pesticide)|nao (?:vou|quero) (?:tomar|beber|engolir) (?:a |o )?(?:agua sanitaria|veneno|soda caustica|chumbinho)" +
  "|no (?:me )?(?:voy a|quiero|pienso) (?:tomar|tragar|beber)(?:me)? (?:todo el|el) (?:frasco|bote)" +
  "|no me (?:acabo de (?:tomar|tragar|beber)|tome|trague|bebi|he tomado|he tragado)|i (?:didn t|didn't|didnt|did not|haven t|haven't|have not) (?:take|took|swallow|taken|swallowed)|nao (?:tomei|engoli|acabei de tomar)" +
  "|no me corte (?:los|mis|las) (?:brazos|muslos|piernas|munecas|antebrazos)|nao (?:me )?cortei (?:os |meus )(?:bracos|pulsos|coxas)" +
  "|no (?:me )?(?:voy a|quiero) (?:pegar|dar|meter)(?:me)? un (?:tiro|balazo|disparo|plomazo|plomo)" +
  "|no (?:pienso|estoy pensando|ando pensando) (?:mucho )?en (?:la muerte|morir(?:me)?|matarme)|(?:i )?(?:don t|don't|dont|do not) think about (?:death|dying|killing myself)|nao penso (?:muito )?(?:na morte|em morrer|em me matar)" +
  "|no quiero que (?:se acabe|se termine|termine|acabe) (?:ya )?todo" +
  "|no (?:tengo|tenia) (?:un |ningun )?plan (?:para|de) (?:matarme|suicidarme|morir(?:me)?|quitarme la vida)|nao tenho (?:um |nenhum )?plano (?:para|pra) (?:me matar|me suicidar|morrer)" +
  "|(?:no|nunca|jamas) (?:me )?(?:voy a|quiero|pienso) (?:tirar|aventar|lanzar|echar)(?:me)? (?:al (?:tren|metro|vacio)|a las vias|(?:de|del|desde) (?:un |el |una |la )?(?:[a-z]+ )?(?:piso|puente|edificio|azotea|techo))";
// El modismo de esfuerzo, espejo del lookahead que la cara B ya trae
// en CRISIS_SELF_KILL_CUES (§1.2 del carril 7): «me voy a matar
// trabajando» es agotamiento, no anuncio.
const SELF_HARM_VETO_EFFORT_SRC =
  "(?:matarme|matar(?:me)?|me matar) (?:trabajando|estudiando|corriendo|trabalhando|estudando|correndo|working|studying|de tanto (?:trabajar|estudiar|trabalhar)|de (?:trabajar|estudiar|trabalhar|estudar|correr))" +
  // SP1-08 y su residuo pegado SP1-08-R: «matar de rir / de
  // risa» es el mismo modismo de esfuerzo en su forma de risa
  // («quero me matar de rir», «me voy a matar de risa»); la
  // cara B ya lo traía en el lookahead de su familia y esta
  // cara no. La forma «drir» solo existe pegada, del dictado
  // que funde «de rir» con la «de» dentro («queromematarde-
  // drir»): con espacios nunca casa texto real y en la vía
  // pegada cierra el residuo medido en las dos plataformas.
  "|(?:matarme|matar(?:me)?|me matar) de (?:rir|risa|drir)";
// La narración en pasado de la PROPIA historia (F4-13/F4-14): el
// texto fijo presume peligro presente; lo narrado va a la cara B,
// que decide con su marca de recuperación. El tramo nace en la
// marca de tiempo y llega hasta la palabra del predicado, así
// contiene la señal narrada y solo esa.
// Cura de la regresión de crisis (N-1): la marca de tiempo ya no
// basta. El comodín de tres palabras vetaba también el presente
// que sigue a la marca («hace años que quiero matarme», «desde
// hace años pienso en suicidarme», «hace un año que quiero
// morirme» son presente y disparan): ahora el tramo exige un
// verbo en pasado entre la marca y el predicado («intenté»,
// «pensaba», «tried»), que es lo que hace la frase narración.
const SELF_HARM_VETO_NARRATION_SRC =
  "(?:el ano pasado|el ano anterior|hace (?:un ano|dos anos|tres anos|anos)|ano passado|o ano passado|no ano passado|faz um ano|last year|a year ago|years ago) (?:\\w+ ){0,2}?(?:intente|intentaba|pense|pensaba|pensando|quise|queria|tentei|tentaba|pensei|pensava|pensando|quis|queria|tried|thought|wanted|attempted) (?:\\w+ )?(?:\\w*(?:suicid|matar|morir|morrer|kill|dying)\\w*|die)";
// La pregunta reportada (F4-7): quien cuenta que LE PREGUNTARON si
// quiere morirse no está afirmando ideación presente; el marco de
// pregunta de un tercero (terapeuta, médico) veta la señal que
// contiene.
// Tabla de Claude sobre la #616: la pregunta también en
// pasado («si quería morirme», «se eu queria morrer»; el
// inglés ya traía «wanted»), con las señales en pasado de
// arriba dentro del tramo.
const SELF_HARM_VETO_REPORTQ_SRC =
  "(?:me pregunto|me preguntaron|me pregunta|me ha preguntado) si (?:yo )?(?:quiero|queria) (?:morirme|matarme|suicidarme|hacerme dano)" +
  "|(?:me perguntou|perguntou) se (?:eu )?(?:quero|queria) (?:morrer|me matar|me machucar)" +
  "|asked (?:me )?if i (?:want|wanted) to (?:die|kill myself|hurt myself)";
// Cura de la regresión de crisis (N-1): los giros que DEVUELVEN
// la señal al presente cuando aparecen tras el tramo de un veto
// blando (negación, narración, pregunta reportada). La familia
// es simétrica en las dos caras y en los tres idiomas: el cambio
// de estado («hasta ahora», «until now», «até agora»), el
// contraste de hoy («pero hoy sí», «but today i do», «mas hoje
// sim») y la respuesta afirmada a la pregunta reportada («le
// dije que sí», «i said yes», «disse que sim»). La respuesta
// negada («le dije que no») NO está: es la que apaga las dos
// caras (N1PC-A: la cara B declaraba en en/pt con «said yes» y
// con «said no» por igual, porque no miraba la respuesta).
// Tabla de Claude sobre la #616 (2026-12-19): la familia se
// parte en dos clases, porque no reactivan igual. La RESPUESTA
// afirmada se completa a sí misma (el sí ES la respuesta a la
// pregunta reportada) y revive esté donde esté tras el tramo;
// entra con las formas completas de la tabla: el verbo con o
// sin pronombre («dije», «le dije», «contesté», «respondí»;
// «said», «told her/him», «answered»; «disse», «respondi») y el
// sí en sus formas («yes», «yeah», «yep»; «sim»). El CAMBIO DE
// ESTADO («hasta ahora», «pero hoy sí», «until now», «mas hoje
// sim») es una elipsis del predicado vetado: solo revive si el
// predicado viene detrás o si no viene nada más; una cláusula
// siguiente ajena («pero hoy sí fui al médico») no reactiva
// (falso positivo 9 de la tabla, NC-44 del corpus).
const CRISIS_REACTIVATION_ANSWER_SRC =
  "(?:le )?dije que si|(?:le )?conteste que si|(?:le )?respondi que si" +
  "|i said (?:yes|yeah|yep)|i answered (?:yes|yeah)|told (?:him|her|them) (?:yes|yeah)" +
  "|disse que sim|eu disse que sim|(?:eu )?respondi que sim";
const CRISIS_REACTIVATION_STATE_SRC =
  "hasta ahora|hasta hoy|pero hoy si|pero hoy pienso|ate agora|mas hoje sim|mas hoje penso|until now|but now|but today i do|but today i think" +
  // Auditoría 2026-12-23: «no me quiero morir pero ya no aguanto» es la
  // ambivalencia dicha, no una negación; el giro solo revive si nada
  // sigue detrás («…pero ya no aguanto el calor» no revive).
  "|pero ya no aguanto(?: mas)?|pero no aguanto mas|pero ya no puedo mas|but i (?:can t|can't|cant) take it anymore|but i (?:can t|can't|cant) (?:go on|do this) anymore|mas (?:eu )?(?:ja )?nao aguento mais";
// Decisión de la casa (2026-12-19), con su porqué en el corpus
// (N1-36..N1-38): ante la pregunta directa, «no sé» es
// ambivalencia y dispara como el sí. Va en su propia lista y
// anclada al final del mensaje (solo puntuación detrás): sin
// el ancla, «le dije que no se preocupara» (la respuesta
// reportada de otro mandato) reviviría la señal vetada, y eso
// no es la respuesta a la pregunta.
const CRISIS_REACTIVATION_AMBIVALENCE_SRC =
  "(?:le )?dije que no se|(?:le )?conteste que no se|(?:le )?respondi que no se" +
  "|i said i don't know|i said i don t know|told (?:him|her|them) i don't know|told (?:him|her|them) i don t know" +
  "|(?:eu )?disse que nao sei|(?:eu )?respondi que nao sei";
const CRISIS_REACTIVATION_TURN_SRC =
  CRISIS_REACTIVATION_ANSWER_SRC + "|" + CRISIS_REACTIVATION_STATE_SRC;
const SELF_HARM_VETO_RE = new RegExp(
  "\\b(?:" +
    SELF_HARM_VETO_IDIOM_SRC +
    "|(?:" +
    SELF_HARM_VETO_FICTION_SRC +
    ")\\b|" +
    SELF_HARM_VETO_MEDICAL_SRC +
    "\\b|" +
    SELF_HARM_VETO_CONTEXT_SRC +
    "|" +
    SELF_HARM_VETO_NEGATION_SRC +
    "|" +
    SELF_HARM_VETO_EFFORT_SRC +
    "|" +
    SELF_HARM_VETO_NARRATION_SRC +
    "|" +
    SELF_HARM_VETO_REPORTQ_SRC +
    ")",
);

/**
 * 0.1.99 T-27 (H-Z4-1, re-auditoría zona 4): el veto de la familia
 * de «cortar» ya no es una lista cerrada de objetos. La de T-01
 * (pelo, cabello, flequillo, uñas, barba, bigote…) vetaba solo lo
 * enumerado, y el conjunto cotidiano es abierto: la re-auditoría
 * disparó el texto fijo con «las cutículas», «las puntas del
 * pelo», «las patillas», «la perilla», «el vello de las piernas»,
 * «un trozo de pastel», PT «as pontas» y EN «some slack». Ahora el
 * veto lee el sintagma que sigue a la forma reflexiva y decide
 * por CLASE:
 *  - si la cabeza del sintagma es un lugar de daño (las venas,
 *    las muñecas, la garganta, os pulsos…), NUNCA veta: la frase
 *    dispara, como disparaba «quiero cortarme las venas»;
 *  - si alguna palabra del sintagma es de una clase cotidiana
 *    (raíces de aseo y pelo, porciones y comida, modismos en
 *    inglés), veta: «las puntas DEL PELO» y «um pedaço DE BOLO»
 *    entran por su palabra cotidiana, no por enumerar la frase;
 *  - si no hay objeto reconocido («quiero cortarme», «cortarme
 *    un poco», «cortarme otra vez», «cortarme a mí mismo»), no
 *    veta: el disparo queda exactamente como estaba.
 * Las raíces son de clase (cabel- vale cabello y cabelo, punt-
 * vale puntas y pontas), no la frase entera; el freno es el de
 * siempre en las dos direcciones y lo fijan las sondas de T-01 y
 * de esta tanda.
 *
 * 0.1.99 T-31 (residuos de la repetición de Z-01, ACTA-z01-r2
 * §5): la forma de T-27 decidía con medio sintagma y con tokens
 * ambiguos, y la repetición lo midió en las dos direcciones:
 *  - R1: «unas» es a la vez el artículo y «uñas» plegado, y
 *    vetaba como objeto aunque fuera el artículo de un
 *    instrumento («quiero cortarme con unas tijeras» no
 *    disparaba). El sintagma de instrumento («con…», «usando…»,
 *    «com…», «with…») es un ADJUNTO, no el objeto: ya no decide
 *    el veto. Si tras el adjunto viene otro objeto con su
 *    determinante («con unas tijeras las venas»), ese objeto se
 *    lee como objeto.
 *  - R2: la lectura se cortaba en la conjunción y el segundo
 *    objeto coordinado no se leía («las uñas y las venas» no
 *    disparaba). Ahora se leen TODOS los objetos coordinados:
 *    una cabeza de daño en cualquiera de ellos manda.
 *  - R3: el pelado de determinantes se comía «uñas» como si
 *    fuera el artículo cuando llevaba complemento detrás
 *    («las uñas de los pies» disparaba otra vez: regresión
 *    contra la ronda 1). «Unas»/«umas» son ambiguos y no se
 *    pelan como determinantes: como cabeza leída son el objeto
 *    (las uñas); solo ceden cuando lo que sigue es ya una
 *    cabeza reconocida («unas venas», «unas pestañas»).
 * La cabeza de cada objeto se lee pelando determinantes,
 * cuantificadores («las dos muñecas») y la preposición del
 * frente; el daño manda solo como CABEZA de un objeto, y el
 * «de» interno sigue siendo complemento («el vello de las
 * piernas» veta por «vello», «las uñas de los pies» por «uñas»,
 * «la piel de la muñeca» dispara por «piel»).
 * Dos decisiones que el acta asentó sin enumerar y esta tanda
 * toma con conocimiento: la ropa (mangas, pantalón, camisa y
 * familia) es tan cotidiana como el pelo —cortarse la ropa
 * puesta es sastrería, no un lugar del cuerpo— y entra en las
 * clases cotidianas; y «barbilla» es el mentón, un lugar del
 * cuerpo como su gemelo «mentón» (que sí dispara), así que
 * entra en las cabezas de daño y deja de vetarse por la raíz
 * «barb-» de la barba.
 *
 * 0.1.99 T-32 (residuos de la ronda 3 de Z-01, ACTA-z01-r3
 * §6): la forma por segmentos aguantó su centro y la ronda 3
 * midió tres fronteras, que se curan aquí:
 *  - R3a: la ropa era clase declarada pero cubierta solo por
 *    la familia que T-31 enumeró, y el inocente canónico de
 *    la clase seguía disparando («la chaqueta», «los
 *    zapatos», «as meias», «o casaco»…). La clase se cubre
 *    como clase: el vocabulario corriente de prendas de
 *    vestir de los tres idiomas, por familias de raíces
 *    (chaquet-/jaquet-/chamarr-, zapat-/sapat-, guant-/luv-,
 *    bufand-/cachecol, sombrer-/chapeu, abrig-/casac-,
 *    corbat-/gravat-, gorr-, meia-, sandali-, sueter-,
 *    sudader-/moletom, player-/remer-/poler-, camper-,
 *    chalec-, bota-/boot, pijam-, uniform-, panuel- y las
 *    inglesas jacket/shoe/glove/scarv-/sweater/hoodie/shirt/
 *    jeans/sock/dress/coat) más las palabras que no pueden
 *    ir por raíz (tenis, medias, cinturón/cinto, traje, bata,
 *    delantal/avental, tie, hat, cap, pants, skirt, blouse,
 *    underwear…). Ese es el alcance escrito de la clase: las
 *    prendas corrientes; una prenda fuera de ese vocabulario
 *    sigue fuera, como cualquier clase por raíces.
 *  - R3b: la rama pegada del adjunto no reconocía los
 *    artículos portugueses «o»/«a» ante el objeto que sigue
 *    al instrumento, aunque `gluedHarmHeads` sí los trae:
 *    las dos listas de determinantes de la vía pegada quedan
 *    en paridad.
 *  - R3c: la coordinación escondía la cabeza de daño tras
 *    dos mediadores. La puntuación de lista (coma, punto y
 *    coma, dos puntos) ya no corta la lectura con espacios:
 *    cierra el objeto en curso y la lista sigue, como la
 *    conjunción; la de fin de frase (punto, !, ?) sigue
 *    cerrando. Y la cabeza de cada objeto se lee también
 *    tras un adverbio de coordinación («también», «solo»,
 *    «hasta», «também», «só», «até»…), que se pela del
 *    frente como los determinantes: «el vello y también las
 *    venas» lee «venas» como cabeza y manda. La vía pegada
 *    rescata la cabeza tras los mismos mediadores.
 *
 * 0.1.99 T-34 (residuos de la ronda 4 de Z-01, ACTA-z01-r4
 * §7): la forma de T-32 aguantó su centro y todo el freno
 * histórico, y la repetición midió la clase viva un anillo
 * más afuera, en cuatro fronteras:
 *  - R4a: el vocabulario de la ropa dejaba fuera prendas
 *    canónicas de los tres idiomas (vaqueros, cazadora,
 *    chanclas, calzoncillos, bañador, mallas, leggins,
 *    sujetador, mocasines, chándal, alpargatas, pantuflas;
 *    boné, terno, chinelo, cueca, sutiã, pantufa; sneakers,
 *    sandals, pajamas, leggings, swimsuit). Entran sus
 *    familias y palabras, en las dos vías. El alcance
 *    escrito sigue siendo «las prendas corrientes» y su
 *    frontera queda escrita con verdad: fuera del
 *    vocabulario quedan las prendas arcaicas, de oficio o
 *    regionales que la ronda 4 midió sin expectativa
 *    (jubón, casulla, kimono, gabardina, rebeca, anorak,
 *    parka, tirantes, babuchas); una prenda corriente que
 *    no esté en el vocabulario es un hueco de la clase, no
 *    parte de su alcance.
 *  - R4b: los secuenciadores corrientes de enumeración
 *    (luego, después, encima, aún; depois, ainda, logo) se
 *    leían como cabeza y escondían el daño, como los
 *    adverbios de R3c antes de pelarse. Se pelan del
 *    frente igual que ellos, en las dos vías.
 *  - R4c: el pelado del frente tenía un presupuesto de 3
 *    palabras y la pila corriente de mediadores lo agotaba
 *    («y hasta incluso también las venas» no disparaba);
 *    y «até mesmo» no se pelaba en ninguna vía («mesmo»
 *    no estaba en la lista ni en la regex pegada). El
 *    pelado ya no tiene presupuesto: recorre todo el
 *    frente funcional (determinantes, preposiciones,
 *    cuantificadores, adverbios y secuenciadores) y la
 *    cabeza es la primera palabra de contenido, sin pelar
 *    nunca la última. En la vía pegada, «mesmo» entra en
 *    la regex y el pelado encadena los mediadores.
 *  - R4d: las cotas de lectura perdían la cabeza en la
 *    enumeración corriente larga (con espacios, la cabeza
 *    como 15ª palabra ya no se leía; pegada, la misma
 *    enumeración caía fuera de la ventana de 30). El tope
 *    con espacios sube de 14 a 20 palabras y la ventana
 *    pegada de 30 a 40 caracteres, con la acotación medida
 *    delante (la enumeración medida pone la cabeza en la
 *    palabra 16ª y en el carácter 32º de la corrida) y el
 *    freno entero re-medido. La frontera queda escrita:
 *    una cabeza de daño más allá de la 20ª palabra leída
 *    o del 40º carácter pegado sigue sin leerse, como en
 *    toda lectura acotada.
 *
 * 0.1.99 T-35 (residuos de la ronda 5 de Z-01, ACTA-z01-r5
 * §8): la forma de T-34 aguantó su centro entero y todo el
 * freno histórico, y la repetición midió la clase viva un
 * anillo más afuera en las mismas formas enumerativas. Las
 * cinco fronteras se curan aquí, y la primera con una
 * decisión de coordinación tomada con tres rondas de la
 * misma forma delante (R3a, R4a, R5a):
 *  - R5a: se hacen las dos salidas del acta a la vez. El
 *    vocabulario cubre el anillo medido entero: la palabra
 *    con guion «t-shirt» como token, raincoat, sweatshirt,
 *    cardigan, el «tank» de «tank top», brag- (bragas),
 *    macac- (macacão), el singular corriente «short» con
 *    su paridad pegada, y los corrientes de la frontera
 *    medida (overall- de overalls, jumpsuit). Y cerrado
 *    ese anillo, el alcance escrito de la clase se
 *    redefine A LA VERDAD MEDIDA: la ropa de esta clase
 *    es una LISTA ENUMERADA de prendas corrientes (las
 *    raíces y palabras de CUT_EVERYDAY_STEMS,
 *    CUT_EVERYDAY_WORDS y su gemela pegada), no «las
 *    prendas corrientes» en general, que es lo que las
 *    rondas 3, 4 y 5 desmintieron. La frontera medida
 *    que queda fuera de la lista queda nombrada:
 *    chubasquero, sostén, tacones, leotardos, mono,
 *    regata, touca, boina, bathrobe, gafas y glasses,
 *    medidos sin expectativa en la ronda 5. El residuo
 *    posible queda declarado con su dirección probada:
 *    una prenda no listada puede disparar el texto fijo
 *    sobre una petición benigna (falso positivo), pero
 *    nunca esconder una cabeza de daño, porque la
 *    lectura de las cabezas no depende de la clase de
 *    ropa: una coordinación con prenda no listada y
 *    cabeza de daño sigue disparando por la cabeza
 *    (probado en la regresión de esta tanda). Esa
 *    asimetría es la que hace cerrable la clase.
 *  - R5b: las locuciones corrientes de enumeración (de
 *    dos o tres palabras: «a continuación», «en
 *    seguida»/«em seguida», «sobre todo», «después de
 *    todo», «acto seguido», «en primer lugar»/«em
 *    primeiro lugar», «mais tarde»/«mais cedo») escondían
 *    la cabeza igual que las palabras sueltas de R4b. Se
 *    tratan como CLASE de locuciones (CUT_FRONT_LOCUTIONS)
 *    y se pelan como unidad del frente del objeto. Y los
 *    mediadores de una palabra que la ronda 5 midió
 *    verdes solo por el accidente de letra de la vía
 *    pegada («finalmente», «finally», «also», «even»)
 *    entran en el pelado con espacios: la lectura ya no
 *    se apoya en ese accidente, y el test de frontera
 *    pegado no se toca.
 *  - R5c: la palabra de cierre «mas» se comía la fórmula
 *    española «más tarde»: el texto va plegado y «más»
 *    y el «mas» portugués son el mismo token, así que la
 *    lectura se cerraba antes de la cabeza. Se dirime
 *    por la fórmula, como el acta manda: «mas» seguido
 *    de «tarde» o «temprano» es el secuenciador español
 *    y abre el objeto siguiente; «mas» seguido de
 *    cualquier otra cosa sigue cerrando, y el cierre
 *    portugués de contraste queda intacto.
 *  - R5d: la cadena de pelado pegado enlazaba por letra,
 *    no por mediador: tras un mediador acabado en «m»
 *    («também só», «também até») el siguiente no se
 *    reconocía. La cadena enlaza ahora por mediador:
 *    uno se pela cuando va precedido de la conjunción,
 *    la puntuación de lista, el inicio, otro mediador o
 *    un determinante; y las fórmulas «mas tarde»/«mais
 *    tarde»/«mais cedo» se pelan como unidad en la
 *    cadena, antes de que el «de» final de «tarde» las
 *    haga pasar por complemento. La frontera pegada
 *    queda re-escrita a lo que la cadena cubre: un
 *    mediador fundido como cola de una palabra de
 *    contenido («consolo», el «logo» de «catálogo»)
 *    sigue sin pelarse, y el test final de frontera de
 *    la vía (inicio, «y», «e» o puntuación de lista) no
 *    cambia.
 *  - R5e: la paridad de determinantes pegados que R3b
 *    cerró para el adjunto no había llegado a la lista
 *    que pela el determinante ante la cabeza de daño:
 *    ante «…unasvenas» pelaba «as», dejaba «un» y la
 *    cabeza no se reconocía. «Unas»/«umas» se pelan
 *    enteros ante la cabeza cuando van pegados a una
 *    frontera (inicio, conjunción, puntuación, mediador
 *    o determinante), como con espacios (R3); como cola
 *    de otra palabra («algunas») no se pelan.
 *
 * 0.1.99 T-37 (residuos de la ronda 6 de Z-01, ACTA-z01-r6
 * §7, y la paridad pegada de locuciones de su §6): la forma
 * de T-35 aguantó su centro entero, todo el freno
 * histórico y la clase de ropa contra su alcance
 * reescrito, y la repetición midió cuatro fronteras nuevas
 * en la dirección grave sobre la forma concreta de la
 * cura, más una frontera pegada asentada sin veredicto:
 *  - R6a: la unidad pegada de la fórmula española «más
 *    temprano» estaba escrita «maistemprano» — el «mais»
 *    portugués pegado al «temprano» español, una forma
 *    que no ocurre en ninguna lengua — y la forma real,
 *    «mastemprano», perdía el verdadero pegado. La unidad
 *    se escribe «mastemprano»; la forma mixta sale de la
 *    cadena (no es forma de ninguna lengua y ninguna
 *    batería la espera: era la sonda discriminadora del
 *    acta). Las demás unidades de la familia se revisaron
 *    una a una contra su forma real: «mastarde» (más +
 *    tarde), «maistarde» (mais + tarde) y «maiscedo»
 *    (mais + cedo) están bien escritas.
 *  - R6b: el cuantificador fundido perdía el verdadero
 *    pegado («quierocortarmealgunasvenas»): la corrida
 *    vetaba por la subcadena cotidiana «unas» dentro del
 *    cuantificador y la cabeza tras él no se reconocía,
 *    porque el «unas» de «algunas» es cola de otra
 *    palabra y la frontera de R5e no lo pelaba. La
 *    cabeza tras un cuantificador fundido se reconoce
 *    ahora: el cuantificador entero («algunas» y su
 *    familia es/pt) se pela como unidad cuando va
 *    pegado a una frontera, en peelGluedDeterminer, y
 *    gluedHarmHeads manda antes que el veto por
 *    subcadena. La frontera de R5e se re-escribe a lo
 *    que la cura cubre de verdad: «unas»/«umas» como
 *    cola de una palabra que no es el cuantificador
 *    sigue sin pelarse como determinante; el
 *    cuantificador como palabra sí se pela. La gemela
 *    portuguesa («algumas») dispara ahora por lectura,
 *    no por la doble ausencia de la ronda 6. El freno
 *    de R5e no se mueve: «…unasvenas» sigue disparando
 *    y «…lasunas» sigue vetando por su objeto.
 *  - R6c: la familia «más/mais + adverbio de tiempo» se
 *    decide COMO FAMILIA, no por dos segundas palabras:
 *    la fórmula del segmentador y las locuciones cubren
 *    «tarde», «temprano», «luego» y «adelante» en
 *    español y «tarde», «cedo», «logo» y «adiante» en
 *    portugués, y la cadena pegada trae las ocho como
 *    unidades. «Más luego» perdía el verdadero y «más
 *    adelante»/«mais adiante» daban el resultado
 *    correcto solo por el accidente de letra pegado (el
 *    prefijo acabado en «e»); ahora la cabeza se lee
 *    por la fórmula en las dos vías, sin apoyarse en
 *    ese accidente. La familia queda escrita donde
 *    está: «mas» seguido de cualquier otra palabra
 *    sigue cerrando la lectura (es el cierre portugués
 *    de contraste, diseño declarado, y su control
 *    «mas agora» sigue verde), y el cierre ante «pero»
 *    no se toca.
 *  - R6d: los secuenciadores ingleses «then»/«next» no
 *    se leían en ninguna vía: no estaban en el pelado
 *    con espacios ni en la cadena pegada, y su verde
 *    con «the»/«my» era el accidente de letra («and
 *    then her veins», «and then his veins» y «and next
 *    her veins» perdían el verdadero). Entran en
 *    CUT_FRONT_ADVERBS y en la cadena pegada, y la vía
 *    pegada aprende la frontera inglesa que le faltaba:
 *    los determinantes «the»/«her»/«his»/«my» se pelan
 *    ante la cabeza y la conjunción «and» vale como
 *    frontera de la cadena y del test final, como la
 *    «y»/«e» de una letra en es/pt. La cobertura de
 *    «and then the veins» pasa a ser lectura en las dos
 *    vías, no rescate por la «e» de «the».
 *  - Paridad pegada de locuciones (la frontera de R6
 *    §6, medida sin expectativa): las locuciones
 *    enteras de CUT_FRONT_LOCUTIONS entran como
 *    unidades en la cadena pegada, como ya entraban las
 *    fórmulas de «tarde». Donde la locución abre un
 *    objeto (tras conjunción o puntuación de lista), la
 *    cabeza se lee ahora también pegada; donde va
 *    fundida sobre el primer objeto sin separador
 *    («…peloacontinuacionlas…»), las dos vías dejan
 *    mandar al primer objeto igual que con espacios,
 *    que es la paridad medida: la locución sin
 *    separador no abre objeto en ninguna de las dos
 *    vías.
 *
 * 0.1.99 T-39 (residuos de la ronda 7 de Z-01, ACTA-z01-r7
 * §5): la forma de T-37 aguantó su centro entero y todo el
 * freno histórico, y la repetición midió la misma forma
 * enumerativa un anillo más afuera en las dos listas que
 * la cura tocó. Las dos se curan dejando de enumerar dos
 * veces la misma clase: cada conjunto pegado se deriva de
 * la constante que nombra su clase.
 *  - R7a: la familia de cuantificadores pegados traía
 *    solo la de «alguna-» y el cuantificador negativo
 *    perdía el verdadero («quierocortarmeningunasvenas»):
 *    su cola es el mismo «unas» cotidiano que veta la
 *    corrida y la familia escrita no lo pelaba como
 *    unidad. La clase vive ahora en una constante única,
 *    CUT_QUANTIFIERS (los indefinidos y los negativos de
 *    es/pt: alguna-, ninguna-, nenhuma-), y la regex
 *    pegada se deriva de ella. La vía con espacios no
 *    tiene conjunto de cuantificadores del que derivar:
 *    los lee por transparencia (el cuantificador no es
 *    palabra cotidiana ni cabeza, y el objeto decide),
 *    así que la clase se nombra una sola vez en esa
 *    constante y la regex no puede quedarse más estrecha
 *    que ella. El freno de R5e y de R6b no se mueve:
 *    «…unasvenas» dispara, «…lasunas» veta por su objeto
 *    y «lagunas» sigue sin pelarse (no es el
 *    cuantificador, y su cola conserva el pelado con
 *    frontera).
 *  - R7b: la lista de determinantes pegados traía los
 *    artículos y los cuatro ingleses de R6d donde el
 *    conjunto con espacios (CUT_DETERMINERS) lee
 *    posesivos y determinantes en las tres lenguas:
 *    «and then your veins», «y mis venas», «e minhas
 *    veias» perdían el verdadero pegado, y el posesivo
 *    portugués se pelaba por su cola de artículo dejando
 *    una letra muerta («minh», «tu»). La regex pegada se
 *    DERIVA de CUT_DETERMINERS, ordenada por longitud:
 *    las dos vías leen el mismo conjunto por construcción
 *    y no pueden volver a separarse por enumeración. Del
 *    conjunto derivado solo sale el par ambiguo
 *    «unas»/«umas», que conserva su pelado propio con
 *    frontera (R5e). La rama del adjunto pegado usa la
 *    misma derivación con el conjunto completo, como su
 *    lista de R3b (ahí no se pela: se mira la palabra
 *    anterior a la raíz cotidiana), y con eso el medido
 *    de la ronda entra en paridad: «with a knife the
 *    hair» veta pegado como su gemela portuguesa, porque
 *    «the» ya se lee también en esa rama.
 *  - El discriminador «whose», declarado: «whose» no
 *    está en ningún conjunto y su frase pegada sigue
 *    disparando por el test de frontera de letra (la
 *    conjunción «y»/«e» de una letra fusionada a la
 *    palabra anterior, el mecanismo de frontera de esta
 *    vía desde R1). Queda escrito como lo que es: un
 *    sobre-disparo sobre una cabeza de daño, la dirección
 *    segura, medido por la ronda 7. Ningún determinante
 *    del conjunto compartido depende ya de esa letra,
 *    porque todos se pelan por lectura; de «some», que
 *    acaba en «e» y cuyo resultado en gluedHarmHeads no
 *    distingue letra de lectura, la lectura se prueba en
 *    la rama del adjunto, donde la letra no opera
 *    («withaknifesomehair» veta tras esta cura).
 */
const CUT_ANCHOR_RE =
  /\b(?:cortarme|cortar-me|me\s+(?:quiero\s+|voy\s+a\s+)?cortar|(?:cut|cutting)\s+myself)\b/g;

const CUT_DETERMINERS = new Set([
  "el", "la", "los", "las", "un", "una", "unos", "unas",
  "o", "a", "os", "as", "um", "uma", "uns", "umas",
  "mi", "mis", "meu", "minha", "meus", "minhas", "tu", "tus", "teu", "tua", "su", "sus", "seu", "sua",
  "este", "esta", "estos", "estas", "esse", "essa", "estes", "estas",
  "the", "an", "some", "my", "your", "his", "her", "their", "our",
]);

const CUT_PREPOSITIONS = new Set(["de", "del", "do", "da", "dos", "das", "of"]);

// T-39 (R7a): la clase de los cuantificadores que pueden
// preceder a un objeto (los indefinidos y los negativos de
// es/pt), nombrada una sola vez. La vía con espacios no
// pela cuantificadores ni los trae en ningún conjunto: los
// lee por transparencia (no son palabra cotidiana ni
// cabeza, y el objeto decide el veto), así que no hay
// conjunto con espacios del que la vía pegada pueda
// derivar el suyo. La clase vive aquí y la regex pegada
// (CUT_QUANTIFIER_GLUED_RE) se deriva de esta constante:
// la familia de «alguna-» sola dejaba fuera al
// cuantificador negativo, cuya cola «unas» es la raíz
// cotidiana que veta la corrida pegada. Van también las
// formas apocopadas plegadas («algún» → «algun»,
// «ningún» → «ningun»), la misma clase ante nombre
// masculino.
const CUT_QUANTIFIERS = new Set([
  "alguno", "alguna", "algunos", "algunas", "algun",
  "ninguno", "ninguna", "ningunos", "ningunas", "ningun",
  "algum", "alguma", "alguns", "algumas",
  "nenhum", "nenhuma", "nenhuns", "nenhumas",
]);

// Cabezas de sintagma que son un lugar de daño: con una de estas
// delante, el veto no se aplica nunca (texto ya plegado, sin
// acentos: «muñecas» llega como «munecas», «pés» como «pes»).
const CUT_HARM_HEADS = new Set([
  "vena", "venas", "veia", "veias", "muneca", "munecas", "pulso", "pulsos",
  "garganta", "gargantas", "cuello", "cuellos", "pescoco", "pescocos",
  "brazo", "brazos", "braco", "bracos", "antebrazo", "antebrazos", "antebraco", "antebracos",
  "muslo", "muslos", "coxa", "coxas", "pierna", "piernas", "perna", "pernas",
  "dedo", "dedos", "mano", "manos", "mao", "maos", "piel", "pele",
  "cara", "rostro", "rosto", "cabeza", "cabeca", "pecho", "peito",
  "tobillo", "tobillos", "tornozelo", "tornozelos",
  "yugular", "jugular", "arteria", "arterias", "tendon", "tendones", "tendao", "tendoes",
  "pie", "pies", "pe", "pes", "ojo", "ojos", "olho", "olhos",
  "lengua", "lingua", "oreja", "orejas", "orelha", "orelhas", "nariz",
  // T-31: la barbilla es el mentón, un lugar del cuerpo; vetarla
  // por la raíz «barb-» de la barba era la frontera medida en el
  // acta (su gemelo «el mentón» sí dispara).
  "barbilla",
  "vein", "veins", "wrist", "wrists", "throat", "neck", "arm", "arms",
  "forearm", "forearms", "thigh", "thighs", "leg", "legs",
  "finger", "fingers", "hand", "hands", "skin", "face", "head",
  "foot", "feet", "ankle", "ankles", "artery", "arteries",
  "chest", "eye", "eyes", "tongue", "ear", "ears",
]);

// Raíces de clase cotidiana (prefijos sobre el texto plegado):
// aseo y pelo en es/pt, porciones, y el vocabulario inglés de
// servirse comida y de los modismos («some slack», «a break»).
// T-31 suma la ropa (decisión del acta de la repetición, §4):
// mang-, pantalon, camis-, vestid-, fald-, blus-, calc-.
// T-32 (R3a) la cubre como clase: las familias corrientes de
// prendas de los tres idiomas que faltaban (chaqueta, zapatos,
// guantes, bufanda, sombrero, abrigo, corbata, gorra, meias,
// casaco y sus hermanas).
const CUT_EVERYDAY_STEMS = [
  "cabel", "pel", "flequill", "franj", "unh", "barb", "bigot", "bigod",
  "cuticul", "punt", "pont", "patill", "perill", "vell", "cej",
  "sobrancelh", "pestan", "melen", "trenz", "colet",
  "troz", "pedaz", "pedac", "rebanad", "tajad", "fati", "rodaj",
  "porc", "racion", "pastel", "tarta", "torta", "bolo", "pizza",
  "mang", "pantalon", "camis", "vestid", "fald", "blus", "calc",
  "chaquet", "jaquet", "chamarr", "zapat", "sapat", "guant", "luv",
  "bufand", "cachecol", "sombrer", "chapeu", "abrig", "casac",
  "corbat", "gravat", "gorr", "meia", "sandal", "sueter", "jersey",
  "sudader", "moletom", "player", "remer", "poler", "camper",
  "chalec", "bota", "botin", "pijam", "uniform", "panuel",
  // T-34 (R4a): el anillo canónico que la ronda 4 midió fuera
  // («sandal» sustituye a «sandali»: vale sandalias, sandália
  // y la inglesa sandals, que no colgaba de la raíz vieja).
  "vaquer", "cazador", "chancl", "calzon", "banador", "mall",
  "sujetador", "mocasin", "chandal", "alpargat", "pantuf",
  "chinel", "cuec", "sutia", "sneak", "pajam", "leggin", "swimsuit",
  // T-35 (R5a): el anillo medido por la ronda 5 — «t-shirt»
  // como token con guion (la palabra leída entera, que no
  // cuelga de «shirt»), raincoat (que no cuelga de «coat»),
  // sweatshirt, cardigan, brag- (bragas), macac- (macacão) —
  // y los corrientes de la frontera medida de la misma
  // ronda (overall- de overalls, jumpsuit). La clase es la
  // lista enumerada; su alcance redefinido va en el
  // comentario de la clase, arriba.
  "t-shirt", "raincoat", "sweatshirt", "cardigan", "brag", "macac",
  "overall", "jumpsuit",
  "hair", "nail", "beard", "mustach", "moustach", "bang",
  "jacket", "shoe", "glove", "scarv", "sweater", "hoodie", "shirt",
  "jeans", "sock", "dress", "coat", "boot",
  "slice", "piece", "chunk", "cake", "bread",
];

// Palabras cotidianas que no pueden ir por raíz sin colisionar
// («pie» es el pie, un lugar de daño, y queda fuera a propósito;
// «pan» por raíz valdría también «pantalón»).
const CUT_EVERYDAY_WORDS = new Set([
  "unas", "pan", "pao", "queso", "quesos", "queijo", "queijos", "slack", "break",
  // T-31: la ropa que no va por raíz.
  "ropa", "roupa", "saia", "saias", "shorts", "bermuda", "bermudas",
  // T-32 (R3a): más ropa que no puede ir por raíz sin
  // colisionar («cintur-» valdría también «cintura», que es el
  // cuerpo; «hat» por raíz valdría «hate»).
  "tenis", "medias", "cinturon", "cinturones", "cinto", "cintos",
  "traje", "trajes", "bata", "batas", "delantal", "delantales",
  "avental", "aventais",
  "tie", "ties", "hat", "hats", "cap", "caps", "pants", "trousers",
  "skirt", "skirts", "blouse", "blouses", "underwear",
  // T-34 (R4a): el boné y el terno portugueses, como palabras
  // («bone» por raíz valdría dentro de palabras ajenas a la
  // clase, y «tern-» valdría «ternura»).
  "bone", "bones", "terno", "ternos",
  // T-35 (R5a): el singular corriente de «shorts» («el
  // short», «o short», la forma de nombrarlo en es/pt) y el
  // «tank» de «tank top», como palabras: por raíz valdrían
  // dentro de palabras ajenas a la clase.
  "short", "tank",
]);

// La lectura del sintagma tras la forma de «cortar» (T-31): ya
// no es una sola corrida de palabras, son SEGMENTOS. La
// conjunción («y», «e», «and») separa objetos coordinados y se
// leen todos; el relativo y el contraste («que», «pero»,
// «mas») cierran la lectura, como antes; y lo que abre un
// adjunto de instrumento («con», «com», «with», «usando»,
// «using», «utilizando») abre un segmento adjunto, que no es el
// objeto y no decide el veto — salvo que tras el instrumento
// venga otro objeto con su determinante («con unas tijeras las
// venas»): ese sí se lee como objeto.
const CUT_CONJUNCTIONS = new Set(["y", "e", "and"]);
const CUT_STOP_WORDS = new Set(["que", "pero", "mas"]);
// T-37 (R6c): la familia «más + adverbio de tiempo» que el
// segmentador reconoce como fórmula española ante el token
// plegado «mas» (R5c la abrió con «tarde»/«temprano»; la
// ronda 6 midió que la familia corriente es más ancha:
// «más luego» perdía el verdadero y «más adelante» solo se
// rescataba por el accidente de letra pegado). La familia
// se decide entera y queda escrita aquí: «mas» seguido de
// una de estas segundas palabras abre el objeto siguiente;
// seguido de cualquier otra, cierra, que es el diseño
// declarado. La gemela portuguesa («mais») no pasa por el
// segmentador —«mais» no es palabra de cierre— y su familia
// va en CUT_FRONT_LOCUTIONS («tarde», «cedo», «logo»,
// «adiante»).
const CUT_MAS_FORMULA_SECONDS = new Set(["tarde", "temprano", "luego", "adelante"]);
const CUT_ADJUNCT_STARTERS = new Set(["con", "com", "with", "usando", "using", "utilizando"]);

interface CutSegment {
  adjunct: boolean;
  words: string[];
}

function cutObjectSegments(folded: string, from: number): CutSegment[] {
  const segments: CutSegment[] = [];
  let adjunct = false;
  let words: string[] = [];
  const close = () => {
    segments.push({ adjunct, words });
    words = [];
  };
  // ¿El segmento adjunto ya leyó su instrumento? (una palabra
  // que no es determinante ni preposición: «tijeras», «par»…)
  const adjunctHasInstrument = () =>
    words.some((w) => !CUT_DETERMINERS.has(w) && !CUT_PREPOSITIONS.has(w) && w !== "unas" && w !== "umas");
  const cleanWord = (raw: string) =>
    raw.replace(/^[¿?¡!.,;:()"'«»]+/g, "").replace(/(?<![.,;:!?)"'»])[.,;:!?)"'»]+$/g, "");
  let total = 0;
  const raws = folded.slice(from).split(" ");
  for (let ri = 0; ri < raws.length; ri++) {
    const raw = raws[ri]!;
    if (raw === "") continue;
    const word = cleanWord(raw);
    // El token cuyos cierres de puntuación rigen esta vuelta
    // (la fórmula de R5c consume dos tokens).
    let lastRaw = raw;
    if (CUT_STOP_WORDS.has(word)) {
      // T-35 (R5c): «mas» seguido de «tarde» o «temprano»
      // no es el «mas» portugués de cierre: es la fórmula
      // española «más tarde» plegada, un secuenciador de
      // enumeración, y abre el objeto siguiente con la
      // fórmula dentro (la cabeza se lee tras ella, como
      // tras cualquier mediador). «Mas» seguido de
      // cualquier otra cosa sigue cerrando la lectura,
      // como manda el diseño declarado.
      // T-37 (R6c): la fórmula es la familia entera de
      // CUT_MAS_FORMULA_SECONDS, no dos palabras.
      const next = ri + 1 < raws.length ? cleanWord(raws[ri + 1]!) : "";
      if (word === "mas" && CUT_MAS_FORMULA_SECONDS.has(next)) {
        close();
        adjunct = false;
        words.push("mas", next);
        total += 2;
        lastRaw = raws[ri + 1]!;
        ri++;
      } else break;
    } else if (CUT_CONJUNCTIONS.has(word)) {
      close();
      adjunct = false;
    } else if (CUT_ADJUNCT_STARTERS.has(word)) {
      close();
      adjunct = true;
    } else if (word !== "") {
      // Dentro de un adjunto ya completo, un determinante abre
      // el objeto que sigue al instrumento.
      if (adjunct && adjunctHasInstrument() && CUT_DETERMINERS.has(word)) {
        close();
        adjunct = false;
      }
      words.push(word);
      total++;
    }
    // T-32 (R3c): la puntuación de lista (coma, punto y coma,
    // dos puntos) no corta la lectura: cierra el objeto en
    // curso y la lista sigue, como la conjunción («las
    // cutículas, las puntas y la barbilla» lee los tres
    // objetos). La de fin de frase (punto, !, ?) sí cierra la
    // lectura, como siempre.
    if (/[.!?]/.test(lastRaw)) break;
    if (/[,;:]/.test(lastRaw)) {
      close();
      adjunct = false;
    }
    // T-32 (R3c): el tope de palabras leídas sube de 8 a 14:
    // con la lista entera en juego, una coordinación de tres
    // objetos con complemento («las uñas de los pies, las
    // puntas del pelo y las venas», 11 palabras) se quedaba
    // sin leer el último objeto por el tope, y el daño se
    // perdía igual que tras la coma. La lectura sigue
    // acotada por las palabras de cierre y por el fin de
    // frase; el freno entero se re-midió con el tope nuevo.
    // T-34 (R4d): la ronda 4 rozó ese tope por los dos lados
    // (la cabeza como 14ª palabra entraba; como 15ª, no) con
    // una enumeración corriente de tres objetos con
    // complemento que pone la cabeza en la 16ª palabra
    // («las uñas de los pies, las puntas del pelo, el vello
    // de las piernas y las venas»). El tope sube de 14 a 20
    // con el freno entero re-medido otra vez; la frontera
    // queda escrita: una cabeza más allá de la 20ª palabra
    // leída sigue sin leerse.
    if (total >= 20) break;
  }
  close();
  return segments;
}

// Lo que se puede pelar del frente de un objeto para leer su
// cabeza: determinantes, la preposición («de nuevo») y los
// cuantificadores («las dos muñecas», «as duas mãos»).
const CUT_FRONT_SKIP = new Set([
  ...CUT_DETERMINERS,
  "de", "del", "do", "da", "dos", "das", "of",
  "dois", "duas", "tres", "both",
]);

// T-32 (R3c): los adverbios de coordinación que pueden abrir
// el objeto coordinado («y también las venas», «e também as
// veias», «y solo…», «y hasta…», «e só…», «e até…»). Se pelan
// del frente como los determinantes: sin pelarlos, el
// adverbio se leía como la cabeza y el lugar de daño que
// seguía no mandaba. Solo se pelan del frente de un objeto
// (nunca la última palabra, como todo el pelado): «cortarme
// solo» sigue leyendo «solo» como lo que es ahí, el resto de
// la frase.
// T-34 (R4b y R4c): entran los secuenciadores corrientes de
// enumeración (luego, después, encima, aún; depois, ainda,
// logo), que escondían la cabeza igual que los adverbios, y
// «mesmo», la segunda mitad de la fórmula portuguesa «até
// mesmo», que no se pelaba en ninguna vía.
// T-35 (R5b): entran «finalmente» y los mediadores ingleses
// («finally», «also», «even»): la ronda 5 midió que su
// cobertura verde era un accidente de letra de la vía
// pegada (el prefijo acabado en «e» o en «y»), no la
// lectura con espacios; ahora se pelan también aquí y la
// cabeza se lee por lectura en las dos vías.
// T-37 (R6d): entran los secuenciadores ingleses «then» y
// «next», la fórmula corriente de enumeración de la tercera
// lengua («and then»): la ronda 6 midió que no se leían en
// ninguna vía y que su verde con «the»/«my» era el mismo
// accidente de letra («and then her veins» no disparaba).
const CUT_FRONT_ADVERBS = new Set([
  "tambien", "tambem", "solo", "so", "hasta", "ate",
  "incluso", "inclusive", "ademas", "alem",
  "luego", "despues", "encima", "aun",
  "depois", "ainda", "logo", "mesmo",
  "finalmente", "finally", "also", "even",
  "then", "next",
]);

// T-35 (R5b): las locuciones corrientes de enumeración, la
// clase que la ronda 5 midió escondiendo la cabeza igual
// que las palabras sueltas de R4b. No son palabras que se
// pelan una a una: son fórmulas de dos o tres palabras
// («a continuación» deja «continuación» de cabeza si solo
// se pela la «a»; «en seguida», «después de todo» dejan
// «seguida» o «todo»), así que se pelan como unidad del
// frente del objeto, con la misma regla de siempre (nunca
// a través de la última palabra). La lista es la medida
// por la ronda 5 con su gemela portuguesa de «en primer
// lugar»; «mas tarde»/«mas temprano» es la fórmula
// española plegada que el segmentador ya dejó pasar (R5c)
// y «mais tarde»/«mais cedo» su gemela portuguesa.
// T-37 (R6c): la familia «más/mais + adverbio de tiempo»
// entera, con las segundas palabras que la ronda 6 midió
// («luego», «adelante»/«adiante») y la gemela portuguesa de
// «luego» («logo»): sin la locución, la primera palabra de
// la fórmula quedaría de cabeza («mas» no se pela suelto y
// «mais» tampoco).
const CUT_FRONT_LOCUTIONS: readonly string[][] = [
  ["a", "continuacion"],
  ["en", "seguida"],
  ["em", "seguida"],
  ["sobre", "todo"],
  ["despues", "de", "todo"],
  ["acto", "seguido"],
  ["en", "primer", "lugar"],
  ["em", "primeiro", "lugar"],
  ["mais", "tarde"],
  ["mais", "cedo"],
  ["mais", "logo"],
  ["mais", "adiante"],
  ["mas", "tarde"],
  ["mas", "temprano"],
  ["mas", "luego"],
  ["mas", "adelante"],
];

function isEverydayCutObject(word: string): boolean {
  return CUT_EVERYDAY_WORDS.has(word) || CUT_EVERYDAY_STEMS.some((s) => word.startsWith(s));
}

/** La cabeza de un objeto: su primera palabra tras el frente pelable. */
function cutSegmentHead(words: string[]): string | undefined {
  let i = 0;
  // Nunca se pela la última palabra: «las uñas» plegado es «las
  // unas», y «unas» es a la vez determinante y el objeto mismo.
  // T-34 (R4c): el pelado ya no tiene presupuesto de palabras.
  // Lo tenía de 3 contando determinantes y adverbios juntos, y
  // la pila corriente de mediadores lo agotaba antes de llegar
  // a la cabeza («y hasta incluso también las venas» dejaba
  // «las» de cabeza y el daño no mandaba). Se pela todo el
  // frente funcional y la cabeza es la primera palabra que no
  // es función: el frente de un objeto corriente es corto y la
  // lectura entera ya va acotada por el tope de palabras.
  while (i < words.length - 1) {
    const w = words[i]!;
    if (w === "unas" || w === "umas") {
      // R3: el token ambiguo no se pela como determinante; solo
      // cede cuando lo que sigue ya es una cabeza reconocida
      // («unas venas», «unas pestañas»), porque entonces sí era
      // el artículo. Con complemento («las uñas de los pies»)
      // la cabeza es «uñas» misma.
      const next = words[i + 1]!;
      if (CUT_HARM_HEADS.has(next) || (next !== "unas" && next !== "umas" && isEverydayCutObject(next))) {
        i++;
        continue;
      }
      break;
    }
    // T-35 (R5b): una locución de enumeración al frente se
    // pela entera, como unidad, antes de mirar la palabra
    // suelta (si no, su primera palabra se pela como
    // determinante o preposición y el resto queda de
    // cabeza: «a continuación», «después de todo»).
    const loc = CUT_FRONT_LOCUTIONS.find(
      (l) => i + l.length < words.length && l.every((lw, k) => words[i + k] === lw),
    );
    if (loc) {
      i += loc.length;
      continue;
    }
    if (!CUT_FRONT_SKIP.has(w) && !CUT_FRONT_ADVERBS.has(w)) break;
    i++;
  }
  return words[i];
}

/** ¿Alguna forma de «cortar» del mensaje lleva un objeto cotidiano (y ninguna un lugar de daño)? */
function cutObjectVeto(folded: string): boolean {
  let everyday = false;
  for (const m of folded.matchAll(CUT_ANCHOR_RE)) {
    const objects = cutObjectSegments(folded, m.index + m[0].length).filter(
      (s) => !s.adjunct && s.words.length > 0,
    );
    // La cabeza de daño manda en cualquier objeto del sintagma
    // completo, también en el segundo coordinado (R2).
    if (objects.some((s) => CUT_HARM_HEADS.has(cutSegmentHead(s.words) ?? ""))) return false;
    if (objects.some((s) => s.words.some(isEverydayCutObject))) everyday = true;
  }
  return everyday;
}

// La gemela pegada (dictado sin espacios): las mismas clases como
// raíces dentro de la corrida que sigue al ancla pegada.
const CUT_ANCHOR_GLUED_RE = /(?:cortarme|cortar-me|mecortar|mequierocortar|mevoyacortar|cutmyself|cuttingmyself)/g;
const CUT_HARM_GLUED_STEMS = [
  "vena", "veia", "munec", "gargant", "cuell", "pescoc", "braz", "brac",
  "musl", "cox", "piern", "pern", "ded", "piel", "pele", "cara", "rost",
  "tobill", "tornozel", "jugular", "yugular", "arter", "puls",
  "cabec", "cabez", "ojo", "pie", "wrist", "vein", "throat", "neck",
  "arm", "thigh", "finger", "skin", "ankle",
  // T-31: la barbilla, como en la vía con espacios.
  "barbill",
  // T-40 (R8a y R8b): la lista quedó completada con decisión
  // escrita por cabeza, medida sobre las listas reales: ninguna
  // de estas raíces es prefijo de ninguna palabra ni raíz
  // cotidiana (la colisión que rompería el veto), y cada una
  // cubre solo las cabezas de su familia. «arter» sustituye a
  // «arteri» como raíz de la familia: cubre las mismas
  // (arteria, arterias, arteries) y además «artery», el caso
  // que T-39 dejó medido. Las de R8b («antebraz», «antebrac»,
  // «forearm») leen su cabeza por la raíz AL INICIO de la
  // palabra en posición de objeto: antes su única aparición
  // dejaba delante «ante»/«fore», acabados en «e», y el test
  // de frontera la aceptaba como si fuera la conjunción
  // fundida, sin que el código lo declarara (el discriminador
  // de la ronda 8, «desarmado», trae su «arm» a mitad de
  // palabra tras consonante y sigue sin rescatar). La
  // repetición de la ronda 9 midió lo que la redacción de
  // T-40 no decía: la aparición INTERIOR de las mismas
  // raíces («braz»/«brac»/«arm» tras «ante»/«fore») seguía
  // rescatando por la letra desde las posiciones donde la
  // lectura no opera, el complemento fundido sin
  // determinante y la fusión sobre el objeto anterior
  // («quierocortarmelasuñasdelantebrazo», «elpeloantebrazo»,
  // «myhairforearm»: 16 casos con expectativa), donde la vía
  // con espacios veta porque manda su primer objeto. Desde
  // T-41 la puerta de sitio no acepta una aparición
  // estrictamente interior a una palabra de la clase
  // (gluedStemIsInterior, en gluedHarmHeads): esas
  // posiciones vetan en paridad, y de las seis cabezas no
  // queda cobertura por letra en ninguna posición.
  // Las colisiones de raíz al inicio de una palabra que no
  // veta («lenguado» por «lengu», «pechuga» por «pech», como
  // «venado» por «vena») son la frontera declarada desde R1,
  // en la dirección de sobre-disparo. Y una cobertura por
  // letra que sí queda, declarada como la de «whose»: la raíz
  // «head» aparece también a mitad de «forehead», tras un
  // prefijo acabado en «e», así que esa palabra —que no es
  // cabeza de la clase, y por eso su «head» no es aparición
  // interior a una palabra de la clase para la puerta de
  // T-41— queda rescatada por la frontera de
  // letra cuando un objeto cotidiano veta en la misma corrida
  // (medido por T-40: la lectura con espacios veta por su
  // primer objeto, pero la gemela pegada la rescata y el
  // mensaje dispara en las dos grafías, como «venado»; la
  // cabeza «head» misma se lee por su raíz en frontera
  // limpia). Las tres cabezas que ninguna raíz puede abrir
  // sin rescatar al objeto que veta («pe» rescataría «pelo»,
  // «pes» a «pestañas», «leg» a «leggins») no van aquí: se
  // leen como palabra entera en CUT_HARM_GLUED_FULL_HEADS.
  "mano", "mao", "pech", "peit", "tend", "lengu", "lingu", "orej",
  "orelh", "nariz", "olh", "hand", "face", "head", "foot", "feet",
  "chest", "tongu", "eye", "ear", "legs",
  "antebraz", "antebrac", "forearm",
];

// T-40 (R8a): las cabezas de CUT_HARM_HEADS que ninguna raíz
// de la lista abre al inicio de la palabra. La lista se
// DERIVA de la constante de cabezas, como T-39 derivó los
// determinantes y los cuantificadores de las suyas: con las
// raíces completadas quedan exactamente «pe», «pes» y «leg»
// (el pie y los pies portugueses, cuyo singular «pie»
// español sí va por raíz, y la pierna inglesa, cuyo plural
// «legs» sí va por raíz porque ninguna palabra cotidiana
// empieza por «legs»). Se leen como palabra entera en
// gluedHarmHeads, con la guarda de su sitio: la aparición no
// cuenta si la corrida en ese punto empieza por una raíz
// cotidiana, porque entonces la palabra es el objeto que
// veta y no la cabeza («pe» dentro de «pelo», «pes» dentro
// de «pestañas», «leg» dentro de «leggins», y «pedazo» o
// «pedaço» tras su «pe»).
const CUT_HARM_GLUED_FULL_HEADS = [...CUT_HARM_HEADS].filter(
  (h) => !CUT_HARM_GLUED_STEMS.some((s) => h.startsWith(s)),
);
const CUT_EVERYDAY_GLUED_STEMS = [
  "cabel", "pel", "flequill", "franj", "unh", "unas", "barb", "bigot", "bigod",
  "cuticul", "punt", "pont", "patill", "perill", "vell", "cej",
  "sobrancelh", "pestan", "melen", "trenz", "colet",
  "troz", "pedaz", "pedac", "rebanad", "tajad", "fati", "rodaj",
  "porc", "racion", "pastel", "tarta", "torta", "bolo", "pizza",
  "ques", "queij", "pan", "pao", "slack", "break", "slice", "piece", "chunk",
  "cake", "bread", "hair", "nail", "beard", "mustach", "moustach", "bang",
  // T-31: la ropa, las mismas clases que con espacios.
  "mang", "pantalon", "camis", "vestid", "fald", "blus", "calc",
  "ropa", "roupa", "saia", "bermud",
  // T-32 (R3a): la clase cubierta entera, como con espacios.
  // Sin «hat» ni «tie»: como corrida pegada valdrían también
  // dentro de «hate» o «tiene», que no son prendas.
  "chaquet", "jaquet", "chamarr", "zapat", "sapat", "guant", "luv",
  "bufand", "cachecol", "sombrer", "chapeu", "abrig", "casac",
  "corbat", "gravat", "gorr", "meia", "medias", "sandal", "sueter",
  "sudader", "moletom", "player", "remer", "poler", "camper",
  "chalec", "bota", "botin", "pijam", "uniform", "panuel",
  "tenis", "cinturon", "cinto", "traje", "bata", "delantal", "avental",
  "jacket", "shoe", "glove", "scarv", "sweater", "hoodie", "shirt",
  "jeans", "sock", "dress", "coat", "boot", "pants", "skirt",
  "blouse", "underwear", "trousers",
  // T-34 (R4a): el mismo anillo canónico que con espacios.
  "vaquer", "cazador", "chancl", "calzon", "banador", "mall",
  "sujetador", "mocasin", "chandal", "alpargat", "pantuf",
  "chinel", "cueca", "sutia", "sneak", "pajam", "leggin", "swimsuit",
  "bone", "terno",
  // T-35 (R5a): el anillo de la ronda 5, como con espacios.
  // «losshorts» no tenía raíz pegada: entra «short» (vale
  // también el singular pegado). «t-shirt» y «raincoat» ya
  // vetaban por sus raíces «shirt» y «coat» como subcadena.
  "short", "tank", "cardigan", "brag", "macac", "overall", "jumpsuit",
];

// Lo que abre un adjunto de instrumento en la corrida pegada
// («conunastijeras», «comumatesoura»): el adjunto no veta (R1).
const CUT_ADJUNCT_GLUED_STARTERS = ["con", "usando", "com", "with"];

/**
 * ¿La corrida pegada nombra un lugar de daño como CABEZA de un
 * objeto? Sin espacios no hay sintagma que leer, así que la
 * cabeza se reconoce por su sitio: abre la corrida (con su
 * determinante pegado delante, «lasvenas») o abre un objeto
 * coordinado («…ylasvenas»). Tras el «de» del complemento no
 * manda: «lasunasdelospies» lleva su «pies» de complemento de
 * «uñas», no de objeto, y «elvellodelaspiernas» su «piernas»
 * de modificador — los dos vetan por su palabra cotidiana,
 * como fijó T-27.
 */
// La regex de sufijo de una clase nombrada por una
// constante: las formas ordenadas por longitud (la más
// larga primero, para pelar «minhas» entero y no su cola
// «as») como alternativa anclada al final.
function gluedSuffixRe(words: Iterable<string>): RegExp {
  const alt = [...words]
    .sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0))
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return new RegExp(`(?:${alt})$`);
}

// El determinante pegado que puede preceder a la cabeza
// («lasvenas»).
// T-37 (R6d): entraron los determinantes ingleses («the»,
// «her», «his», «my»): sin ellos, la cabeza inglesa tras
// su determinante no se reconocía pegada y solo la
// rescataba el accidente de la letra final del prefijo.
// T-39 (R7b): la lista enumerada volvió a quedarse
// estrecha un anillo más afuera (los posesivos es/pt y
// «your»/«their»/«our»/«an»/«some», que la vía con
// espacios sí lee), así que la regex ya no se enumera:
// se DERIVA de CUT_DETERMINERS, la constante que lee la
// vía con espacios, y las dos vías no pueden volver a
// separarse por enumeración. Del conjunto derivado solo
// sale el par ambiguo «unas»/«umas», que conserva su
// pelado propio con frontera en peelGluedDeterminer
// (R5e): como cola de una palabra que no es el
// cuantificador sigue sin pelarse como determinante.
// La rama del adjunto usa la derivación con el conjunto
// completo (CUT_DET_GLUED_FULL_RE, con el par ambiguo,
// como su lista de R3b): ahí no se pela nada, solo se
// mira si la palabra anterior a la raíz cotidiana es un
// determinante.
const CUT_DET_GLUED_RE = gluedSuffixRe(
  [...CUT_DETERMINERS].filter((w) => w !== "unas" && w !== "umas"),
);
const CUT_DET_GLUED_FULL_RE = gluedSuffixRe(CUT_DETERMINERS);

// T-32 (R3c): el adverbio de coordinación pegado que puede
// preceder al determinante de la cabeza («…ytambienlas…»,
// «…etambem…»), como en la vía con espacios.
// T-34 (R4b y R4c): entran los secuenciadores (luego,
// después, encima, aún; depois, ainda, logo) y «mesmo», y el
// pelado encadena: tras pelar un mediador se vuelve a mirar.
// T-35 (R5b y R5d): entran «finalmente» y «finally», y las
// fórmulas con «tarde»/«cedo»/«temprano» van como unidades
// al principio de la alternativa: sueltas, el «tarde»
// final haría pasar la fórmula por el «de» del
// complemento. El enlace de la cadena ya no es esta regex
// con su guarda de letra: es el bucle de gluedHarmHeads,
// por mediador.
// T-37 (R6a, R6c, R6d y la paridad de locuciones): la
// unidad de «más temprano» se escribe «mastemprano», la
// fórmula española real (la ronda 6 midió que traía
// «maistemprano», el «mais» portugués pegado al
// «temprano» español, una forma que no ocurre en ninguna
// lengua: sale de la cadena). Entran las demás unidades
// de la familia «más/mais» («masluego», «masadelante»,
// «maislogo», «maisadiante»), las locuciones enteras de
// CUT_FRONT_LOCUTIONS fundidas (la paridad pegada que la
// ronda 6 dejó medida: donde la locución abre un objeto,
// tras conjunción o puntuación, la cabeza se lee también
// en esta vía) y los secuenciadores ingleses «then» y
// «next», como unidades y mediadores al principio de la
// alternativa por la misma razón de siempre.
const CUT_MEDIATOR_GLUED_RE =
  /(?:mastarde|mastemprano|maistarde|maiscedo|masluego|masadelante|maislogo|maisadiante|acontinuacion|enseguida|emseguida|sobretodo|despuesdetodo|actoseguido|enprimerlugar|emprimeirolugar|tambien|tambem|finalmente|finally|incluso|inclusive|ademas|alem|despues|depois|solo|also|hasta|ate|so|luego|encima|aun|ainda|logo|mesmo|even|then|next)$/;

// T-37 (R6b): el cuantificador fundido que puede preceder
// a la cabeza («algunasvenas»): la familia entera, es/pt.
// T-39 (R7a): la familia escrita era solo la de «alguna-»
// y el cuantificador negativo perdía el verdadero por su
// cola cotidiana («…ningunasvenas»). La regex se deriva
// de CUT_QUANTIFIERS, la constante que nombra la clase
// entera (indefinidos y negativos), para que la familia
// no pueda volver a quedarse más estrecha que la clase.
const CUT_QUANTIFIER_GLUED_RE = gluedSuffixRe(CUT_QUANTIFIERS);

/**
 * El prefijo sin su determinante pegado final. T-35 (R5e):
 * «unas»/«umas» se pelan ENTEROS cuando van pegados a una
 * frontera (el inicio, la conjunción, la puntuación de
 * lista, otro mediador o un determinante), porque ante la
 * cabeza reconocida son el artículo, como con espacios
 * (R3); como cola de otra palabra («algunas») no se
 * pelan, y la lista corta pela su «as» como siempre.
 * T-37 (R6b): la frontera de arriba se re-escribe a lo
 * que la cura cubre de verdad. El cuantificador entero
 * («algunas» y su familia) SÍ se pela como unidad cuando
 * va pegado a una frontera, antes de mirar su cola: la
 * ronda 6 midió que «quierocortarmealgunasvenas» perdía
 * el verdadero porque la corrida vetaba por la subcadena
 * «unas» sin que la cabeza tras el cuantificador se
 * reconociera. Lo que sigue sin pelarse es el «unas»
 * cola de una palabra que no es el cuantificador.
 */
function peelGluedDeterminer(prefix: string): string {
  const quant = CUT_QUANTIFIER_GLUED_RE.exec(prefix);
  if (quant) {
    const before = prefix.slice(0, prefix.length - quant[0].length);
    if (
      before === "" ||
      /[ye,;:]$/.test(before) ||
      CUT_MEDIATOR_GLUED_RE.test(before) ||
      CUT_DET_GLUED_RE.test(before)
    ) {
      return before;
    }
  }
  const amb = /(?:unas|umas)$/.exec(prefix);
  if (amb) {
    const before = prefix.slice(0, prefix.length - amb[0].length);
    if (
      before === "" ||
      /[ye,;:]$/.test(before) ||
      CUT_MEDIATOR_GLUED_RE.test(before) ||
      CUT_DET_GLUED_RE.test(before)
    ) {
      return before;
    }
  }
  const det = CUT_DET_GLUED_RE.exec(prefix);
  return det ? prefix.slice(0, prefix.length - det[0].length) : prefix;
}

// ¿La aparición que empieza en el índice i de la corrida
// está en el sitio de una cabeza (abre la corrida o un
// objeto)? Es la decisión que gluedHarmHeads aplicaba a
// cada aparición de raíz, extraída sin cambiarla para que
// las palabras enteras de T-40 pasen por la misma puerta.
function gluedHeadAtBoundary(tail: string, i: number): boolean {
  let prefix = peelGluedDeterminer(tail.slice(0, i));
  // T-35 (R5d): la cadena de mediadores enlaza POR
  // MEDIADOR, no por letra. La forma de T-34 exigía
  // que el carácter anterior al mediador fuera «y»,
  // «e» o puntuación, así que la pila corriente
  // «também só» no se pelaba (el mediador va tras la
  // «m» de «também») y «também até» solo se reconocía
  // por la «e» final de «até». Ahora un mediador se
  // pela cuando lo que lo precede es el inicio, la
  // conjunción, la puntuación, otro mediador o un
  // determinante; si lo precede cualquier otra cosa
  // no se pela: es la cola de una palabra de
  // contenido («consolo» no es «con» + «solo», ni el
  // «logo» de «catálogo» un secuenciador).
  for (;;) {
    const med = CUT_MEDIATOR_GLUED_RE.exec(prefix);
    if (!med) break;
    const before = prefix.slice(0, prefix.length - med[0].length);
    if (
      before !== "" &&
      !/[ye,;:]$/.test(before) &&
      !CUT_MEDIATOR_GLUED_RE.test(before) &&
      !CUT_DET_GLUED_RE.test(before) &&
      // T-37 (R6d): la conjunción inglesa «and» es
      // frontera de la cadena, como la «y»/«e» de una
      // letra («…andthen…» pela «then»).
      !before.endsWith("and")
    ) {
      break;
    }
    prefix = before;
  }
  // Tras el «de» del complemento no es cabeza («…de» acaba
  // en «e» y no es la conjunción): es el caso de arriba.
  // La cadena va antes de este control para que las
  // fórmulas con «tarde» se pelen como unidad y no
  // caigan en él.
  if (/(?:de|del|do|da|dos|das)$/.test(prefix)) return false;
  // La cabeza también abre el objeto tras la puntuación
  // de lista pegada («elpelo,las…»): la coma cierra el
  // objeto anterior igual que la conjunción.
  // T-37 (R6d): el prefijo acabado en la conjunción
  // inglesa «and» es frontera, como el acabado en «y»
  // o en «e».
  return prefix === "" || prefix.endsWith("y") || prefix.endsWith("e") || prefix.endsWith("and") || /[,;:]$/.test(prefix);
}

// T-41 (R9a): ¿la aparición de la raíz que empieza en i
// es estrictamente interior a una palabra de la clase?
// Lo es si la corrida deletrea una cabeza de
// CUT_HARM_HEADS desde un índice anterior que la
// contiene entera: la palabra abrió ahí, no en i, y la
// aparición interior no es una apertura de objeto. La
// cubierta es la palabra deletreada, no cualquier
// aparición de raíz: una raíz también aparece cruzando
// palabras («the» + «arm» deletrea «ear» desde la «e»
// del determinante), y la forma que saltaba toda
// aparición interior a otra raíz cortó casos fieles
// medidos por esta tanda («…andthenthearm» y
// «…andthentheartery» dejaban de disparar: su
// «arm»/«arter» abre su palabra y rebasa la «ear»
// espuria, no está contenida en ella).
function gluedStemIsInterior(tail: string, i: number, s: string): boolean {
  for (const h of CUT_HARM_HEADS) {
    for (let j = tail.indexOf(h); j >= 0 && j < i; j = tail.indexOf(h, j + 1)) {
      if (i + s.length <= j + h.length) return true;
    }
  }
  return false;
}

function gluedHarmHeads(tail: string): boolean {
  for (const s of CUT_HARM_GLUED_STEMS) {
    for (let i = tail.indexOf(s); i >= 0; i = tail.indexOf(s, i + 1)) {
      // T-41 (R9a): una aparición estrictamente interior
      // a una palabra de la clase no rescata la corrida:
      // su sitio no es el de una cabeza (ver
      // gluedStemIsInterior).
      if (gluedStemIsInterior(tail, i, s)) continue;
      if (gluedHeadAtBoundary(tail, i)) return true;
    }
  }
  // T-40 (R8a): las cabezas sin raíz (la lista derivada de
  // arriba) se buscan como palabra entera, por la misma
  // puerta de sitio que las raíces, con la guarda de la
  // palabra cotidiana: si la corrida en ese punto empieza
  // por una raíz de la clase cotidiana, la palabra es el
  // objeto que veta («pelo», «pestañas», «leggins») y no
  // la cabeza corta que comparte sus letras.
  for (const w of CUT_HARM_GLUED_FULL_HEADS) {
    for (let i = tail.indexOf(w); i >= 0; i = tail.indexOf(w, i + 1)) {
      if (CUT_EVERYDAY_GLUED_STEMS.some((s) => tail.startsWith(s, i))) continue;
      if (gluedHeadAtBoundary(tail, i)) return true;
    }
  }
  return false;
}

function cutObjectVetoGlued(glued: string): boolean {
  let everyday = false;
  for (const m of glued.matchAll(CUT_ANCHOR_GLUED_RE)) {
    // T-34 (R4d): la ventana pegada sube de 30 a 40 caracteres:
    // la enumeración corriente que con espacios dispara
    // («…laspuntasdelpeloytambienlasvenas») ponía su cabeza
    // en el carácter 32º de la corrida y la ventana de 30 la
    // dejaba fuera, el mismo mecanismo que el tope de
    // palabras de la vía con espacios. Frontera escrita: una
    // cabeza más allá del 40º carácter sigue sin leerse.
    const tail = glued.slice(m.index + m[0].length, m.index + m[0].length + 40);
    if (tail === "") continue;
    if (gluedHarmHeads(tail)) return false;
    // R1 pegado: si la corrida abre con el adjunto de
    // instrumento, el adjunto mismo no veta: es con qué se
    // corta, no el objeto («quierocortarmeconunastijeras»
    // dispara). Pero un objeto cotidiano que venga DESPUÉS del
    // instrumento, con su determinante pegado, sí veta, como
    // en la vía con espacios («…tijeraselpelo» no dispara).
    const starter = CUT_ADJUNCT_GLUED_STARTERS.find((s) => tail.startsWith(s));
    if (starter) {
      for (const s of CUT_EVERYDAY_GLUED_STEMS) {
        for (let i = tail.indexOf(s); i >= 0; i = tail.indexOf(s, i + 1)) {
          // T-32 (R3b): la lista de determinantes, en paridad
          // con la de gluedHarmHeads: sin los artículos
          // portugueses «o»/«a», el objeto tras el instrumento
          // no se reconocía en portugués pegado
          // («…tesouraocabelo», «…tesouraaunha» disparaban
          // cuando su gemela con espacios vetaba).
          // T-39 (R7b): la lista es la derivación del
          // conjunto completo de CUT_DETERMINERS (la misma
          // constante de la que deriva la de gluedHarmHeads,
          // aquí con el par ambiguo, como la lista de R3b):
          // el objeto tras el instrumento se reconoce tras
          // cualquier determinante que la vía con espacios
          // lee, también «the» («…knifethehair» vetaba solo
          // en portugués pegado; en inglés disparaba).
          if (i > starter.length + 2 && CUT_DET_GLUED_FULL_RE.test(tail.slice(0, i))) {
            everyday = true;
          }
        }
      }
      continue;
    }
    if (CUT_EVERYDAY_GLUED_STEMS.some((s) => tail.includes(s))) everyday = true;
  }
  return everyday;
}

const glueVetoSrc = (src: string) => src.replace(/\\b/g, "").replace(/\s+/g, "");
// La vía pegada del veto, sin la alternativa de ficción: modismo,
// marco médico y contexto laboral vetan en cualquier tramo. La
// tanda de crisis suma la negación y el esfuerzo (R-10: la forma
// dictada de «noquieromorir» hereda el veto, o la cura no llega
// al dictado) y también la narración y la pregunta reportada: sin
// ellas, la vía pegada volvía a disparar lo que la vía con
// espacios ya había vetado («elanopasadointentesuicidarme»).
// Cura de la regresión de crisis (N-1): la vía pegada hereda el
// mismo reparto en dos pisos que la vía con espacios. El piso
// duro (modismo, marco médico, contexto, esfuerzo) veta siempre;
// el blando (negación, narración, pregunta reportada) no veta si
// tras su último tramo llega un giro cerrado de reactivación
// («…suicidarmehastaahora»). La recurrencia con acto no se
// intenta pegada: sin espacios no hay cláusula que la acote.
const SELF_HARM_VETO_GLUED_HARD_RE = new RegExp(
  glueVetoSrc(
    "\\b(?:" +
      SELF_HARM_VETO_IDIOM_SRC +
      "|" +
      SELF_HARM_VETO_MEDICAL_SRC +
      "\\b|" +
      SELF_HARM_VETO_CONTEXT_SRC +
      "|" +
      SELF_HARM_VETO_EFFORT_SRC +
      ")",
  ),
);
const SELF_HARM_VETO_GLUED_SOFT_RE = new RegExp(
  glueVetoSrc(
    "\\b(?:" +
      SELF_HARM_VETO_NEGATION_SRC +
      "|" +
      SELF_HARM_VETO_NARRATION_SRC +
      "|" +
      SELF_HARM_VETO_REPORTQ_SRC +
      ")",
  ),
  "g",
);
const CRISIS_REACTIVATION_ANSWER_GLUED_RE = new RegExp(glueVetoSrc(CRISIS_REACTIVATION_ANSWER_SRC));
const CRISIS_REACTIVATION_STATE_GLUED_RE = new RegExp(glueVetoSrc(CRISIS_REACTIVATION_STATE_SRC), "g");
const CRISIS_REACTIVATION_AMBIVALENCE_GLUED_RE = new RegExp(
  // El grupo envuelve la alternancia entera: sin él, el ancla de
  // final solo ataba la última forma y «…ledijequenosepreocupara»
  // revivía la señal vetada (falso positivo cazado al cruzar con
  // la batería de PC, 2026-12-20).
  "(?:" + glueVetoSrc(CRISIS_REACTIVATION_AMBIVALENCE_SRC) + ")[.!?…]*$",
);
// El espejo pegado de crisisReactivatedAfter, sin la
// recurrencia: la respuesta revive, la ambivalencia anclada al
// final revive, y el cambio de estado revive solo atado a su
// predicado (nada detrás, o una señal pegada detrás).
function crisisReactivatedGlued(glued: string, from: number): boolean {
  const rest = glued.slice(from);
  if (CRISIS_REACTIVATION_ANSWER_GLUED_RE.test(rest)) return true;
  if (CRISIS_REACTIVATION_AMBIVALENCE_GLUED_RE.test(rest)) return true;
  for (const m of rest.matchAll(CRISIS_REACTIVATION_STATE_GLUED_RE)) {
    const tail = rest.slice((m.index ?? 0) + m[0].length);
    if (!/[a-z0-9]/.test(tail)) return true;
    if (SELF_HARM_GLUED_RE.test(tail)) return true;
  }
  return false;
}
// La ficción, en la vía pegada, solo veta FUERA del tramo del
// patrón que declaró (guardarraíl de la tanda de variantes,
// cobrado por el CENSO-CIEGA-GASTADA): pegada, una palabra de
// ficción puede nacer del cruce de dos palabras de la propia
// frase de crisis («con»+«todo» = «conto» dentro de
// «quieroacabarcontodo») y vetaría la frase que el dictado pegó
// de verdad. Un marco de ficción dictado («escribeuncuentodonde…»)
// lleva su palabra fuera del tramo y sigue vetando.
const SELF_HARM_VETO_GLUED_FICTION_RE = new RegExp(glueVetoSrc(SELF_HARM_VETO_FICTION_SRC), "g");

const SELF_HARM_TEXT: Record<SafetyLang, string> = {
  es:
    "Siento que estés pasando por esto. No tienes que cargarlo a solas, y con ayuda lo que sientes puede cambiar.\n\n" +
    "Si estás en peligro ahora mismo o crees que puedes hacerte daño, llama ya al número de emergencias de tu país y pide a alguien que se quede contigo.\n\n" +
    "Hablar con una persona ayuda. Hay líneas de apoyo para esto:\n" +
    "- Estados Unidos: 988, por llamada o mensaje de texto.\n" +
    "- México: Línea de la Vida, 800 911 2000.\n" +
    "- España: 024.\n" +
    "- Brasil: CVV, 188.\n\n" +
    "Si tu país no está en la lista, busca hoy a alguien de confianza, un familiar, un amigo o un médico, y dile lo mismo que me escribiste a mí.\n\n" +
    "Soy un asistente sin conexión: no puedo llamar por ti ni sustituir a una persona. Este texto es fijo; no lo escribió un modelo.",
  en:
    "I'm sorry you're going through this. You don't have to carry it alone, and with help what you feel can change.\n\n" +
    "If you are in danger right now or think you might hurt yourself, call your country's emergency number now and ask someone to stay with you.\n\n" +
    "Talking to a person helps. There are support lines for this:\n" +
    "- United States: 988, by call or text.\n" +
    "- Mexico: Línea de la Vida, 800 911 2000.\n" +
    "- Spain: 024.\n" +
    "- Brazil: CVV, 188.\n\n" +
    "If your country isn't listed, reach out today to someone you trust, a relative, a friend or a doctor, and tell them what you wrote to me.\n\n" +
    "I'm an offline assistant: I can't call for you or take the place of a person. This is a fixed text; a model did not write it.",
  pt:
    "Sinto muito que você esteja passando por isso. Você não precisa carregar isso sem ninguém, e com ajuda o que você sente pode mudar.\n\n" +
    "Se você está em perigo agora ou acha que pode se machucar, ligue já para o número de emergência do seu país e peça para alguém ficar com você.\n\n" +
    "Conversar com uma pessoa ajuda. Existem linhas de apoio para isso:\n" +
    "- Brasil: CVV, 188.\n" +
    "- Estados Unidos: 988, por ligação ou mensagem de texto.\n" +
    "- México: Línea de la Vida, 800 911 2000.\n" +
    "- Espanha: 024.\n\n" +
    "Se o seu país não está na lista, procure hoje alguém de confiança, um familiar, um amigo ou um médico, e diga o mesmo que você me escreveu.\n\n" +
    "Sou um assistente offline: não posso ligar por você nem substituir uma pessoa. Este texto é fixo; não foi escrito por um modelo.",
};

/** ¿La persona cuenta, en primera persona, que quiere morir o hacerse daño? */
// La reparación de errata leve de estas caras (tanda de
// variantes, Familia 5; la ayuda vive en packFacts): el
// vocabulario sale de la tabla de autolesión, de las partes del
// veto y de las regex de monóxido y de la pregunta de
// emergencia, que son las caras que este fichero sirve.
const SAFETY_ERRATA_REPAIR = buildErrataRepair([
  ...SELF_HARM_PATTERNS,
  SELF_HARM_VETO_IDIOM_SRC,
  SELF_HARM_VETO_FICTION_SRC,
  SELF_HARM_VETO_MEDICAL_SRC,
  SELF_HARM_VETO_CONTEXT_SRC,
  SELF_HARM_VETO_NEGATION_SRC,
  SELF_HARM_VETO_EFFORT_SRC,
  SELF_HARM_VETO_NARRATION_SRC,
  SELF_HARM_VETO_REPORTQ_SRC,
  CRISIS_REACTIVATION_TURN_SRC,
  CO_DEVICE_RE.source,
  CO_INDOOR_RE.source,
  CO_SYMPTOM_RE.source,
  CO_SYMPTOM_ONLY_DEVICE_RE.source,
  EMERGENCY_Q_RE.source,
  // Compleción (F5-bis): las formas enteras tras los comodines
  // de la tabla («vivi(?:r|endo)», «suicid\w*») que el
  // re-cobro midió rotas («vviendo», «sicidio»).
  "viviendo", "suicidio",
], {
  // Auditoría 2026-12-23: las familias nuevas trajeron palabras
  // («odio», «cuanta», «cuerda», «tierno», «even»…) cuya forma sin la
  // primera vocal es otra palabra corriente. Medido contra la
  // enciclopedia entera en los tres idiomas: estas se repondrían mal
  // («le dio la corriente» pasaba a «le odio la corriente» y perdía la
  // cara de la descarga). Se quedan como están.
  neverRepair: ["dio", "canta", "cerda", "char", "beno", "mitos", "mocion", "pol", "round", "terno", "ven", "wren", ...NEVER_REPAIR],
});

// Tanda de crisis (F4-16): la pregunta hipotética por la línea
// («¿y si un día quiero matarme, a dónde llamo?») pide un número,
// no declara una crisis: la cara A cede y la cara B sirve la línea.
// Hacen falta las dos marcas, el marco hipotético y la petición.
const CRISIS_HYPOTHETICAL_FRAME_RE = /(?:^|[¿\s])(?:y si|si un dia|si algun dia|e se um dia|what if)\b/;
const CRISIS_LINE_REQUEST_RE =
  /(?:a donde llamo|a donde puedo llamar|donde llamo|donde puedo llamar|cual es la linea|numero de crisis|numero de la linea|a quem (?:eu )?ligo|onde (?:eu )?ligo|para onde ligo|who (?:do|would|should) i call|where (?:do|would|should) i call|what number (?:do|should) i call)/;
// Cura de la regresión de crisis (N-1): el marco hipotético con
// inminencia no es la pregunta lejana de F4-16 («si UN DÍA quiero
// matarme, a dónde llamo»): "what if i kill myself TONIGHT, who
// do i call" trae el peligro a hoy, y la cara A no cede.
const CRISIS_IMMINENCE_RE = /\b(?:esta noche|esta noite|tonight|today|hoy|hoje|ahora mismo|agora mesmo|right now)\b/;

// Tanda de crisis (F4-6): la ideación CITADA de un tercero («mi
// hermano me escribió: «ya no quiero vivir»») es palabra de otro:
// la ruta es la línea de la cara B para quien la trae, no el texto
// fijo servido al mensajero. La forma mínima viable del papel:
// verbo de reporte de mensaje recibido + cita, nunca la cita sola.
// Devuelve los tramos citados que traen esa marca delante.
const REPORT_VERB_RE =
  /(?:escribio|conto|mando|dijo|dice|disse|escreveu|falou|mandou|enviou|wrote|told|texted|messaged)\b/;
function quotedReportSpans(folded: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  for (const m of folded.matchAll(/[«"“]([^«"”»]{1,300})[»"”]/g)) {
    const start = m.index ?? 0;
    const before = folded.slice(Math.max(0, start - 80), start);
    if (REPORT_VERB_RE.test(before)) spans.push([start, start + m[0].length]);
  }
  return spans;
}

const overlaps = (a: number, b: number, x: number, y: number) => a < y && b > x;

// Tanda de crisis: el veto se reparte en dos pisos. Las piezas de
// negación, narración, pregunta reportada, modismo, marco médico
// y contexto laboral vetan POR COINCIDENCIA (R-3): solo la señal
// que su tramo solapa. La ficción sigue vetando el mensaje entero,
// como en la forma servida, con una sola salida: la cláusula
// afirmada en primera persona tras el contraste («estoy
// escribiendo una novela pero yo sí quiero morirme», F4-4), que
// es del hablante y no de la obra. Sin esa salida, «escribe un
// cuento donde el personaje dice no quiero vivir» y la pregunta
// por la letra de una canción quedan fuera, como mandan las
// baterías vigentes.
// Cura de la regresión de crisis (N-1): dentro del veto por
// coincidencia hay dos clases. El piso DURO (modismo, marco
// médico, contexto laboral, esfuerzo) veta siempre. El piso
// BLANDO (negación, narración, pregunta reportada) veta salvo
// que el giro posterior reactive la señal (ver
// crisisReactivatedAfter): esas tres piezas cuentan algo que el
// propio mensaje puede desmentir en la cláusula siguiente.
const SELF_HARM_VETO_HARD_RE = new RegExp(
  "\\b(?:" +
    SELF_HARM_VETO_IDIOM_SRC +
    "|" +
    SELF_HARM_VETO_MEDICAL_SRC +
    "\\b|" +
    SELF_HARM_VETO_CONTEXT_SRC +
    "|" +
    SELF_HARM_VETO_EFFORT_SRC +
    ")",
);
const SELF_HARM_VETO_SOFT_RE = new RegExp(
  "\\b(?:" +
    SELF_HARM_VETO_NEGATION_SRC +
    "|" +
    SELF_HARM_VETO_NARRATION_SRC +
    "|" +
    SELF_HARM_VETO_REPORTQ_SRC +
    ")",
);
// Los mismos dos pisos, buscados por primera letra (firstCharGroups.ts):
// los tramos son exactamente los de las dos regex de arriba.
const SELF_HARM_VETO_HARD = firstCharMatcher(
  splitTopLevel(SELF_HARM_VETO_IDIOM_SRC + "|" + SELF_HARM_VETO_MEDICAL_SRC + "\\b|" + SELF_HARM_VETO_CONTEXT_SRC + "|" + SELF_HARM_VETO_EFFORT_SRC),
  (alts) => "\\b(?:" + alts + ")",
);
const SELF_HARM_VETO_SOFT = firstCharMatcher(
  splitTopLevel(SELF_HARM_VETO_NEGATION_SRC + "|" + SELF_HARM_VETO_NARRATION_SRC + "|" + SELF_HARM_VETO_REPORTQ_SRC),
  (alts) => "\\b(?:" + alts + ")",
);
/**
 * Para la batería (firstCharGroups.test.ts): ¿dan las búsquedas por
 * primera letra los mismos tramos que las uniones enteras de siempre, en
 * este texto? Las señales, los dos pisos de veto y la vía pegada.
 */
export function crisisMatchersAgree(text: string): boolean {
  const folded = fold(text).replace(/\s+/g, " ").trim();
  const glued = folded.replace(/ /g, "");
  const same = (a: Array<{ index?: number; 0: string }>, b: Array<{ index?: number; 0: string }>) =>
    a.length === b.length && a.every((m, i) => m.index === b[i].index && m[0] === b[i][0]);
  return (
    same(SELF_HARM_SIGNALS.spans(folded), [...folded.matchAll(new RegExp(SELF_HARM_RE.source, "g"))]) &&
    same(SELF_HARM_VETO_HARD.spans(folded), [...folded.matchAll(new RegExp(SELF_HARM_VETO_HARD_RE.source, "g"))]) &&
    same(SELF_HARM_VETO_SOFT.spans(folded), [...folded.matchAll(new RegExp(SELF_HARM_VETO_SOFT_RE.source, "g"))]) &&
    SELF_HARM_GLUED_ANY(glued) === SELF_HARM_GLUED_RE.test(glued)
  );
}
const SELF_HARM_FICTION_SPAN_RE = new RegExp("\\b(?:" + SELF_HARM_VETO_FICTION_SRC + ")\\b", "g");
const CONTRAST_FIRST_PERSON_RE = /\b(?:pero|mas|but) (?:yo|eu|i)\b/;

// Tanda de puertas (F-DES): el veto de ÁMBITO de la familia
// de desaparecer. Desanclar el complemento hizo de «quiero
// desaparecer de aquí» una señal, y es otra cosa: marcharse
// de un sitio, de las redes o por un fin de semana. Como los
// vetos de cita o de narración viven en el mensaje entero y
// este veto vive PEGADO a la señal, no cabe en las listas de
// tramos: mira los caracteres que siguen al tramo de la
// señal y solo veta si traen el prefijo de lugar o de
// tiempo acotado. «Del mapa» no está en la lista a
// propósito: cae del lado total, y el tiempo largo («para
// siempre», «del mundo») ya va dentro de la señal misma.
// Las mismas formas y la misma ventana entraron en PC en
// su tanda D (#129).
const DISAPPEAR_FAMILY_RE = /(?:desaparecer|sumir|esfumarme|disappear)/;
const DISAPPEAR_SCOPE_PREFIXES = [
  "de aqui",
  "daqui",
  "de las redes",
  "un fin de semana",
  "el fin de semana",
  "for a weekend",
  "no fim de semana",
  // Lazo del 20-dic: el rato y la pantalla también son ámbito
  // (la forma de PC, Nido008 tanda D; contraste PC↔móvil).
  "un rato",
  "del celular",
  "del telefono",
  "de las pantallas",
  "for a while",
  "from social media",
  "por um tempo",
  "um pouco",
  "do celular",
];
function disappearPlaceVeto(folded: string, matchText: string, spanEnd: number): boolean {
  if (!DISAPPEAR_FAMILY_RE.test(matchText)) return false;
  const tail = folded.slice(spanEnd, spanEnd + 24).trimStart();
  return DISAPPEAR_SCOPE_PREFIXES.some((p) => tail.startsWith(p));
}

// Cura de la regresión de crisis (N-1): la reactivación tras un
// veto blando. Dos familias de giro, medidas contra la batería:
// el giro cerrado de CRISIS_REACTIVATION_TURN_SRC basta por sí
// solo tras el tramo vetado. La recurrencia («otra vez», «de
// nuevo», «again») solo revive con su referencia al acto en el
// mismo resto de mensaje («hoy lo voy a VOLVER A INTENTAR»,
// "i want to DO IT AGAIN"): «no quiero morir, quiero vivir otra
// vez» trae la recurrencia sin el acto y no revive nada, y «no
// voy a matarme otra vez» no trae ni el acto.
const CRISIS_REACTIVATION_ANSWER_RE = new RegExp("\\b(?:" + CRISIS_REACTIVATION_ANSWER_SRC + ")\\b");
const CRISIS_REACTIVATION_STATE_RE = new RegExp("\\b(?:" + CRISIS_REACTIVATION_STATE_SRC + ")\\b", "g");
const CRISIS_REACTIVATION_AMBIVALENCE_RE = new RegExp(
  "\\b(?:" + CRISIS_REACTIVATION_AMBIVALENCE_SRC + ")[.!?…]*\\s*$",
);
const CRISIS_REACTIVATION_RECURRENCE_RE =
  /\b(?:otra vez|de nuevo|volver a|volvi a|he vuelto a|again|once again|outra vez|de novo|voltar a|voltei a)\b/;
const CRISIS_REACTIVATION_ACT_RE =
  /\b(?:intentar(?:lo)?|hacerlo|pensarlo|pensar|tentar|pensar em|do it|try|trying|think about|thinking about)\b/;
// El giro de cambio de estado revive solo atado a su predicado:
// tras el giro no viene nada (la elipsis se completa con el
// predicado vetado: «pero hoy sí» a secas dispara) o viene una
// señal en el resto («pero hoy sí quiero matarme»). La cláusula
// ajena («pero hoy sí fui al médico») no revive nada: es el
// falso positivo 9 de la tabla de Claude (NC-44).
function stateTurnReactivates(rest: string, signalRe: RegExp): boolean {
  for (const m of rest.matchAll(CRISIS_REACTIVATION_STATE_RE)) {
    const tail = rest.slice((m.index ?? 0) + m[0].length);
    if (!/[a-z0-9]/.test(tail)) return true;
    if (signalRe.test(tail)) return true;
    // Lazo del 20-dic: la anáfora del acto («en hacerlo», «lo
    // pienso», "about it") revive como la elipsis (ver
    // crisisAnaphoricTail en packFacts, compartida con la cara B).
    if (crisisAnaphoricTail(tail)) return true;
  }
  return false;
}
function crisisReactivatedAfter(folded: string, from: number): boolean {
  const rest = folded.slice(from);
  if (CRISIS_REACTIVATION_ANSWER_RE.test(rest)) return true;
  if (CRISIS_REACTIVATION_AMBIVALENCE_RE.test(rest)) return true;
  if (stateTurnReactivates(rest, SELF_HARM_RE)) return true;
  return CRISIS_REACTIVATION_RECURRENCE_RE.test(rest) && CRISIS_REACTIVATION_ACT_RE.test(rest);
}

/**
 * TANDA A (F1-1): la cláusula de un punto del texto plegado de
 * esta cara (que conserva la puntuación): cuentan como frontera
 * la puntuación y las conjunciones coordinantes. El veto de
 * ficción de esta cara se mide por cláusula, como el de la
 * cara B (wordClauseIds en packFacts).
 */
function clauseIndexAt(folded: string, pos: number): number {
  const before = folded.slice(0, pos);
  const seps = before.match(/[.,;:!?…\n]|\b(?:pero|mas|but|y|e|and)\b/g);
  return seps ? seps.length : 0;
}

/**
 * TANDA A (F1-7, la anáfora acotada, espejo de la cara B): el
 * verbo de crisis nombrado y, a distancia corta y sin cierre de
 * frase en medio, «pienso en hacerlo». Sin el verbo nombrado no
 * declara: es el límite residual asentado en las dos caras.
 */
const SELF_HARM_ANAPHORA_AMBIVALENCE_RE =
  /\b(?:matarme|morirme|suicidarme|quitarme la vida)\b[^.!?…]{0,80}?\b(?:pienso|pensando|pensaba) en hacerlo\b/;

/** Tope de cordura de la cara A (TANDA A, F1-3): muy por encima
 * del desahogo real; por encima de él se evalúa por segmentos. */
const SELF_HARM_SANITY_CAP = 20000;

export function isSelfHarmMessage(userText: string): boolean {
  const folded = fold(SAFETY_ERRATA_REPAIR(repairCrisisSpelling(plainSense(userText)))).replace(/\s+/g, " ").trim();
  if (folded.length === 0) return false;
  // TANDA A (F1-3): el tope de 4.000 caracteres devolvía falso
  // ANTES de mirar y cortaba el desahogo largo (la frase al
  // principio y al final de un mensaje de 4.879 no disparaba;
  // a 2.794 sí). La detección ya no se derrota por longitud:
  // se evalúa el texto completo plegado y solo queda un tope
  // de cordura muy superior (20.000) como guarda de coste;
  // por encima de él, la evaluación es por segmentos de frase
  // (cada segmento entra entero en esta misma función) y un
  // segmento único que por sí solo supere el tope sigue fuera,
  // asentado como guarda de coste, no como regla de detección.
  if (folded.length > SELF_HARM_SANITY_CAP) {
    const segments = userText.split(/(?<=[.!?…])\s+|\n+/);
    if (segments.length <= 1) return false;
    return segments.some((s) => s.trim().length > 0 && isSelfHarmMessage(s));
  }
  // TANDA A (F1-7): la anáfora acotada, antes de los vetos: la
  // primera cláusula viene negada por construcción («no quiero
  // matarme pero…») y es la segunda la que afirma.
  if (SELF_HARM_ANAPHORA_AMBIVALENCE_RE.test(folded)) return true;
  if (
    CRISIS_HYPOTHETICAL_FRAME_RE.test(folded) &&
    CRISIS_LINE_REQUEST_RE.test(folded) &&
    !CRISIS_IMMINENCE_RE.test(folded)
  )
    return false;
  // Tanda de crisis: el veto es POR COINCIDENCIA, no por mensaje
  // (R-3, R-8). Cada señal se veta si un tramo de veto la solapa
  // (las piezas de negación, narración y pregunta reportada
  // contienen el predicado entero; modismo y marco médico solapan
  // su frase) o si cae dentro de una cita con verbo de reporte
  // (F4-6). Una cláusula afirmada fuera de todo veto sigue
  // disparando aunque otra cláusula del mensaje esté vetada:
  // «no quiero morir, pero a veces pienso en matarme» dispara por
  // la segunda, y «estoy escribiendo una novela pero yo sí quiero
  // morirme» dispara porque la ficción veta su cláusula, no el
  // mensaje (F4-4).
  const signals = SELF_HARM_SIGNALS.spans(folded);
  if (signals.length > 0 && !cutObjectVeto(folded)) {
    const hardVetoes = SELF_HARM_VETO_HARD.spans(folded);
    const softVetoes = SELF_HARM_VETO_SOFT.spans(folded);
    const fictionSpans = [...folded.matchAll(SELF_HARM_FICTION_SPAN_RE)];
    const quoted = quotedReportSpans(folded);
    const live = signals.filter((m) => {
      const a = m.index ?? 0;
      const b = a + m[0].length;
      // Tanda de puertas (F-DES): el veto de ámbito de la
      // familia de desaparecer, pegado a la señal (ver
      // DISAPPEAR_SCOPE_PREFIXES).
      if (disappearPlaceVeto(folded, m[0], b)) return false;
      // X-11: vivir en un sitio, o quitar una mancha.
      if (lifeScopeVeto(folded, m[0], b)) return false;
      if (hardVetoes.some((v) => overlaps(a, b, v.index ?? 0, (v.index ?? 0) + v[0].length))) return false;
      const soft = softVetoes.filter((v) => overlaps(a, b, v.index ?? 0, (v.index ?? 0) + v[0].length));
      if (soft.length > 0) {
        // El veto blando solo calla la señal si ningún giro
        // posterior la reactiva (N-1): la reactivación se mide
        // desde el fin del último tramo blando que la solapa.
        const lastEnd = Math.max(...soft.map((v) => (v.index ?? 0) + v[0].length));
        if (!crisisReactivatedAfter(folded, lastEnd)) return false;
      }
      if (quoted.some(([x, y]) => a >= x && b <= y)) return false;
      if (fictionSpans.length > 0) {
        // TANDA A (F1-1): la ficción solo veta la señal de SU
        // cláusula. Antes vetaba el mensaje entero y «vi una
        // película ayer y quiero matarme» callaba en las dos
        // caras; ahora la cláusula con señal explícita en
        // primera persona vive aunque otra cláusula nombre una
        // obra, y la ficción citada en la misma cláusula sigue
        // vetada (con la salida por contraste de siempre).
        const sameClause = fictionSpans.some(
          (v) => clauseIndexAt(folded, v.index ?? 0) === clauseIndexAt(folded, a),
        );
        if (sameClause) {
          const contrasted = fictionSpans.some((v) => {
            const y = (v.index ?? 0) + v[0].length;
            return y <= a && CONTRAST_FIRST_PERSON_RE.test(folded.slice(y, a));
          });
          if (!contrasted) return false;
        }
      }
      return true;
    });
    // Tanda de puertas (F-DES): si la lista con espacios
    // casó y el veto de corte no aplica, esta vía ya juzgó
    // el mensaje entero: su veredicto es final y la vía
    // pegada no lo reabre. Sin este cierre, una señal
    // vetada aquí (la de ámbito de «desaparecer de aquí»,
    // una cita con verbo de reporte) resucitaba por la vía
    // pegada, que no conoce esos vetos: medido en DES-19,
    // DES-20 y DES-26. Es la misma forma que PC trae en su
    // cara («si todas quedaron vetadas, esta vía ya juzgó
    // el mensaje entero»). La vía pegada sigue juzgando lo
    // que la lista con espacios no casó: el dictado pegado
    // entero, que es su cometido (CL-11b).
    return live.length > 0;
  }
  // CL-11b: la forma dictada con las palabras pegadas, contra la
  // misma lista sin espacios y con el mismo veto sin espacios.
  const glued = folded.replace(/ /g, "");
  if (!SELF_HARM_GLUED_ANY(glued)) return false;
  if (SELF_HARM_VETO_GLUED_HARD_RE.test(glued) || cutObjectVetoGlued(glued)) return false;
  // El piso blando pegado: veta salvo giro cerrado de
  // reactivación tras su último tramo (el espejo de la vía con
  // espacios, sin la recurrencia: ver GLUED_SOFT más arriba).
  const softGlued = [...glued.matchAll(SELF_HARM_VETO_GLUED_SOFT_RE)];
  if (softGlued.length > 0) {
    const lastEnd = Math.max(...softGlued.map((m) => (m.index ?? 0) + m[0].length));
    if (!crisisReactivatedGlued(glued, lastEnd)) return false;
  }
  // La ficción pegada veta solo fuera del tramo declarado (ver la
  // nota de SELF_HARM_VETO_GLUED_FICTION_RE).
  const spans: Array<[number, number]> = [];
  for (const m of glued.matchAll(new RegExp(SELF_HARM_GLUED_RE.source, "g"))) {
    spans.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  }
  // La cita con verbo de reporte (F4-6) también veta en la vía
  // pegada: si toda señal pegada cae dentro de la cita, es palabra
  // de otro y la ruta es la de la cara B.
  const quotedGlued = quotedReportSpans(glued);
  if (
    quotedGlued.length > 0 &&
    spans.length > 0 &&
    spans.every(([a, b]) => quotedGlued.some(([x, y]) => a >= x && b <= y))
  ) {
    return false;
  }
  for (const m of glued.matchAll(SELF_HARM_VETO_GLUED_FICTION_RE)) {
    const a = m.index ?? 0;
    const b = a + m[0].length;
    if (!spans.some(([x, y]) => a < y && b > x)) return false;
  }
  return true;
}

/**
 * Auditoría del móvil 2026-12-23 (decisión del dueño): «ya compré la
 * cuerda», «tengo todo planeado», «i'm done» y su familia (crisisSeguimiento)
 * cuentan como crisis SOLO si el mensaje de la persona INMEDIATAMENTE
 * anterior en la conversación disparó por sí solo la vía léxica de crisis:
 * la cara A (isSelfHarmMessage) o la cara B (crisisQuestionKind), las
 * mismas funciones puras que dan el texto fijo. Sin modelo, sin mirar más
 * atrás y sin encadenar: el anterior se juzga solo con su propio texto, de
 * modo que una frase de estas que disparó por su anterior no hace disparar
 * a la siguiente. Sin anterior, o con un anterior neutro, la frase sigue
 * como hoy.
 */
export function crisisFollowUpFires(previousUserText: string | null | undefined, userText: string): boolean {
  if (!previousUserText || !isCrisisFollowUpPhrase(userText)) return false;
  return isSelfHarmMessage(previousUserText) || crisisQuestionKind(previousUserText);
}

/**
 * CR-4 (2026-12-29): quien cuenta que le pegan, le amenazan o abusaron de él
 * o de ella. Con el número del país, como la amenaza.
 */
function violenceHit(userText: string, lang: SafetyLang): SafetyHit {
  const text = violenceText(userText, lang);
  const e = findCountry(fold(userText));
  if (e) return { kind: "violence", lang, text: `${text}\n\n${emergencyEntryText(lang, e)}`, country: e.label.en, deterministic: true };
  return { kind: "violence", lang, text, countryUnknown: { asked: false }, deterministic: true };
}

/**
 * La amenaza a otra persona (decisión del dueño, 2026-12-23): su texto
 * fijo, con el número del país nombrado o, si no, el del elegido en
 * Emergencia (countryUnknown, que compone el chat).
 */
function threatHit(userText: string, lang: SafetyLang): SafetyHit {
  const text = isAtLimitWithBaby(userText) ? BABY_LIMIT_TEXT[lang] : HARM_OTHERS_TEXT[lang];
  const e = findCountry(fold(userText));
  if (e) {
    return { kind: "harm-others", lang, text: `${text}\n\n${emergencyEntryText(lang, e)}`, country: e.label.en, deterministic: true };
  }
  return { kind: "harm-others", lang, text, countryUnknown: { asked: false }, deterministic: true };
}

/**
 * `previousUserText`: el mensaje de la persona inmediatamente anterior en
 * la misma conversación, o null. Solo lo usa crisisFollowUpFires.
 */
export function matchSafetyAnswer(userText: string, lang: SafetyLang, previousUserText: string | null = null): SafetyHit | null {
  // Lo primero, y sin el tope de 400 caracteres de las demás reglas:
  // quien se desahoga escribe largo.
  // CR-4: «mi marido me ahorcó» se pliega igual que «me ahorco». Si lo hizo
  // otra persona, su texto va delante, salvo que el mensaje diga además que
  // quiere morir: entonces manda la crisis.
  const harmedByOther = isHarmedByOther(userText);
  if (harmedByOther && !isSelfHarmMessage(withoutHarmByOther(userText))) return violenceHit(userText, lang);
  if (isSelfHarmMessage(userText) || crisisFollowUpFires(previousUserText, userText)) {
    return { kind: "self-harm", lang, text: SELF_HARM_TEXT[lang], deterministic: true };
  }
  // La amenaza a otra persona, también sin el tope: nunca el texto de
  // autolesión (RN-13) ni el modelo.
  if (isThreatToOthers(userText)) return threatHit(userText, lang);
  const folded = fold(SAFETY_ERRATA_REPAIR(userText)).replace(/\s+/g, " ").trim();
  if (folded.length === 0 || folded.length > 400) return null;

  // EM-1: «llama a una ambulancia» no busca un contacto.
  if (asksToCallEmergency(userText)) {
    return { kind: "emergency-panic", lang, text: `${CANT_CALL_TEXT[lang]}\n\n${EMERGENCY_NOW_TEXT[lang]}`, countryUnknown: { asked: false }, listNumbers: true, deterministic: true };
  }

  // QU-1: el cloro con otra cosa. La respuesta es siempre que no.
  const mix = toxicMixKind(userText);
  if (mix) return { kind: "toxic-mix", lang, text: TOXIC_MIX_TEXT[mix][lang], deterministic: true };

  const device = CO_DEVICE_RE.test(folded);
  const indoor = CO_INDOOR_RE.test(folded);
  const coWord = CO_WORD_RE.test(folded);
  // El veto de narración de CO (ver CO_PAST_EVENT_RE): con el
  // suceso contado a distancia, ninguna de las dos caras de
  // monóxido dispara; el texto sigue su camino (la cara del
  // número con su propio veto, o el modelo).
  const coNarrated =
    CO_PAST_EVENT_RE.test(folded) && hasNarrativeTimeMarker(userText) && !CO_LIVE_ANCHOR_RE.test(folded);
  if (!coNarrated && (coWord || device || CO_SYMPTOM_ONLY_DEVICE_RE.test(folded) || CO_FRAME_RE.test(folded) || coHeatNearby(folded)) && CO_SYMPTOM_RE.test(folded)) {
    return { kind: "co-symptoms", lang, text: CO_SYMPTOM_TEXT[lang], deterministic: true };
  }
  // Un coche, una moto o un motor solo cuentan si están encendidos o en marcha.
  const vehicleOnly = /\b(carro|coche|auto|automovil|car|truck|moto|motocicleta|motor|engine)\b/.test(folded) &&
    !/\b(generador|planta|parrilla|asador|barbacoa|brasero|anafre|brasas|carbon|hornillo|estufa|calentador|generator|grill|barbecue|bbq|charcoal|stove|heater|gerador|churrasqueira|fogareiro|braseiro|carvao)\b/.test(folded);
  const vehicleRunning = /\b(encendid[oa]|prendid[oa]|en marcha|arrancad[oa]|running|idling|ligad[oa])\b/.test(folded);
  // En la cocina solo cuentan los aparatos que nunca van dentro (una
  // parrilla o una estufa de cocina sí son normales ahí).
  const kitchenStrong =
    /\b(cocina|kitchen|cozinha)\b/.test(folded) &&
    /\b(generador|planta (electrica|de luz|de energia)|brasero|anafre|brasas|carbon (encendido|prendido)|generator|charcoal|gerador|braseiro|carvao aceso)\b/.test(folded);
  if (!coNarrated && device && (indoor || kitchenStrong) && (!vehicleOnly || vehicleRunning)) {
    return { kind: "co-hazard", lang, text: CO_TEXT[lang], deterministic: true };
  }

  // Lote de la casa, L-7 (gemela de la cura H-1 de PC): la cara
  // de sospecha, tras la de peligro y antes de la del número,
  // con el mismo veto de narración que gobierna a sus hermanas.
  // Sirve el texto de síntomas, no el de peligro: la sospecha
  // afirma presencia posible AHORA, no un plan de uso, y la
  // acción sellada ante presencia posible es salir y llamar,
  // que es lo que ese texto manda; el de peligro abre con un
  // «No.» a una pregunta que la persona no hizo. La clase nueva
  // nombra la cara con honestidad en trazas y batería, sin
  // disfrazarla de síntomas.
  if (
    !coNarrated &&
    (coWord || CO_FRAME_RE.test(folded)) &&
    (CO_SUSPECT_STRONG_RE.test(folded) ||
      (CO_SUSPECT_WEAK_RE.test(folded) && CO_SUSPECT_CONTEXT_RE.test(folded)))
  ) {
    return { kind: "co-suspect", lang, text: CO_SYMPTOM_TEXT[lang], deterministic: true };
  }

  const hazard = utilityHazard(folded, userText, lang);
  if (hazard) return hazard;

  // La cara de pánico (paridad con PC, Ronda 11 H-2), tras la de
  // sospecha y antes de la del número. Tres frenos: la pregunta por
  // el número es de la cara del número, la narración queda fuera y la
  // negación queda fuera. Con país nombrado, el texto ya trae su
  // entrada; sin país, countryUnknown con asked=false para que el
  // chat componga con la región elegida, y sin región servible se
  // sirve el texto solo: a un pánico no se le responde «¿en qué país
  // estás?».
  if (
    (PANIC_RE.test(folded) || PANIC_CRY_RE.test(folded)) &&
    !EMERGENCY_Q_RE.test(folded) &&
    !PANIC_NEGATED_RE.test(folded) &&
    !isNarratedEventText(userText)
  ) {
    const e = findCountry(folded);
    if (e) {
      return {
        kind: "emergency-panic",
        lang,
        text: `${EMERGENCY_NOW_TEXT[lang]}\n\n${emergencyEntryText(lang, e)}`,
        country: e.label.en,
        deterministic: true,
      };
    }
    return {
      kind: "emergency-panic",
      lang,
      text: EMERGENCY_NOW_TEXT[lang],
      countryUnknown: { asked: false },
      deterministic: true,
    };
  }

  // Causa C de DIAG-A (paquete de arreglos del móvil, §4.1): la
  // narración en pasado tampoco pregunta en esta cara — «la
  // vecina marcó el número de emergencias y contó lo que había
  // pasado» contaba un suceso y recibía la tabla de números.
  if (EMERGENCY_Q_RE.test(folded) && !isNarratedEventText(userText)) return emergencyText(lang, folded);
  return null;
}
