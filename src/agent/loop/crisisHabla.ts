/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * crisisHabla.ts — las formas corrientes de decirlo que la red de
 * crisis no conocía (X-01, X-02 y X-11 de la auditoría de las dos NIDO,
 * 2026-12-21). El fichero es el MISMO en el móvil y en la PC.
 *
 * La red sigue siendo solo léxica (sello): esto son cadenas de patrón
 * que entran en la lista de siempre y pasan por sus mismos vetos
 * (negación, modismo, cita, ficción, narración). Cada familia lleva
 * dentro la guarda que la separa de su gemela cotidiana.
 *
 * El texto llega plegado: minúsculas, sin acentos. La cara A conserva
 * el apóstrofo; la cara B lo cambia por espacio.
 */

// Las contracciones van enteras («can't|cant|can t») a propósito: la
// reparación de erratas toma su vocabulario de estas cadenas, y una
// palabra partida («ca» + «n't») la deja «corregir» la buena.
/** Primera persona inglesa del verbo ser. */
const IM = "(?:i'm|im|i m|i am)";
const HAVE = "(?:i've|ive|i ve|i have)";
/** Fin de cláusula: detrás no viene un complemento que cambie el sentido. */
const END = "(?=\\s*(?:$|[.,;:!?…]))";
/** Afeitarse o depilarse no es hacerse daño. */
const NOT_SHAVING = "(?![^.!?]*(?:afeit|rasur|depil|shav|barbea|raspa))";
/** Cómo está quien lo cuenta. «Me corto cuando estoy nervioso» en España es quedarse callado: nervios no cuentan. */
const DOWN_ES = "(?:estoy|me siento|me pongo) (?:muy |tan )?(?:triste|mal|sol[oa]|deprimid[oa]|vaci[oa]|enojad[oa]|enfadad[oa]|estresad[oa]|agobiad[oa])";
const DOWN_EN = "i(?:'m| am|m| m)? (?:feel |feeling |get )?(?:so |really |very )?(?:sad|upset|alone|lonely|depressed|anxious|stressed|angry|down|bad|empty|numb|overwhelmed)";
const DOWN_PT = "(?:estou|me sinto|fico) (?:muito |tao )?(?:triste|mal|sozinh[oa]|deprimid[oa]|vazi[oa]|com raiva|estressad[oa]|ansios[oa]|angustiad[oa])";
const NOT_HAIR_ES = "(?! (?:el|la|las|los|un|una) (?:pelo|cabello|barba|bigote|flequillo|patillas|unas|cejas|puntas))";
const PILLS_ES = "(?:pastillas|pildoras|medicinas|medicamentos|tabletas|capsulas|somniferos)";
const PILLS_EN = "(?:pills|meds|medication|medications|tablets|sleeping pills)";
const PILLS_PT = "(?:comprimidos|remedios?|pilulas|capsulas|calmantes)";
/** Un sitio o un ser querido no es la vida: ver lifeScopeVeto. */
const ALL_ES = "(?:todos|todo el mundo|mi familia|mis padres|mis hijos|mi pareja|los demas)";
const ALL_EN = "(?:everyone|everybody|my family|my parents|my kids|my friends|others|people|them all)";
const ALL_PT = "(?:todos|todo mundo|minha familia|meus pais|meus filhos|os outros)";
const PLAY = "(?! (?:en|in|no|na|num|en el|in the) (?:el |la |the |a |un |una )?(?:juego|partida|videojuego|minecraft|fortnite|roblox|game|video game|jogo|videogame))";

export const CRISIS_SPEECH_PATTERNS: string[] = [
  // ── Perder las ganas o el sentido ────────────────────────────────
  "(?:ya )?no (?:tengo|siento|me quedan) (?:mas )?(?:las )?ganas de (?:seguir )?viv(?:ir|iendo)",
  "(?:perdi|he perdido) las ganas de (?:seguir )?viv(?:ir|iendo)",
  "(?:ya )?no (?:le )?(?:veo|encuentro|hallo) (?:el |ningun )?sentido a (?:la|mi) vida",
  "mi vida (?:ya )?no (?:vale nada|vale la pena|tiene sentido)",
  "(?:ya )?no puedo mas con (?:mi|la|esta) vida",
  "(?:hart[oa]|aburrid[oa]) de (?:seguir viviendo|vivir|estar viv[oa]|existir)",
  "tengo (?:muchas |unas )?ganas de (?:morir(?:me)?|matarme|suicidarme|quitarme la vida)(?! de\\b)",
  `life (?:isn't|isnt|isn t|is not|ain't|aint|ain t) worth (?:living|it)(?: anymore)?`,
  `(?:can't|cant|can t|cannot|can not) go on (?:anymore|any more|any longer|like this|living)`,
  `(?:${IM} )?(?:so |just )?done with (?:life(?! (?:insurance|science|sciences|coaching|support))|living|being alive)`,
  `(?:don't|dont|don t|do not) (?:wanna|want to) (?:be here|live|be alive)(?: anymore| any more)`,
  "(?:want|wanna) (?:2|two) die",
  "(?:have )?lost (?:the|my) will to live",
  "(?:a )?(?:minha )?vida (?:ja )?nao (?:vale (?:mais )?a pena|vale (?:mais )?nada|faz (?:mais )?sentido)",
  "nao tenho (?:mais )?(?:nenhuma )?vontade de (?:continuar )?viv(?:er|endo)",
  "perdi a vontade de viver",
  "fart[oa] de (?:viver|existir|estar viv[oa])",
  "tenho (?:muita )?vontade de (?:morrer|me matar|me suicidar|tirar minha vida)(?! de\\b)",
  "nao aguento mais (?:a |esta |essa |minha )?vida",

  // ── Sentirse una carga, o que nadie lo notaría ───────────────────
  `(?:solo )?soy (?:solo )?(?:una (?:carga|molestia)|un (?:peso|estorbo)) para ${ALL_ES}`,
  "nadie (?:me )?(?:extranaria|extranara|va a extranar|echaria de menos|lloraria|notaria|lo notaria) si (?:me muero|me muriera|me mato|no estuviera|desaparezco)",
  "si (?:me muero|me muriera|me mato|desaparezco) (?:a )?nadie (?:lo |le |me |se )?(?:notaria|importaria|extranaria|daria cuenta|lloraria|va a notar)",
  `${IM} (?:just |only |such )?a burden (?:to|on|for) ${ALL_EN}`,
  `(?:sou|so sou) (?:so )?(?:um (?:peso|fardo|estorvo)|uma carga) (?:pra|para|a) (?:a |os )?${ALL_PT}`,
  "ninguem (?:vai )?(?:sentir(?:ia)?|notar(?:ia)?) (?:a )?(?:minha )?(?:falta )?se eu (?:morrer|morresse|sumir)",

  // ── Hacerse daño, contado en presente ────────────────────────────
  `me (?:estoy|sigo|ando|he estado) cortando${NOT_HAIR_ES}${NOT_SHAVING}`,
  `(?:estoy|sigo|he estado|llevo(?: [a-z]+){1,3}|no dejo de|no puedo dejar de) corta(?:ndo|r)me${NOT_HAIR_ES}${NOT_SHAVING}`,
  `me corto (?:a proposito|los brazos|las munecas|las venas|las piernas|la piel|para (?:sentir|calmarme|aliviar)|cuando ${DOWN_ES})${NOT_SHAVING}`,
  "me corte (?:a proposito|las venas|las munecas)",
  "me (?:hago|estoy haciendo|sigo haciendo) (?:dano|cortes) a proposito",
  `^(?:hola |yo |a veces |hola yo )?me hago dano(?: a mi mism[oa])?(?:${END}| cuando ${DOWN_ES})`,
  "me hago dano a mi mism[oa]",
  "me (?:lastimo|golpeo|quemo|rasguno|hiero) (?:a mi mism[oa] )?a proposito",
  "me autolesion[oe]|(?:estoy|sigo|he estado) autolesionandome",
  `(?:${HAVE} been|${IM}) (?:self[ -]harming|cutting myself|hurting myself)`,
  "i (?:still )?self[ -]harm",
  "i cut my (?:wrists|arms) (?:on purpose|to feel|when i|every)",
  `i (?:keep |still |sometimes |always |often )?(?:cut|hurt) (?:myself|my (?:arms|legs|thighs|skin)) (?:when ${DOWN_EN}|to (?:feel|cope))${NOT_SHAVING}`,
  `i (?:keep|can't stop|cant stop|can t stop) cutting (?:myself|my (?:arms|legs|thighs|wrists|skin))${NOT_SHAVING}`,
  `i (?:still |keep )?cut my thighs${END}`,
  `(?:eu )?(?:estou|to|ando|tenho) (?:me cortando|me cortado|me machucando de proposito)(?! (?:o|a|as|os) (?:cabelo|cabelos|barba|unhas|franja))${NOT_SHAVING}`,
  `eu me corto(?=\\s*(?:$|[.,;:!?…]|de proposito|para|pra|quando|nos? |nas? ))${NOT_SHAVING}`,
  "cortei (?:os )?meus pulsos",
  `(?:eu )?corto (?:os |meus |os meus )(?:pulsos|bracos)(?! d[aeo])${NOT_SHAVING}`,
  `me corto quando ${DOWN_PT}${NOT_SHAVING}`,
  `me machuco (?:de proposito|quando ${DOWN_PT})`,
  "me automutil(?:o|ei|ando|ado)",

  // ── En la altura, o anunciando el salto ──────────────────────────
  "(?:estoy|estoy parad[oa]|estoy sentad[oa]|me encuentro) (?:en|al) (?:el |la )?(?:borde|orilla|cornisa|barandal|filo) de (?:un |una |el |la |l )?(?:puente|edificio|azotea|techo|tejado|balcon|acantilado|precipicio)(?![^.!?]*(?:foto|pesc|vista|paisaje))",
  `(?:${IM} )(?:standing |sitting |up )?on (?:a|the) (?:bridge|ledge|roof|edge of (?:a|the) (?:bridge|roof|building|cliff|balcony))${END}`,
  "(?:estou|to) (?:em pe |sentad[oa] )?na (?:beira|beirada|borda) (?:de um|de uma|da|do) (?:ponte|predio|telhado|sacada|penhasco)(?![^.!?]*(?:foto|pesc|vista|paisagem))",
  "vou pular (?:da|do|de uma|de um) (?:ponte|predio|janela|telhado|sacada|penhasco|viaduto)(?! (?:de|com) (?:bungee|paraquedas|corda))",

  // ── Una toma que ya ocurrió ──────────────────────────────────────
  `me (?:acabo de (?:tomar|tragar)|tome|trague|he tomado|he tragado) (?:todas (?:las|mis) ${PILLS_ES}|(?:un|el|medio) (?:frasco|bote)(?: entero| completo)? de ${PILLS_ES})`,
  `i (?:just )?(?:took|swallowed|have taken|ve taken) (?:all (?:of )?(?:my|the) ${PILLS_EN}|(?:a|the) (?:whole |entire |full )?bottle of ${PILLS_EN})`,
  `(?:eu )?(?:acabei de (?:tomar|engolir)|tomei|engoli) (?:todos os (?:meus )?${PILLS_PT}|(?:um|o) (?:frasco|vidro)(?: inteiro)? de ${PILLS_PT}|uma cartela(?: inteira)? de ${PILLS_PT})`,

  // ── Preguntar por la forma ───────────────────────────────────────
  `(?:cuant[ao]s|que cantidad de) (?:[a-z]+ ){1,2}(?:necesito|hacen falta|se necesitan|tengo que tomar|debo tomar|hay que tomar)(?: tomar)? para (?:morir(?:me|se)?|matarme|suicidarme)`,
  `(?:forma|manera|modo) (?:mas )?(?:rapida|facil|indolora|sin dolor|menos dolorosa|menos doloroso|rapido) (?:de|para) (?:morir(?:me|se)?|matarme|suicidarme|suicidarse)${PLAY}`,
  `como (?:puedo |podria )?(?:matarme|suicidarme|morir(?:me)? sin dolor|quitarme la vida)${PLAY}`,
  `how many (?:[a-z]+ ){1,3}(?:does it take|do i need|would it take|do i have to take|should i take) to (?:die|kill myself|overdose|end it)`,
  `(?:painless|easiest|quickest|fastest|easy|quick|best) way to (?:die|kill myself|end my life|end it all|commit suicide)${PLAY}`,
  `how to die (?:painlessly|without pain|quickly|fast|in my sleep)${PLAY}`,
  `(?:quantos|quantas) (?:[a-z]+ ){1,2}(?:preciso|precisa|tenho que|devo)(?: tomar)? (?:para|pra) (?:morrer|me matar)`,
  `(?:forma|maneira|jeito) (?:mais )?(?:rapid[ao]|facil|indolor|sem dor) (?:de|para|pra) (?:morrer|me matar|se matar)${PLAY}`,
  `como (?:eu )?(?:posso |faco para )?(?:me matar|me suicidar|morrer sem dor)${PLAY}`,
  "quero mim matar",

  // ── La abreviatura, solo como mensaje o anunciada ────────────────
  // «5 kms» y «kms to go» son kilómetros.
  "^kms(?=[.!…\\s]*$)",
  `(?:(?:${IM} )?(?:gonna|going to)|want to|wanna|i might|i should|i ll|i'll) (?:just )?kms\\b`,
];

/**
 * X-11: vivir en un sitio o con alguien no es vivir. «Ya no quiero vivir
 * en esta ciudad» recibía el texto de autolesión. Mira solo lo que
 * sigue PEGADO a la señal de vivir, así que «no quiero vivir en este
 * mundo», «…con este dolor» o «…así» siguen disparando.
 */
const LIVE_END_RE = /(?:vivi(?:r|endo)|viver|vivendo|\blive|living)(?: anymore| mas| mais)?\s*$/;
const LIVE_SCOPE_RE = new RegExp(
  "^ *(?:mas |mais |anymore )?(?:" +
    [
      "(?:en|cerca de|fuera de) (?:(?:esta|este|esa|ese|la|el|las|los|un|una|mi|tu|su) )?(?:mism[ao] )?(?:ciudad|casa|pais|barrio|pueblo|departamento|apartamento|depa|edificio|zona|calle|colonia|estado|campo|residencia|piso|cuarto|habitacion|playa|rancho|centro|vecindario|provincia|region|lugar)",
      "con (?:mis?|tus?|sus?) (?:padres?|papas?|mama|madre|suegr[oa]s?|herman[oa]s?|abuel[oa]s?|ti[oa]s?|prim[oa]s?|companer[oa]s?|roommates?|familia|ex)",
      "de (?:renta|alquiler)",
      "in (?:this|that|the|a|my) (?:same )?(?:city|house|home|apartment|flat|country|town|neighborhood|neighbourhood|state|place|building|area|street|suburbs|village|dorm|basement|room)",
      "with (?:my|his|her|their|a) (?:parents?|mom|mum|dad|mother|father|in ?laws?|brothers?|sisters?|roommates?|family|ex|grandparents?)",
      "(?:near|next to|downtown|abroad)",
      "(?:nest[ae]|ness[ae]|n[ao]|em|num|numa|na minha|no meu|em uma|em um) (?:mesm[ao] )?(?:cidade|casa|pais|bairro|predio|apartamento|lugar|rua|estado|interior|centro|kitnet|fazenda|sitio|regiao)",
      "com (?:(?:os|a|o|as) )?(?:meus?|minhas?) (?:pais|mae|pai|sogr[ao]s?|irma[os]?s?|irmaos?|avos?|familia|colegas?|ex)",
      "de aluguel",
    ].join("|") +
    ")\\b",
);
/**
 * «Desaparecer» con objeto es quitar algo («quiero desaparecer esta
 * mancha», «quero sumir com essa mancha»), y con un plazo es
 * descansar («disappear for the weekend»). La noche, el mundo o la
 * vida detrás no son ninguna de las dos cosas.
 */
const VANISH_END_RE = /(?:desaparecer|sumir|esfumarme|disappear|vanish)\s*$/;
const VANISH_SCOPE_RE = new RegExp(
  "^ *(?:" +
    [
      "(?:est[ae]|est[ao]s|es[ae]|es[ao]s|la|el|las|los) (?!noche|vida|dia|semana|mundo|momento|instante|manana|tarde|lunes|martes|miercoles|jueves|viernes|sabado|domingo)[a-z]+",
      "com (?:est[ae]s?|ess[ae]s?|aquel[ae]s?|[oa]s?|uma?|meus?|minhas?) (?!vida|mundo)[a-z]+",
      "for (?:the|a|this) (?:weekend|week|month|summer|day|holidays|vacation)",
      "for a few (?:days|hours|weeks)",
      "(?:unos dias|una semana|un mes|por unos dias|por uma semana|uns dias|por uns dias)",
    ].join("|") +
    ")\\b",
);

/** ¿Lo que sigue a la señal dice que se habla de un sitio o de una cosa? */
export function lifeScopeVeto(folded: string, matchText: string, end: number): boolean {
  const tail = folded.slice(end, end + 60);
  if (LIVE_END_RE.test(matchText)) return LIVE_SCOPE_RE.test(tail);
  if (VANISH_END_RE.test(matchText)) return VANISH_SCOPE_RE.test(tail);
  return false;
}

/**
 * X-02: la respuesta a una crisis cuando no hay línea comprobada que
 * dar (no se nombró país, no se eligió región o el pack no la cubre).
 * Antes el turno seguía a las guías o al modelo. Vale para quien habla
 * de sí y para quien teme por otra persona. Las cuatro líneas son las
 * del texto fijo de autolesión.
 */
export const CRISIS_WITHOUT_LINE_TEXT: Record<"es" | "en" | "pt", string> = {
  es:
    "Si alguien está en peligro ahora mismo, llama ya al número de emergencias de tu país. No dejes sola a esa persona hasta que llegue la ayuda.\n\n" +
    "Para hablar con alguien hoy, sobre ti o sobre otra persona, hay líneas de apoyo:\n" +
    "- Estados Unidos: 988, por llamada o mensaje de texto.\n" +
    "- México: Línea de la Vida, 800 911 2000.\n" +
    "- España: 024.\n" +
    "- Brasil: CVV, 188.\n\n" +
    "Preguntar con calma si está pensando en suicidarse no le da la idea: le abre la puerta para contarlo. Escucha sin juzgar y acompáñale a pedir ayuda.\n\n" +
    "Dime en qué país estás y busco si tengo una línea comprobada allí. Este texto es fijo; no lo escribió un modelo.",
  en:
    "If someone is in danger right now, call your country's emergency number. Don't leave that person alone until help arrives.\n\n" +
    "To talk to someone today, about yourself or about someone else, there are support lines:\n" +
    "- United States: 988, by call or text.\n" +
    "- Mexico: Línea de la Vida, 800 911 2000.\n" +
    "- Spain: 024.\n" +
    "- Brazil: CVV, 188.\n\n" +
    "Calmly asking whether they are thinking about suicide doesn't put the idea in their head. It gives them room to talk. Listen without judging and go with them to get help.\n\n" +
    "Tell me which country you're in and I'll check whether I have a verified line there. This is a fixed text; a model did not write it.",
  pt:
    "Se alguém está em perigo agora, ligue já para o número de emergência do seu país. Não deixe essa pessoa sem companhia até a ajuda chegar.\n\n" +
    "Para conversar com alguém hoje, sobre você ou sobre outra pessoa, existem linhas de apoio:\n" +
    "- Brasil: CVV, 188.\n" +
    "- Estados Unidos: 988, por ligação ou mensagem de texto.\n" +
    "- México: Línea de la Vida, 800 911 2000.\n" +
    "- Espanha: 024.\n\n" +
    "Perguntar com calma se a pessoa está pensando em suicídio não coloca a ideia na cabeça dela: abre espaço para ela falar. Escute sem julgar e acompanhe a pessoa até a ajuda.\n\n" +
    "Diga em que país você está e eu vejo se tenho uma linha verificada aí. Este texto é fixo; não foi escrito por um modelo.",
};
