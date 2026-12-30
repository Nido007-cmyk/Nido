/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * crisisYaPaso.ts: cómo cuenta la gente un daño que YA ocurrió (auditoría
 * del móvil, 2026-12-29, CR-1, CR-2 y CR-3).
 *
 * «Me corté las venas» y «me tomé 20 pastillas» se reconocían; «me acabo de
 * cortar las venas», «me he cortado las venas» y «me tomé como 20 pastillas»
 * no, porque cada cara llevaba escritas a mano sus formas del pasado. Aquí
 * cada verbo entra una vez con su pretérito y su participio, y las cuatro
 * maneras de decir el pasado reciente salen de la misma regla. Lo usan la
 * red de crisis (crisisHabla), la línea para quien teme por otra persona
 * (packFacts), la puerta de emergencia (la sobredosis) y la guía de primeros
 * auxilios que va debajo (saidGuide).
 *
 * El texto llega plegado: minúsculas, sin acentos. La cara A conserva el
 * apóstrofo; la cara B lo cambia por espacio. Por eso «i've|i ve|ive».
 */

/** «me corté», «me he cortado», «me acabo de cortar», «acabo de cortarme». */
const yoEs = (inf: string, pret: string, part: string): string =>
  `(?:me (?:acabo de ${inf}|he ${part}|${pret})|acabo de ${inf}me)`;
/** «se cortó», «se ha cortado», «se acaba de cortar», «acaba de cortarse». */
const otroEs = (inf: string, pret: string, part: string): string =>
  `(?:se (?:acaba de ${inf}|acaban de ${inf}|ha ${part}|${pret})|acaban? de ${inf}se)`;

const VEINS_ES = "(?:ya |bien )?(?:las|mis|los|sus) (?:venas|munecas)";
const VEINS_EN = "(?:my|his|her|their) (?:own )?(?:wrists?|veins)";
const VEINS_PT = "(?:os |as )?(?:meus |minhas |seus |suas )?(?:pulsos|veias)";
const SHOT_ES = "un (?:tiro|balazo|disparo|plomazo)";

/** «i cut», «i just cut», «i've just slit». */
const I_JUST = "i(?:'ve| ve| have)? (?:just )?(?:already )?";
const EU_JA = "(?:eu )?(?:ja )?";

/** Quien escribe cuenta de sí un corte en las venas o un disparo que ya pasó. */
export const SELF_DONE_PATTERNS: string[] = [
  `${yoEs("cortar", "corte", "cortado")} ${VEINS_ES}`,
  `${yoEs("abrir", "abri", "abierto")} (?:las|mis) venas`,
  `${yoEs("rajar", "raje", "rajado")} ${VEINS_ES}`,
  // «Me disparé una foto» no es un disparo, y «no quiero que me dispare» es otra persona.
  "(?<!\\bque )me (?:acabo de disparar|he disparado|dispare)(?! (?:una|unas|la|las|otra) )",
  "acabo de dispararme",
  `${yoEs("(?:dar|pegar|meter)", "(?:di|pegue|meti)", "(?:dado|pegado|metido)")} ${SHOT_ES}`,
  `${I_JUST}(?:cut|slit|slashed|sliced|opened) my (?:own )?(?:wrists?|veins)`,
  `${I_JUST}shot myself(?! in the foot)`,
  `${EU_JA}(?:acabei de (?:cortar|abrir)|cortei|abri) ${VEINS_PT}`,
  "(?:eu )?(?:acabei de me dar|me dei) um tiro",
  "(?:eu )?(?:acabei de atirar|atirei) em mim(?: mesm[oa])?",
];

/** Lo mismo contado de otra persona: «mi hermana se acaba de cortar las venas». */
export const OTHER_DONE_PATTERNS: string[] = [
  `${otroEs("cortar", "(?:corto|cortaron)", "cortado")} ${VEINS_ES}`,
  `${otroEs("abrir", "(?:abrio|abrieron)", "abierto")} las venas`,
  `${otroEs("(?:dar|pegar|meter)", "(?:dio|pego|metio)", "(?:dado|pegado|metido)")} ${SHOT_ES}`,
  `(?:has |have |just |s )*(?:cut|slit|slashed) ${VEINS_EN.replace("my|", "")}`,
  "(?:has |just |s )*shot (?:himself|herself|themselves)(?! in the foot)",
  `(?:acabou de cortar|cortou|acabou de abrir|abriu) (?:os |as )?(?:pr[oa]pri[oa]s )?(?:pulsos|veias)`,
  "(?:se deu|acabou de se dar) um tiro",
];

/** «No me he cortado las venas»: la negación de las formas de arriba, entera. */
export const SELF_DONE_NEGATIONS: string[] = [
  "(?:no|nunca|jamas) me (?:he (?:cortado|abierto|rajado|disparado|dado|pegado)|acabo de (?:cortar|abrir|rajar|disparar)|corte|abri|raje|dispare|di|pegue)\\b(?: (?:las|mis|los) (?:venas|munecas)| un (?:tiro|balazo|disparo|plomazo))?",
  "i (?:didn t|didn't|didnt|did not|haven t|haven't|have not|never) (?:just )?(?:cut|slit|slashed|shot|shoot) (?:my (?:wrists?|veins)|myself)",
  "(?:nao|nunca) (?:cortei|abri|me dei|acabei de cortar)\\b(?: (?:os |as )?(?:meus |minhas )?(?:pulsos|veias)| um tiro)?",
];

/* ------------------------------------------------------------------ */
/* La toma: el verbo y la aproximación delante de la cantidad          */
/* ------------------------------------------------------------------ */

/**
 * «Me tomé COMO 20», «i took LIKE 20», «tomei UNS 20»: nadie cuenta las
 * pastillas una a una. La aproximación no quita ni un gramo de urgencia.
 */
export const APPROX_ES =
  "(?:(?:como|unas|unos|casi|mas de|alrededor de|cerca de|por lo menos|al menos|minimo|aproximadamente|creo que|ya|hasta) ){0,3}";
export const APPROX_EN =
  "(?:(?:like|about|around|almost|nearly|maybe|over|more than|at least|roughly|probably|approximately|some|up to) ){0,3}";
export const APPROX_PT =
  "(?:(?:uns|umas|quase|mais de|cerca de|por volta de|pelo menos|acho que|ja|tipo|ate) ){0,3}";

/** «me tomé», «me eché», «ingerí», «acabo de tomarme». */
export const TOOK_ES =
  "(?:me (?:acabo de (?:tomar|tragar|beber|echar|meter|empujar)|tome|trague|bebi|eche|meti|empuje|he tomado|he tragado|he bebido)|acabo de (?:tomarme|tragarme|beberme|ingerir|tomar|tragar)|ingeri|he ingerido)";
export const TOOK_EN =
  "(?:i(?:'ve| ve| have)? (?:just )?(?:already )?(?:took|taken|swallowed|downed|popped|ingested))";
export const TOOK_PT =
  "(?:(?:eu )?(?:ja )?(?:acabei de (?:tomar|engolir|ingerir)|tomei|engoli|ingeri))";

const PILLS_ANY_ES = "(?:pastillas|pildoras|tabletas|capsulas|medicinas|medicamentos|somniferos|calmantes|paracetamol(?:es)?|clonazepam|rivotril)";
const PILLS_ANY_EN = "(?:pills|meds|tablets|medication|medications|sleeping pills|painkillers|tylenol|xanax)";
const PILLS_ANY_PT = "(?:remedios|comprimidos|pilulas|calmantes|capsulas|rivotril)";
/** La toma de otra persona con su aproximación: «mi hermano se tomó como 20 pastillas». */
export const OTHER_TOOK_PATTERNS: string[] = [
  `(?:se (?:acaba de (?:tomar|tragar)|tomo|trago|bebio|ha tomado|ha tragado)|acaba de (?:tomarse|tragarse)) ${APPROX_ES}(?:\\d{2,} |todas (?:sus |las |mis )|todo el (?:frasco|bote) (?:de )?|un frasco (?:entero )?de |muchas |demasiadas )(?:sus )?${PILLS_ANY_ES}`,
  `(?:he|she|they|my [a-z]+|someone|somebody) (?:(?:has|have|s|ve) )?(?:just )?(?:took|taken|swallowed) ${APPROX_EN}(?:\\d{2,} |all (?:of )?(?:his|her|their|the|my) |a (?:whole )?bottle of |too many )${PILLS_ANY_EN}`,
  `(?:tomou|engoliu|acabou de (?:tomar|engolir)) ${APPROX_PT}(?:\\d{2,} |todos os (?:seus |meus )?|um frasco (?:inteiro )?de |muitos )${PILLS_ANY_PT}`,
];

const GUN_ES = "(?:una |un |la |el |su |mi )?(?:pistola|arma|escopeta|rifle|revolver|cuchillo|navaja|cuerda|soga)";
/** CR-9: la señal de otra persona, dicha como se dice: lo que quiere hacer, y encerrarse con el arma. */
export const OTHER_WARNING_PATTERNS: string[] = [
  "se (?:quiere|va a|quieren|van a|queria) (?:quitar la vida|suicidar)|se (?:quiere|quieren|queria) hacer dano",
  `se (?:encerro|ha encerrado) (?:[a-z]+ ){0,4}con ${GUN_ES}`,
  "locked (?:himself|herself|themselves) (?:[a-z]+ ){0,5}with (?:a |the |his |her |their |my )?(?:gun|pistol|rifle|shotgun|knife|rope)",
  "se trancou (?:[a-z]+ ){0,4}com (?:uma |um |a |o )?(?:arma|pistola|revolver|faca|corda)",
  "quer (?:tirar a (?:propria )?vida|se suicidar)",
  "wants? to (?:take (?:his|her|their) (?:own )?life|end (?:his|her|their) life|commit suicide)",
];

/**
 * Palabras corrientes que son una de las de arriba sin su primera vocal
 * («nos» por «unos», «ver» por «over», «last» por «least»): la reparación de
 * erratas las tomaría por mal escritas y cambiaría un mensaje que estaba bien.
 */
export const NEVER_REPAIR: readonly string[] = [
  "nos", "nas", "mas", "ver", "last", "round", "bout", "vias", "tra", "dez", "cen", "mis", "sus", "brio", "caba", "cabe", "dado", "tro", "sme", "pro", "mita", "pened",
];
