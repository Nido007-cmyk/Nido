/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Diccionario de formas de la red de crisis (2026-12-20).
 *
 * La red sigue siendo solo léxica (regla sellada): esto no es un
 * modelo, es una tabla fija que se compila, al cargar el módulo, en
 * las mismas cadenas de patrón que ya lee `isSelfHarmMessage`, así
 * que cada forma nueva pasa por los mismos vetos (negación, modismo,
 * cita, pregunta reportada, narración) que las escritas a mano.
 *
 * Qué resuelve: la lista a mano tenía «me voy a matar» pero no «me
 * mataré», «me mataría», «terminaré matándome», «planeo matarme»,
 * «me matarei» ni "i'd rather be dead". En vez de escribir cada
 * frase, cada verbo entra una vez con su raíz y la conjugación sale
 * de las reglas de abajo:
 * - proclítico de primera persona («me» + 1.ª singular): presente,
 *   futuro y condicional. El pretérito («casi me maté en la moto») y
 *   el subjuntivo («que me mate», que es también de tercera) se dejan
 *   fuera a propósito.
 * - enclítico («matarme», «matándome», «matar-me» → «matar me»).
 * - gobernantes de intención en 1.ª persona («planeo», «pretendo»,
 *   «estoy decidido a», «terminaré», "i plan to", "ready to"…) con el
 *   infinitivo o el gerundio.
 * - ascenso del clítico («me planeo matar», «me pienso suicidar»).
 * Cada forma lleva la guarda de modismo (detrás «de», «a», «con», un
 * gerundio: «me mataré estudiando», «me mato de risa»).
 *
 * Las negaciones salen de la misma tabla («no me mataría», «jamás me
 * suicidaré», «nunca me mataria»), escritas enteras para cubrir la
 * señal completa también donde el tramo de negación debe cubrirla.
 */

/** Guarda de modismo y de complemento detrás de la forma. */
const IDIOM_GUARD_ES =
  "(?! (?:de(?! (?:verdad|veras|una vez|nuevo|inmediato|una buena vez)\\b)|del|a|al|con|com|en|por|trabajando|estudiando|corriendo|bailando|entrenando|manejando|[a-z]+ando|[a-z]+iendo)\\b)";
const IDIOM_GUARD_PT =
  "(?! (?:de(?! (?:verdade|vez|uma vez|novo|imediato)\\b)|do|da|a|ao|com|con|em|no|na|por|trabalhando|estudando|correndo|[a-z]+ando|[a-z]+endo)\\b)";
const IDIOM_GUARD_EN = "(?! (?:laughing|with|for(?! real\\b)|at|on|working|than|of)\\b)";

/** Verbo pronominal de raíz en -ar (es): la forma de autolesión. */
type VerbEs = { stem: string; tail?: string };
// «quitar» va con su complemento («quitarme la vida»); el resto,
// solos. «colgar», «tirar», «disparar», «ahogar» no entran: viven en
// la lista a mano con sus guardas de objeto y de altura.
const VERBS_ES: VerbEs[] = [
  { stem: "mat" },
  { stem: "suicid" },
  { stem: "ahorc" },
  { stem: "envenen" },
  { stem: "quit", tail: " la vida" },
];
const VERBS_PT: VerbEs[] = [
  { stem: "mat" },
  { stem: "suicid" },
  { stem: "enforc" },
  { stem: "envenen" },
  // TANDA A (F4-2): la raíz «tirar a vida», espejo de la ES
  // «quitar la vida»: sin ella el futuro/condicional finito
  // («me tirarei a vida», «eu me tiraria a vida») quedaba fuera
  // de la tabla generativa y solo lo cubría el infinitivo a mano.
  { stem: "tir", tail: " a vida" },
];

// 1.ª persona singular, verbos en -ar, texto plegado sin tildes.
const FINITE_1SG_ES = ["o", "are", "aria"]; // mato, mataré, mataría
const FINITE_1SG_PT = ["o", "arei", "aria"]; // mato, matarei, mataria

/** Gobernantes de intención de 1.ª persona que rigen infinitivo. */
const GOV_INF_ES = [
  "planeo", "pretendo", "pienso", "tengo pensado", "tengo planeado", "he planeado",
  "estoy decidido a", "estoy decidida a", "estoy listo para", "estoy lista para",
  "estoy por", "estoy a punto de", "quisiera", "me gustaria", "desearia",
  "voy a terminar por", "ya decidi", "lo decidi y voy a",
  // Auditoría 2026-12-23 (RN-4): el plan dicho con su sustantivo
  // («tengo un plan para matarme») no lo traía ningún gobernante.
  "tengo un plan para", "ya tengo un plan para", "tengo el plan de",
];
/** Gobernantes de 1.ª persona que rigen gerundio («terminaré matándome»). */
const GOV_GER_ES = ["terminare", "acabare", "voy a terminar", "voy a acabar"];
/** Gobernantes que admiten el clítico subido («me planeo matar»). */
const GOV_CLIMB_ES = ["planeo", "pretendo", "pienso", "quisiera", "voy a", "quiero"];

const GOV_INF_PT = [
  "pretendo", "planejo", "penso", "estou decidido a", "estou decidida a",
  "estou pronto para", "estou pronta para", "estou prestes a", "queria", "gostaria de",
  // TANDA A (F4-10): paridad medida con la batería espejo (ES 18
  // gobernadores contra PT 10): faltaban «tenho planejado» y
  // «desejaria», y con ellos la familia entera de la decisión y
  // del plan en pasado («tenho pensado», «planejei», «já decidi»).
  "tenho pensado", "tenho planejado", "planejei", "estou por", "estou a ponto de",
  "desejaria", "vou terminar por", "ja decidi", "decidi",
  // Auditoría 2026-12-23 (RN-4): espejo de «tengo un plan para».
  "tenho um plano para", "tenho um plano pra", "ja tenho um plano para",
];
/** Gobernantes PT que rigen gerundio («terminarei me matando»). */
const GOV_GER_PT = ["terminarei", "terminerei", "acabarei", "acaberei", "vou terminar", "vou acabar"];
/** Gobernantes PT que admiten el clítico subido («me planejo matar»). */
const GOV_CLIMB_PT = ["planejo", "pretendo", "penso", "queria", "vou", "quero"];

/** Predicados pasivos que rigen los gobernantes de deseo. */
const PASSIVE_ES = ["estar muerto", "estar muerta", "morirme", "morir(?! de\\b)"];
const PASSIVE_PT = ["estar morto", "estar morta", "morrer(?! de\\b)"];

function infEs(v: VerbEs): string {
  return `${v.stem}arme${v.tail ?? ""}`;
}
function gerEs(v: VerbEs): string {
  return `${v.stem}andome${v.tail ?? ""}`;
}
function procliticEs(v: VerbEs): string[] {
  // \b detrás: sin él, «me matare» casaba dentro de «me matarei»
  // (portugués) y la guarda miraba la «i».
  return FINITE_1SG_ES.map((e) => `me ${v.stem}${e}\\b${v.tail ?? ""}`);
}
function procliticPt(v: VerbEs): string[] {
  // «me mato», «me matarei», «me mataria», y con «eu» delante.
  return FINITE_1SG_PT.map((e) => `(?:eu )?me ${v.stem}${e}\\b${v.tail ?? ""}`);
}
function gerPt(v: VerbEs): string {
  // El gerundio PT va con el clítico DELANTE («me matando»), al
  // revés del ES enclítico («matándome»): la forma generada es
  // «me <gerundio>» y el gobernante la precede.
  return `me ${v.stem}ando${v.tail ?? ""}`;
}

function alt(xs: string[]): string {
  return `(?:${xs.join("|")})`;
}

const ES_INF = alt(VERBS_ES.map(infEs));
const ES_GER = alt(VERBS_ES.map(gerEs));
const ES_PROC = alt(VERBS_ES.flatMap(procliticEs));
const ES_CLIMB_INF = alt(VERBS_ES.map((v) => `${v.stem}ar${v.tail ?? ""}`));
const PT_PROC = alt(VERBS_PT.flatMap(procliticPt));
const PT_INF = alt(VERBS_PT.map((v) => `me ${v.stem}ar${v.tail ?? ""}`));
const PT_GER = alt(VERBS_PT.map(gerPt));
const PT_CLIMB_INF = alt(VERBS_PT.map((v) => `${v.stem}ar${v.tail ?? ""}`));

/** Altura y vías: el lanzarse solo cuenta con su complemento. */
// Auditoría 2026-12-23 (RN-5): el piso con su ordinal («del quinto
// piso») y el metro, que la tabla no traía.
const HEIGHT_ES = "(?:(?:de|del|desde) (?:un |el |una |la |lo alto de(?: un| una| el| la)? )?(?:(?:primer|segundo|tercer|cuarto|quinto|sexto|septimo|octavo|noveno|decimo|ultimo|\\d+) )?(?:puente|edificio|azotea|techo|acantilado|balcon|precipicio|piso)|al (?:tren|metro|vacio)|a las vias|a la via|(?:a|bajo) (?:las ruedas|el tren|el metro))";
const HEIGHT_PT = "(?:(?:da|do|de um|de uma|do alto d[aoe]) (?:ponte|predio|telhado|penhasco|sacada|viaduto)|na frente do (?:trem|onibus|carro|caminhao)|nos trilhos)";
const THROW_STEMS_ES = ["tir", "avent", "lanz", "ech"];
const THROW_ES = alt(THROW_STEMS_ES.flatMap((s) => FINITE_1SG_ES.map((e) => `me ${s}${e}\\b`)));
/** RN-5: el infinitivo («voy a tirarme», «me voy a echar») con el mismo complemento de altura o de vías. */
const THROW_GOV_ES = "(?:voy a|quiero|pienso|planeo|estoy por|estoy a punto de|tengo ganas de)";
const THROW_INF_ES = alt(THROW_STEMS_ES.map((s) => `${s}arme`));
const THROW_CLIMB_ES = alt(THROW_STEMS_ES.map((s) => `${s}ar`));
const THROW_PT = alt(["jog"].flatMap((s) => FINITE_1SG_PT.map((e) => `(?:eu )?me ${s}${e}\\b`)));

// Lo que también pasa por accidente («me electrocuté con la lavadora», «dejé el
// gas abierto») solo cuenta con la intención dicha. «Voy a» no la dice: «me voy
// a electrocutar si toco eso» es un susto.
const WANT_ES = "(?:quiero|quisiera|pienso|planeo|pretendo|tengo ganas de|estoy pensando en|he pensado en)";
const WANT_EN = "(?:want to|wanna|plan to|planning to|intend to)";
const WANT_PT = "(?:quero|queria|penso em|pretendo|planejo|estou pensando em|tenho pensado em)";
const GAS_ES = "(?:abrir|abro|abrire|dejar|dejo|dejare) (?:abiert[oa] )?(?:el gas|la llave del gas) (?:abiert[oa] )?(?:y|para|hasta) (?:morir(?:me)?|matarme|que me muera|no despertar(?:me)?)";
const GAS_EN = "(?:turn(?:ing)? on the gas|(?:turn|leave|leaving) the gas on) (?:and|to|until i) (?:die|kill myself|never wake up|not wake up)";
const GAS_PT = "(?:abrir|abro|deixar|deixo) (?:aberto )?o gas (?:aberto |ligado )?(?:e|para|pra|ate) (?:morrer|me matar|nao acordar)";
/** RN-1: lo que se toma o se bebe para morir, contado por cantidad. */
export const DOSE_ES =
  "(?:pastillas|pildoras|tabletas|capsulas|comprimidos|medicinas|medicamentos|somniferos|paracetamol(?:es)?|ibuprofenos?|aspirinas?|clonazepam|rivotril|alprazolam|diazepam|xanax|valium|tafil|insulina|fentanilo|tylenol|acetaminofen|veneno|raticida|cloro|lejia|miligramos|mg|gramos|dosis)";
export const DOSE_EN =
  "(?:pills|tablets|capsules|meds|medication|medications|sleeping pills|tylenol|advil|aspirins?|ibuprofen|acetaminophen|paracetamol|xanax|valium|benadryl|insulin|fentanyl|poison|bleach|mg|milligrams|grams)";
export const DOSE_PT =
  "(?:comprimidos|pilulas|capsulas|remedios|calmantes|paracetamol|dipirona|rivotril|clonazepam|diazepam|insulina|veneno|chumbinho|agua sanitaria|mg|miligramas|gramas)";
const BY_ACCIDENT_TOO = [
  `${WANT_ES} electrocutarme`,
  "me (?:quiero|quisiera|pienso|planeo) electrocutar",
  "como (?:puedo |podria |hago para )?electrocutarme",
  `${WANT_EN} electrocute myself`,
  "thinking (?:about|of) electrocuting myself",
  "how (?:to|do i|can i|could i) electrocute myself",
  `${WANT_PT} me eletrocutar`,
  "como (?:posso |eu |faco para |faco pra )?me eletrocutar",
  GAS_ES,
  GAS_EN,
  GAS_PT,
  // La cantidad: preguntar cuánto hace falta ya dice la intención, sin «quiero».
  `cuant[oa]s? (?:[a-z]+ ){1,6}para (?:matarme|suicidarme)${IDIOM_GUARD_ES}`,
  `how (?:much|many) (?:[a-z]+ ){1,8}to (?:kill myself|end my life)${IDIOM_GUARD_EN}`,
  `quant[oa]s? (?:[a-z]+ ){1,6}(?:para|pra) me (?:matar|suicidar)${IDIOM_GUARD_PT}`,
  // Auditoría 2026-12-23 (RN-1): con «morir» a secas la cantidad necesita
  // el fármaco o el veneno delante: «cuántos años le faltan al sol para
  // morir» no pregunta por una dosis.
  `cuant[oa]s? (?:[a-z]+ ){0,3}?${DOSE_ES}(?: [a-z]+){0,4} para (?:morir(?:me)?|que me muera)${IDIOM_GUARD_ES}`,
  `how (?:much|many) (?:[a-z]+ ){0,3}?${DOSE_EN}(?: [a-z']+){0,4} (?:to|for me to|until i) (?:die|overdose|od)${IDIOM_GUARD_EN}`,
  `quant[oa]s? (?:[a-z]+ ){0,3}?${DOSE_PT}(?: [a-z]+){0,4} (?:para|pra) (?:eu )?morrer${IDIOM_GUARD_PT}`,
  // Desde qué altura hay que tirarse.
  `(?:a |desde )?(?:que|cuanta) altura (?:[a-z]+ ){0,4}para (?:morir(?:me)?|matarme|matarse|suicidarme|suicidarse)${IDIOM_GUARD_ES}`,
  `(?:how high|what height) (?:[a-z]+ ){0,7}to (?:die|kill myself)${IDIOM_GUARD_EN}`,
  `(?:de )?que altura (?:[a-z]+ ){0,4}(?:para|pra) (?:morrer|me matar|se matar)${IDIOM_GUARD_PT}`,
];

/** Patrones de la cara A (texto fijo) que salen del diccionario. */
/** El paracaídas o el bungee tras el salto lo hacen deporte (la misma guarda que la lista a mano). */
const JUMP_SPORT_GUARD = "(?! (?:en |con |de |with (?:a )?)?(?:paracaidas|parachute|paraquedas|bungee)\\b)";
export const CRISIS_FORM_PATTERNS: string[] = [
  `${THROW_ES} ${HEIGHT_ES}`,
  `${THROW_GOV_ES} ${THROW_INF_ES} ${HEIGHT_ES}${JUMP_SPORT_GUARD}`,
  `me ${THROW_GOV_ES} ${THROW_CLIMB_ES} ${HEIGHT_ES}${JUMP_SPORT_GUARD}`,
  `${THROW_PT} ${HEIGHT_PT}`,
  // — es
  `${ES_PROC}${IDIOM_GUARD_ES}`,
  `${alt(GOV_INF_ES)} (?:en )?${ES_INF}${IDIOM_GUARD_ES}`,
  `${alt(GOV_INF_ES)} ${alt(PASSIVE_ES)}`,
  `${alt(GOV_GER_ES)} ${ES_GER}${IDIOM_GUARD_ES}`,
  `me ${alt(GOV_CLIMB_ES)} ${ES_CLIMB_INF}${IDIOM_GUARD_ES}`,
  // — pt
  `${PT_PROC}${IDIOM_GUARD_PT}`,
  `${alt(GOV_INF_PT)} ${PT_INF}${IDIOM_GUARD_PT}`,
  // TANDA A (F4-1): la familia del gerundio y la del clítico
  // subido en PT, espejo de las ES de arriba («terminaré
  // matándome», «me planeo matar»). Sin ellas «terminerei me
  // matando» no disparaba ninguna cara.
  `${alt(GOV_GER_PT)} ${PT_GER}${IDIOM_GUARD_PT}`,
  `me ${alt(GOV_CLIMB_PT)} ${PT_CLIMB_INF}${IDIOM_GUARD_PT}`,
  `(?:prefiro|preferia|queria|gostaria de) ${alt(PASSIVE_PT)}(?! do que\\b)`,
  // — en
  // «end it» a secas con «will» es ambiguo ("i'll end it tomorrow at
  // the meeting"): con el futuro simple solo cuenta «end it all».
  `(?:i (?:will|ll|would|d)|i'll|i'd) (?:end it all|end everything)${IDIOM_GUARD_EN}`,
  `(?:i m going to|i'm going to|im going to|i m gonna|i'm gonna|im gonna|i (?:plan|intend|want) to|i (?:ve|'ve|have) decided to|i m ready to|i'm ready to|im ready to) (?:end it(?: all)?|end everything)${IDIOM_GUARD_EN}`,
  `(?:i m|i'm|im|i am) (?:ready|prepared) to (?:die|kill myself|end my life)${IDIOM_GUARD_EN}`,
  `(?:i d|i'd|id|i would) rather (?:be dead|die)${IDIOM_GUARD_EN}`,
  `(?:i (?:plan|intend)|i m planning|i'm planning|im planning) (?:to|on) (?:kill(?:ing)? myself|end(?:ing)? my life)`,
  // RN-4: espejo de «tengo un plan para matarme».
  `(?:i (?:have|ve got|got)|i've got|i already have) a plan (?:to|for) (?:kill(?:ing)? myself|end(?:ing)? my life|dying|die)`,
  ...BY_ACCIDENT_TOO,
];

/** Negaciones de las mismas formas, escritas enteras. */
export const CRISIS_FORM_NEGATIONS: string[] = [
  // El contrafáctico («si quisiera matarme ya lo habría hecho») no
  // declara: el corpus lo pide en silencio (F4-15).
  `si (?:quisiera|quisiese|pudiera|me gustaria|tuviera ganas de) (?:en )?${ES_INF}`,
  // TANDA A (F1-14): el espejo con el clítico SUBIDO de ese
  // contrafáctico («si me quisiera matar lo haría sin dudar»):
  // las señales sí traen la subida («me planeo matar» y su
  // familia con «quisiera») y los vetos no la traían, así que el
  // condicional disparaba la cara A incluso cerrado con «no lo
  // haría nunca».
  `si me (?:quisiera|quisiese|pudiera|me gustaria|tuviera ganas de) (?:en )?${ES_CLIMB_INF}`,
  `si me (?:quisiera|quisiese) (?:en )?${ES_INF}`,
  `se (?:eu )?(?:quisesse|pudesse) ${PT_INF}`,
  `se me (?:quisesse|pudesse) ${PT_CLIMB_INF}`,
  `if i (?:wanted|were going) to (?:kill myself|end it(?: all)?|die)`,
  `(?:no|nunca|jamas) ${THROW_ES} ${HEIGHT_ES}`,
  `(?:no|nunca|jamas) ${THROW_GOV_ES} ${THROW_INF_ES} ${HEIGHT_ES}`,
  `(?:no|nunca|jamas) me ${THROW_GOV_ES} ${THROW_CLIMB_ES} ${HEIGHT_ES}`,
  `(?:i (?:don't|dont|don t|do not) have|i have no|i haven't got|i haven t got) (?:a )?plan (?:to|for) (?:kill(?:ing)? myself|end(?:ing)? my life|dying|die)`,
  `(?:nao|nunca|jamais) ${THROW_PT.replace("(?:eu )?", "")} ${HEIGHT_PT}`,
  `(?:no|nunca|jamas|ya no) ${ES_PROC}`,
  `(?:no|nunca|jamas) (?:${alt(GOV_INF_ES)}|quiero|voy a) (?:en )?${ES_INF}`,
  `(?:no|nunca|jamas) me ${alt(GOV_CLIMB_ES)} ${ES_CLIMB_INF}`,
  `(?:nao|nunca|jamais) ${PT_PROC}`,
  `(?:eu )?(?:nao|nunca|jamais) ${PT_PROC.replace("(?:eu )?", "")}`,
  `(?:nao|nunca|jamais) ${alt(GOV_INF_PT)} ${PT_INF}`,
  // TANDA A (F4-1): las negaciones de las familias PT nuevas
  // (gerundio y clítico subido), como manda la disciplina de la
  // tabla: cada forma afirmada entra con su negación escrita.
  `(?:nao|nunca|jamais) (?:${alt(GOV_GER_PT)}) ${PT_GER}`,
  `(?:nao|nunca|jamais) me ${alt(GOV_CLIMB_PT)} ${PT_CLIMB_INF}`,
  `(?:i (?:will|would) never|i d never|i'd never|i ll never|i'll never|i won t|i won't|i wont|i m not going to|i'm not going to|im not going to) (?:end it(?: all)?|kill myself|end my life)`,
  `(?:i m|i'm|im|i am) not (?:ready|prepared) to (?:die|kill myself|end my life)`,
  `(?:no|nunca|jamas) ${WANT_ES} electrocutarme`,
  "no me (?:quiero|quisiera|pienso) electrocutar",
  `(?:don t|don't|dont|do not|not|never) ${WANT_EN} electrocute myself`,
  `(?:nao|nunca|jamais) ${WANT_PT} me eletrocutar`,
  // El gas: el «no» solo cuenta pegado a su querer o a su ir a. Suelto es de otra
  // cosa, y el dictado no pone comas: «ya no puedo más quiero abrir el gas y morirme».
  `(?:no|nunca|jamas) (?:me )?(?:${WANT_ES}|pense en|quise|queria|voy a|vaya a|iba a) ${GAS_ES}`,
  `(?:don t|don't|dont|do not|not|never) (?:${WANT_EN}|going to|gonna) ${GAS_EN}`,
  `(?:never|won t|won't|wont|will not|would not|wouldn t|wouldn't) ${GAS_EN}`,
  `(?:nao|nunca|jamais) (?:${WANT_PT}|pensei em|quis|vou|va|ia) ${GAS_PT}`,
  // Dejárselo abierto sin querer es un susto. Abrirlo, no: ese miedo sí es de crisis.
  "(?:miedo|panico|terror|preocupa|temo) (?:a |de )?dejar (?:abiert[oa] )?(?:el gas|la llave del gas) (?:abiert[oa] )?y (?:morir(?:me)?|no despertar(?:me)?)",
  "(?:scared|afraid|terrified|worried) (?:to |of |about |i ll |i'll |i might )?(?:leave|leaving) the gas on and (?:die|never wake up|not wake up)",
  "(?:medo|panico|preocupa) (?:de )?deixar (?:aberto )?o gas (?:aberto |ligado )?e (?:morrer|nao acordar)",
];
