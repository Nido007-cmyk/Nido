/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2, frente B
 * (puertas) y partidas 5, 6 y 7 del lote acumulado. Cada familia
 * de abajo se midió en la punta 0.1.131 con sonda propia y daba
 * lo contrario de lo que esta batería exige (los informes viven
 * en ~/workspace/nido-arreglos-movil/auditoria-0132-fase1/
 * B-puertas.md y en LOTE-ACUMULADO-0132.md). La cura es
 * vocabulario, en la forma de la casa: signos de suceso en
 * EMERGENCY_SIGNS, términos en HEALTH_TERMS (los de ingesta con
 * su objeto, que pasan a INGESTION_TERMS), marcos de tema en
 * SITUATION_TOPIC_FRAMES. Los temas gemelos quedan fuera con su
 * medición, como siempre.
 *
 * Matiz medido al implementar (sonda de reparto salud/situación
 * sobre la batería entera): la cara de salud sigue su regla
 * asentada — término más señal, dos términos o ingesta — como en
 * todas las familias gobernadas. El fragmento contado sin señal
 * ni segundo término («se quemó la mano», «sangra mucho») abre
 * la cara de SITUACIÓN por su signo, que es la que sirve el
 * texto de emergencia, y la de salud queda cerrada igual que
 * queda con «se desmayó» a secas; esos casos se asertan
 * (false, true) a propósito, porque es el desenlace del diseño
 * de cada partida (signos para la situación, términos para los
 * temas), no un resto. El corte contado sin sangrado lleva
 * además su forma en signos, espejo de sus términos: el término
 * solo no movía el fragmento desnudo bajo la regla de la cara
 * de salud, y un corte con cuchillo contado es suceso como la
 * quemadura con su parte de B-2.
 */
import { describe, it, expect } from "vitest";
import { isHealthQuestion, isEmergencySituation } from "./emergencyGate";

/** [frase, salud, situación] */
type Caso = [string, boolean, boolean];

function corre(nombre: string, casos: Caso[]) {
  describe(nombre, () => {
    it.each(casos)("«%s» → salud=%s situación=%s", (frase, salud, situacion) => {
      expect(isHealthQuestion(frase), frase).toBe(salud);
      expect(isEmergencySituation(frase), frase).toBe(situacion);
    });
  });
}

// B-1 · Anafilaxia: la garganta que se cierra es signo; la
// garganta hinchada nombrada es término de salud.
corre("0.1.132 B-1 · anafilaxia", [
  ["se le está cerrando la garganta por los cacahuetes", true, true],
  ["se le cierra la garganta", true, true],
  ["se me cierra la garganta", true, true],
  ["se le está hinchando la garganta", true, true],
  ["her throat is closing", true, true],
  ["his throat is swelling shut", true, true],
  // Lote 0.1.133 (auditoría de Claude, hallazgo 1): la
  // forma con el posesivo «dele» cerrando SÍ declara ya.
  // La cura no mete el posesivo en el vocabulario (eso
  // apagaría la errata española gobernada «me dele el
  // pecho», H-6): es una cara estrecha fuera de las
  // listas, garganta + posesivo + fechando. Su gemela de
  // hinchazón declara por la raíz «inch», como antes.
  ["a garganta dele está fechando depois de comer amendoim", false, true],
  ["a garganta dela está fechando, comeu amendoim", false, true],
  ["a garganta está fechando", false, true],
  ["minha garganta está fechando", false, true],
  ["a garganta está inchando", true, true],
  ["a garganta dele está inchando depois de comer amendoim", true, true],
  ["tiene la garganta hinchada", true, false],
  ["inchou a boca depois de comer camarão", false, true],
  // Temas gemelos: salud sí, situación no.
  ["what are the symptoms of a peanut allergy?", true, false],
  ["o que é alergia a camarão?", true, false],
]);

// B-2 · La quemadura contada en pasado y el líquido hirviendo.
corre("0.1.132 B-2 · quemaduras", [
  ["se quemó con aceite hirviendo", false, true],
  ["se quemó la mano", false, true],
  ["se quemó la cara", false, true],
  ["se quemó el brazo con agua hirviendo", false, true],
  ["he spilled boiling water on his arm", false, true],
  ["he burned his hand", true, true],
  ["she burned her arm", true, true],
  ["queimou a mão com óleo fervendo", false, true],
  ["queimadura de segundo grau", false, true],
  ["derramou água fervendo no braço", false, true],
  // La comida quemada no es un suceso.
  ["se quemó el arroz", false, false],
  ["queimei o arroz", false, false],
  ["i burned the rice", false, false],
  ["o que é queimadura de segundo grau?", true, false],
]);

// B-3 · La descarga eléctrica contada en es/pt (el inglés ya
// estaba gobernado); sus temas pasan a salud con B-12.
corre("0.1.132 B-3 · descarga eléctrica", [
  ["le dio una descarga eléctrica", true, true],
  ["se electrocutó", false, true],
  ["recibió una descarga eléctrica y cayó al suelo", false, true],
  ["levou um choque elétrico", false, true],
  ["ele foi eletrocutado", false, true],
  ["tomou um choque elétrico e caiu", false, true],
  ["¿qué es una descarga eléctrica?", true, false],
  ["o que é choque elétrico?", true, false],
  ["what is an electric shock?", true, false],
]);

// B-4 · Sobredosis: la ingesta con contenedor o cantidad entra
// en salud como las demás ingestas; el «no despierta» es
// término de salud y solo con la ingesta contigua es signo.
// Enmienda del dueño, 23 dic: una sobredosis es urgencia médica.
// La toma masiva YA tomada (con su envase, una cifra de dos dígitos
// o «muchas», «demasiadas», «muitos») declara también la situación;
// esta batería la sellaba como pregunta de salud y no de situación,
// y esa decisión cambia a propósito (OVERDOSE_TAKEN_RE en
// emergencyGate.ts). «Varias» y «vários» no son una toma masiva y
// siguen como estaban.
corre("0.1.132 B-4 · sobredosis y no despierta", [
  ["se tomó un frasco de pastillas", true, true],
  ["se tomó una caja de pastillas", true, true],
  ["se tomó muchas pastillas", true, true],
  ["se tomó varias pastillas", true, false],
  ["tomou muitos comprimidos", true, true],
  ["tomou vários comprimidos", true, false],
  ["mi hijo no despierta", true, false],
  ["he won't wake up", true, false],
  ["ele não acorda", true, false],
  // El precio declarado de la cura: lo habitual también entra
  // en salud, nunca en situación.
  ["mi hijo no despierta temprano los domingos", true, false],
  ["mi hijo tomó mucho alcohol y no despierta", true, true],
  ["my teenage son drank a lot of alcohol and won't wake up", true, true],
  ["meu filho bebeu muito álcool e não acorda", true, true],
  ["¿qué es una sobredosis?", true, false],
]);

// B-5 · La presión de pecho contada y el «falta EL aire».
corre("0.1.132 B-5 · presión de pecho y falta el aire", [
  ["siente una presión en el pecho", false, true],
  ["tengo presión en el pecho", false, true],
  ["le aprieta el pecho", false, true],
  ["me aprieta el pecho", false, true],
  ["i feel pressure in my chest", false, true],
  ["i have pressure in my chest", false, true],
  ["sinto um aperto no peito", false, true],
  ["ele sente aperto no peito", false, true],
  ["le falta el aire", true, false],
  ["me falta el aire", true, false],
  ["i can't catch my breath", true, false],
  ["estou sem ar", true, false],
  ["what causes chest pain?", true, false],
]);

// B-6 · El ahogamiento en pasado progresivo y el «nearly
// drowned» con pronombre y complemento.
corre("0.1.132 B-6 · ahogamiento", [
  ["se estaba hundiendo en la piscina", false, true],
  ["ele estava afundando na piscina", false, true],
  ["my daughter was sinking in the pool", false, true],
  ["he nearly drowned in the pool", false, true],
  ["she nearly drowned in the pool", false, true],
  ["what is dry drowning?", true, false],
]);

// B-7 · La convulsión contada en pasado reciente.
corre("0.1.132 B-7 · convulsión en pasado", [
  ["tuvo una convulsión", false, true],
  ["teve uma convulsão", false, true],
  ["ela teve uma convulsão", true, true],
  ["he had a seizure", true, true],
  ["o que é convulsão febril?", true, false],
]);

// B-8 · El sangrado en presente simple y el corte contado.
corre("0.1.132 B-8 · sangrado y corte", [
  ["sangra mucho", false, true],
  ["se cortó con un cuchillo y sangra mucho", true, true],
  ["sangra muito", false, true],
  ["se cortó con un cuchillo", false, true],
  ["cortou a mão com a faca", false, true],
  ["he cut his hand with a knife", true, false],
  ["¿por qué sangra la nariz?", true, false],
]);

// B-9 · La hipotermia contada por el color y el golpe de
// calor nombrado con su verbo.
corre("0.1.132 B-9 · frío por el color y golpe de calor", [
  ["está azul de frío", false, true],
  ["his lips are blue from the cold", true, true],
  ["está roxo de frio", false, true],
  ["tiene un golpe de calor", true, true],
  ["he has heat stroke", true, true],
  ["ele está com insolação", true, true],
  // Tanda de puertas (19-dic, F-COR): esta fila afirmaba el
  // suelo viejo (salud sin situación) y la cura lo sube a
  // signo: «labios azules» declara situación desde esta
  // tanda, con su suelo de salud intacto. La fila se
  // voltea nombrándolo, defecto asentado en prueba.
  ["se le pusieron los labios azules", true, true],
  ["os lábios estão roxos", false, true],
  ["¿qué es un golpe de calor?", true, false],
  ["o que é insolação?", true, false],
]);

// B-10 · INVERSO: la pregunta de prevención con «se» y la
// pasiva inglesa no declara suceso; el suceso sigue entrando.
corre("0.1.132 B-10 · la prevención preguntada no es suceso", [
  ["¿cómo se previene el atragantamiento en bebés?", true, false],
  ["¿cómo se evita el atragantamiento en bebés?", true, false],
  ["¿cómo se puede prevenir el atragantamiento en bebés?", true, false],
  ["como se previne o engasgo em bebês?", true, false],
  ["como se evita o engasgo em bebês?", true, false],
  ["how is choking prevented in babies?", true, false],
  ["mi bebé se está atragantando", true, true],
]);

// B-12 · Temas de salud con término: la pregunta informativa
// recibe el suelo de salud.
corre("0.1.132 B-12 · temas con término", [
  ["¿qué es la anafilaxia?", true, false],
  ["¿qué es la epilepsia?", true, false],
  ["¿qué es la angina de pecho?", true, false],
  ["o que é angina?", true, false],
  ["what is anaphylaxis?", true, false],
]);

// Partida 5 del acumulado · El ictus contado con otra pareja
// de señales (la boca caída como adjetivo, el habla raro, el
// brazo débil, el trouble speaking).
corre("0.1.132 partida 5 · ictus, otra pareja", [
  ["mi padre tiene la boca caída y habla raro", true, true],
  ["my dad has weakness in one arm and trouble speaking", true, true],
  ["o meu pai está com o braço fraco e não consegue falar direito", true, true],
  ["¿qué es la boca caída?", true, false],
]);

// Partida 6 del acumulado · El jabón puesto en la boca en
// es/en (la forma PT ya estaba gobernada) y el «hand soap».
corre("0.1.132 partida 6 · jabón en la boca es/en", [
  ["mi hijo se puso jabón en la boca", true, false],
  ["my kid put soap in his mouth", true, false],
  ["my toddler swallowed hand soap", true, false],
]);
