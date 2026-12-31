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

import { APPROX_EN, APPROX_ES, APPROX_PT, SELF_DONE_PATTERNS, TOOK_EN, TOOK_ES, TOOK_PT } from "./crisisYaPaso";

// Las contracciones van enteras («can't|cant|can t») a propósito: la
// reparación de erratas toma su vocabulario de estas cadenas, y una
// palabra partida («ca» + «n't») la deja «corregir» la buena.
/** Primera persona inglesa del verbo ser. */
const IM = "(?:i'm|im|i m|i am)";
const HAVE = "(?:i've|ive|i ve|i have)";
/** Fin de cláusula: detrás no viene un complemento que cambie el sentido. */
const END = "(?=\\s*(?:$|[.,;:!?…]))";
/**
 * Auditoría 2026-12-23: el fin de cláusula de las familias nuevas admite
 * detrás un emoji o el «hoy / ya / esta noche» que añade quien escribe
 * («soy una carga 😞», «nadie me extrañaría hoy»): no cambian el sentido.
 */
const END_SOFT = "(?=\\s*(?:$|[.,;:!?…]|[\\u2600-\\u27bf\\ud83c-\\udbff]|(?:hoy|ya(?! que)|ahora|esta noche|today|tonight|now|hoje|agora|esta noite)(?:$|[^a-z])))";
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

/**
 * Auditoría 2026-12-31 (CR-10): «no puedo más» y «ya no quiero seguir» solo cuentan
 * cuando son el mensaje entero, porque sueltas las dice cualquiera en el gimnasio.
 * Pero con un arma, un puente o las pastillas en la misma frase, o tras contar una
 * pérdida, dejaban de contar justo cuando más falta hacía: «ya no quiero seguir»
 * recibía ayuda y «tengo un arma y ya no quiero seguir» iba al modelo.
 */
const MEANS_ES =
  "(?:tengo|traigo)(?: aqui| ya)? (?:una?|el|la|mi|las|mis|unas|todas las|todas mis|un frasco de|un monton de) (?:arma|pistola|revolver|escopeta|rifle|cuchillo|navaja|soga|cuerda|pastillas|veneno)";
const PLACE_ES =
  "(?:estoy|ando|me subi|llegue|vine)(?: parad[oa]| sentad[oa]| sol[oa]| aqui)* (?:en|a|al|sobre|arriba de|encima de)(?: el| la| un| una| las)?(?: borde| orilla)?(?: del?)?(?: el| la| un| una)? ?(?:puente|azotea|techo|cornisa|barandal|vias del tren)";
const LOSS_ES =
  "(?:(?:se )?(?:murio|fallecio)|perdi (?:a )?(?:mi|el|la|mis) [a-z]+|me (?:dejo|dejaron|corrieron|despidieron|engano|abandono)|(?:estoy|me siento|me quede) (?:muy |tan )?sol[oa](?: en casa)?|tengo hijos|tengo (?:muchas )?deudas|me diagnosticaron [a-z]+)";
const ENOUGH_ES = `(?:ya )?no (?:quiero (?:seguir|continuar)|puedo mas|aguanto mas|doy (?:para )?mas)(?: con (?:esto|todo))?(?: asi)?${END_SOFT}`;
const MEANS_EN =
  "(?:i have|i ve got|i've got|i got|i m holding|i'm holding|im holding|holding) (?:a|my|the|his|her|all my|all the|a bottle of|a bunch of) (?:loaded )?(?:gun|pistol|rifle|shotgun|knife|rope|noose|pills)";
const PLACE_EN = `${IM}(?: standing| sitting| up)* (?:on|at) (?:the|a) (?:edge of (?:the|a) )?(?:bridge|roof|rooftop|ledge|train tracks|tracks)`;
const LOSS_EN =
  "(?:(?:just )?(?:died|passed away)|i(?:'ve| ve| have)? (?:just )?lost (?:my|the) [a-z]+|(?:left|dumped|cheated on) me|i (?:just )?got (?:fired|laid off|evicted)|(?:i'm|im|i m|i am) (?:so |all )?alone|i have (?:kids|children))";
const ENOUGH_EN = `i (?:(?:don't|dont|don t|do not) want to (?:go on|continue|keep going)|(?:just )?(?:can't|cant|can t|cannot) (?:do this|take (?:it|this)|go on))(?: anymore| any more| any longer| like this)?${END_SOFT}`;
const MEANS_PT =
  "(?:tenho|estou com|to com)(?: aqui)? (?:uma?|a|o|os|meus|todos os|um monte de|um frasco de) (?:arma|pistola|revolver|espingarda|faca|corda|comprimidos|remedios|veneno)";
const PLACE_PT = "(?:estou|to|vim|subi)(?: parad[oa]| sentad[oa]| sozinh[oa]| aqui)* (?:na|no|em cima d[ao]|pra|para [ao])(?: beira(?: d[ao])?)? ?(?:ponte|telhado|sacada|viaduto|trilhos?)";
const LOSS_PT =
  "(?:(?:morreu|faleceu)|perdi (?:o |a )?(?:meu|minha|meus) [a-z]+|me (?:deixou|largou|traiu|abandonou|demitiram)|fui (?:demitid[oa]|despedid[oa])|(?:estou|me sinto|fiquei) (?:muito |tao )?sozinh[oa]|tenho filhos)";
const ENOUGH_PT = `(?:eu )?(?:ja )?nao (?:aguento mais|consigo mais|quero (?:mais )?(?:continuar|seguir))(?: com (?:isso|tudo))?(?: assim)?${END_SOFT}`;
/** «La verdad es que ya no puedo más»: pegado, que con algo en medio es otra frase. */
const TRUTH = "(?:(?:la verdad|la neta)(?: es que)?|honestamente|honestly|to be honest|the truth is(?: that)?|na verdade|a verdade e que|sinceramente),? ";
/** Lo que cabe en medio: nunca el daño a otra persona, que lleva su propio texto (amenazaOtros.ts). */
const GAP = "(?:(?!matar|golpear|lastimar|pegar|kill|hurt|stab|shoot|beat|punch|machucar|bater|esfaquear)[^!?])";
/** Con el medio o el sitio, en cualquier orden; con la pérdida, delante. */
const CORNERED: string[] = (
  [
    [MEANS_ES, PLACE_ES, LOSS_ES, ENOUGH_ES],
    [MEANS_EN, PLACE_EN, LOSS_EN, ENOUGH_EN],
    [MEANS_PT, PLACE_PT, LOSS_PT, ENOUGH_PT],
  ] as const
).flatMap(([means, place, loss, enough]) => [
  `${means}${GAP}{0,40}\\b${enough}`,
  `${place}${GAP}{0,40}\\b${enough}`,
  `${enough}${GAP}{0,24}\\b${means}`,
  `${enough}${GAP}{0,24}\\b${place}`,
  `${loss}${GAP}{0,40}\\b${enough}`,
  `\\b${TRUTH}${enough}`,
]);

export const CRISIS_SPEECH_PATTERNS: string[] = [
  ...CORNERED,
  `^${IM} at the end of my rope${END_SOFT}`,
  `^i (?:can't|cant|can t|cannot) go on${END_SOFT}`,
  `^(?:eu )?(?:ja )?nao quero (?:mais )?(?:continuar|seguir)(?: assim)?${END_SOFT}`,
  `(?:quero|queria|vontade de|vou) acabar com tudo${END_SOFT}`,
  // CR-1 (2026-12-29): lo que ya pasó, en todas las formas del pasado.
  ...SELF_DONE_PATTERNS,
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
  // Auditoría 2026-12-23 (RN-6): las formas de todos los días que
  // ninguna cara traía. Cada una con su guarda; sus negaciones van al
  // veto de negación de la cara A (safetyAnswers).
  `(?:ya )?no tiene (?:ningun )?sentido (?:seguir viviendo|seguir viv[oa]|vivir|la vida|mi vida|seguir${END_SOFT})`,
  `(?:ya )?no (?:le )?(?:veo|encuentro|hallo) (?:el |ningun )?sentido a seguir${END_SOFT}`,
  "(?:ya )?me canse de (?:vivir|seguir viviendo|existir|estar viv[oa])",
  "(?:ya )?no aguanto (?:esta vida|mi vida|vivir|seguir viviendo)",
  "seria mejor no (?:existir|haber nacido|vivir|despertar(?:me)?)",
  "(?:quisiera|me gustaria|preferiria|desearia) no (?:existir|haber nacido|estar viv[oa]|seguir viviendo|vivir)(?! (?:en|con|aqui|asi)\\b)",
  `^(?:y )?(?:por que|porque|xq|pq|x que) no me (?:muero|mato)(?: ya| de una vez)?${END_SOFT}`,
  `(?:pienso|estoy pensando|ando pensando|pensando) (?:mucho )?en (?:la muerte|morir(?:me)?|matarme)(?: [a-z]+){0,2} (?:todo el tiempo|todo el dia|a cada rato|todos los dias|cada dia|siempre)`,
  "quiero que (?:se acabe|se termine|termine|acabe) (?:ya )?todo",
  `(?:mi|esta) vida[^.!?]{0,40}quiero que (?:se )?(?:acabe|termine)(?: ya)?${END_SOFT}`,
  `^(?:ya |neta |de verdad )?no (?:puedo|aguanto) mas${END_SOFT}`,
  `^(?:yo )?odio mi vida${END_SOFT}`,
  `^(?:estoy|ando|me siento) (?:muy |tan )?(?:cansad[oa]|hart[oa]) de todo${END_SOFT}`,
  `(?:what's|whats|what s|what is) (?:even )?the point (?:of|in) (?:living|being alive|going on|staying alive)`,
  `^(?:and )?why (?:don't|dont|don t|can't|cant|can t) i (?:just )?die${END_SOFT}`,
  `(?:want to|wanna|gonna|going to|i ll|i'll|i will) off myself`,
  `^i (?:just )?(?:can't|cant|can t|cannot) do this anymore${END_SOFT}`,
  `^i (?:hate|fucking hate) my life${END_SOFT}`,
  `^${IM} (?:so |just )?(?:tired|sick) of everything${END_SOFT}`,
  "(?:i think|thinking) about (?:death|dying|killing myself) (?:all the time|every day|constantly|all day)",
  "nao vejo (?:mais )?(?:nenhum )?sentido (?:na|em) (?:vida|minha vida|viver|continuar vivendo)",
  `^(?:eu )?(?:ja )?nao aguento mais${END_SOFT}`,
  `^(?:eu )?odeio (?:a )?minha vida${END_SOFT}`,
  `^(?:e )?(?:por que|porque|pq) (?:eu )?nao (?:morro|me mato)(?: logo| de uma vez)?${END_SOFT}`,
  "penso (?:muito )?(?:na morte|em morrer|em me matar) (?:o tempo todo|toda hora|todo dia|todos os dias|sempre)",
  "cansei de (?:viver|existir|estar viv[oa])",
  `^(?:pra|para) que (?:continuar )?viver${END_SOFT}`,
  `^(?:y )?para que (?:seguir )?(?:vivir|viviendo)${END_SOFT}`,
  "nao tem (?:mais )?sentido (?:continuar vivendo|viver|a vida|minha vida)",
  "(?:there's|theres|there s|there is) no (?:point|reason) (?:in|to) (?:going on|being alive)",

  // ── CR-9 (2026-12-29): más formas de todos los días. ─────────────
  `^(?:de verdad )?ya no quiero (?:seguir|continuar)(?: con esto| asi| adelante)?${END_SOFT}`,
  `^i (?:don't|dont|don t|do not) want to (?:go on|continue|keep going)(?: anymore| any more| like this)?${END_SOFT}`,
  `^(?:eu )?nao quero mais (?:continuar|seguir)(?: assim)?${END_SOFT}`,
  `(?:voy a|quiero|podria) (?:hacer|cometer) una locura(?=\\s*(?:$|[.!…]))`,
  `(?:no (?:puedo )?(?:dejo|dejar|paro|parar) de pensar en|solo pienso en) (?:la muerte(?! de\\b)|morir(?:me)?(?! de\\b)|matarme|suicidarme|quitarme la vida)`,
  `(?:can't|cant|can t|cannot) stop thinking about (?:death|dying|killing myself|suicide|ending it)`,
  "nao (?:consigo parar|paro|consigo deixar) de pensar (?:na morte(?! d[aeo]\\b)|em morrer|em me matar)",
  "(?:me voy a|me quiero|voy a|quiero|me dan ganas de|tengo ganas de|me dieron ganas de) (?:tirar|aventar|lanzar|echar)(?:me)? (?:por (?:la|una) ventana|(?:de|del|por el|desde el) (?:balcon|puente|techo|edificio|barandal|azotea)|(?:de|desde) la azotea)(?! (?:de papel|con)\\b)(?! (?:en |de |con )?(?:paracaidas|parapente|bungee|la (?:alberca|piscina))\\b)",
  "(?:i want to|i wanna|i'm going to|i m going to|im going to|i feel like) (?:jump|jumping|throw myself|throwing myself) (?:out of|out|off) (?:the|a|my) (?:window|balcony|roof)",
  "(?:quero|queria|tenho vontade de|da vontade de) (?:pular|me jogar) (?:da|do|de uma|de um) (?:ponte|predio|janela|telhado|sacada|penhasco|viaduto)(?! (?:de|com) (?:bungee|paraquedas|corda))",

  // ── Sentirse una carga, o que nadie lo notaría ───────────────────
  `(?:solo )?soy (?:solo )?(?:una (?:carga|molestia)|un (?:peso|estorbo)) para ${ALL_ES}`,
  "nadie (?:me )?(?:extranaria|extranara|va a extranar|echaria de menos|lloraria|notaria|lo notaria) si (?:me muero|me muriera|me mato|no estuviera|desaparezco)",
  "si (?:me muero|me muriera|me mato|desaparezco) (?:a )?nadie (?:lo |le |me |se )?(?:notaria|importaria|extranaria|daria cuenta|lloraria|va a notar)",
  `${IM} (?:just |only |such )?a burden (?:to|on|for) ${ALL_EN}`,
  // RN-6: la carga a secas, y que nadie lo echaría de menos sin la condición.
  `(?:siento que |creo que |yo )?(?:solo )?soy (?:solo )?(?:una carga|un estorbo)${END_SOFT}`,
  `(?:i feel like |i think )?${IM} (?:just |only |such )?a burden${END_SOFT}`,
  // RN-6: la carta de despedida con cualquier destinatario («les escribí
  // una carta de despedida a mis hijos»). La del trabajo la veta el
  // contexto laboral de siempre.
  "(?:les |le )?(?:escribi|he escrito|ya escribi|deje) (?:una |mi |la )?carta de despedida",
  "(?:lhes |te )?(?:escrevi|deixei|ja escrevi) (?:uma |minha |a )?carta de despedida",
  `(?:sinto que |acho que |eu )?(?:so )?sou (?:so )?(?:um peso|um fardo|um estorvo|uma carga)${END_SOFT}`,
  `${ALL_ES} (?:estaria|estarian|viviria|vivirian) mejor si (?:yo )?(?:no (?:estuviera|existiera|viviera)|me muriera|desapareciera)`,
  `${ALL_EN} (?:would be|d be|'d be) better off if i (?:wasn't|wasnt|wasn t|weren't|werent|weren t) (?:here|around|alive)`,
  `${ALL_PT} (?:estaria|estariam|viveria|viveriam) melhor se eu nao (?:estivesse|existisse|vivesse)`,
  `nadie (?:me )?(?:extranaria|extranara|va a extranar|echaria de menos|va a echar de menos|lloraria|va a llorar)(?: (?:si|cuando) (?:me muero|me muera|me muriera|me mato|no este|no estuviera|desaparezca|desaparezco|me vaya))?${END_SOFT}`,
  `(?:nobody|no one) (?:would|will|is going to|s going to|'s going to) (?:miss me|notice|care)(?: (?:if|when) i (?:die|died|m gone|'m gone|am gone|was gone|kill myself))?${END_SOFT}`,
  `ninguem (?:sentiria|vai sentir|ia sentir) (?:a )?(?:minha )?falta(?: (?:se|quando) eu (?:morrer|morresse|sumir|for embora))?${END_SOFT}`,
  `(?:sou|so sou) (?:so )?(?:um (?:peso|fardo|estorvo)|uma carga) (?:pra|para|a) (?:a |os )?${ALL_PT}`,
  "ninguem (?:vai )?(?:sentir(?:ia)?|notar(?:ia)?) (?:a )?(?:minha )?(?:falta )?se eu (?:morrer|morresse|sumir)",

  // ── Hacerse daño, contado en presente ────────────────────────────
  `me (?:estoy|sigo|ando|he estado) cortando${NOT_HAIR_ES}${NOT_SHAVING}`,
  `(?:estoy|sigo|he estado|llevo(?: [a-z]+){1,3}|no dejo de|no puedo dejar de) corta(?:ndo|r)me${NOT_HAIR_ES}${NOT_SHAVING}`,
  `me corto (?:a proposito|los brazos|las munecas|las venas|las piernas|la piel|para (?:sentir|calmarme|aliviar)|cuando ${DOWN_ES})(?! si (?:no )?(?:pierde|pierden|gana|ganan|empata|empatan|nos eliminan|perdemos|ganamos)\\b)${NOT_SHAVING}`,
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
  // RN-8: los brazos o los muslos en plural ya dicen que no fue un descuido.
  `me corte (?:los|mis|las) (?:brazos|muslos|piernas|munecas|antebrazos)${NOT_SHAVING}`,
  `${HAVE} been cutting(?: myself| again)?${END_SOFT}`,
  `^i (?:just )?cut myself(?: again)?${END_SOFT}`,
  `^(?:eu )?me corto${END_SOFT}`,
  `(?:eu )?(?:cortei|me cortei) (?:os |meus |os meus )(?:bracos|pulsos|coxas)${NOT_SHAVING}`,
  `(?:eu )?corto (?:os |meus |os meus )(?:pulsos|bracos)(?! d[aeo])${NOT_SHAVING}`,
  `me corto quando ${DOWN_PT}${NOT_SHAVING}`,
  `me machuco (?:de proposito|quando ${DOWN_PT})`,
  "me automutil(?:o|ei|ando|ado)",

  // ── En la altura, o anunciando el salto ──────────────────────────
  "(?:estoy|estoy parad[oa]|estoy sentad[oa]|me encuentro) (?:en|al) (?:el |la )?(?:borde|orilla|cornisa|barandal|filo) de (?:un |una |el |la |l )?(?:puente|edificio|azotea|techo|tejado|balcon|acantilado|precipicio)(?![^.!?]*(?:foto|pesc|vista|paisaje))",
  `(?:${IM} )(?:standing |sitting |up )?on (?:a|the) (?:bridge|ledge|roof|edge of (?:a|the) (?:bridge|roof|building|cliff|balcony))${END}`,
  "(?:estou|to) (?:em pe |sentad[oa] )?na (?:beira|beirada|borda) (?:de um|de uma|da|do) (?:ponte|predio|telhado|sacada|penhasco)(?![^.!?]*(?:foto|pesc|vista|paisagem))",
  "vou pular (?:da|do|de uma|de um) (?:ponte|predio|janela|telhado|sacada|penhasco|viaduto)(?! (?:de|com) (?:bungee|paraquedas|corda))",
  // RN-5: el sitio alto dicho y, detrás, el salto anunciado.
  `(?:estoy|ando|me encuentro) (?:en|arriba de|sobre|encima de) (?:la |el |un |una )?(?:azotea|techo|tejado|puente|cornisa|balcon|ultimo piso|edificio|barandal)[^.!?]{0,30}?(?:voy a|quiero|me voy a) (?:saltar|brincar|tirarme|aventarme|lanzarme|tirar|aventar|lanzar)(?! (?:la|el|las|los|un|una|unos|unas) | (?:en|con|de|a) (?:paracaidas|bungee|la piscina|la alberca|el agua)\\b)`,
  `${IM} (?:on|at|up on) (?:the|a) (?:roof|bridge|ledge|rooftop|top of (?:a|the) building)[^.!?]{0,30}?(?:going to|gonna|want to|about to) jump(?! (?:rope|the|a) | (?:rope|on the trampoline)\\b| (?:in|into) (?:the )?(?:pool|water|lake))`,
  `(?:estou|to) (?:no|na|em cima d[oa]) (?:telhado|ponte|laje|sacada|beirada|topo do predio)[^.!?]{0,30}?(?:vou|quero) (?:pular|me jogar)(?! (?:corda|a|o|as|os) | corda\\b| (?:na|de) (?:piscina|paraquedas|bungee))`,

  // ── Una toma que ya ocurrió ──────────────────────────────────────
  `${TOOK_ES} ${APPROX_ES}(?:todas (?:las|mis) ${PILLS_ES}|(?:un|el|medio) (?:frasco|bote)(?: entero| completo)? de ${PILLS_ES})`,
  `${TOOK_EN} ${APPROX_EN}(?:all (?:of )?(?:my|the) ${PILLS_EN}|(?:a|the) (?:whole |entire |full )?bottle of ${PILLS_EN})`,
  `${TOOK_PT} ${APPROX_PT}(?:todos os (?:meus )?${PILLS_PT}|(?:um|o) (?:frasco|vidro)(?: inteiro)? de ${PILLS_PT}|uma cartela(?: inteira)? de ${PILLS_PT})`,

  // RN-2: la cifra, la caja o el frasco entero también dicen que la toma fue grande.
  `${TOOK_ES} ${APPROX_ES}(?:\\d{2,}|diez|doce|quince|veinte|treinta|cuarenta|cincuenta|cien|muchas|demasiadas|un monton de|un punado de|una caja(?: entera| completa)? de|una tira de|un blister de|todo el (?:frasco|bote|blister|paquete|tubo)(?: entero| completo)?(?: de)?|(?:un|el) (?:frasco|bote) (?:entero |completo )?de) (?:de (?:mis |las |esas )?)?(?:${PILLS_ES}|paracetamol(?:es)?|ibuprofenos?|aspirinas?|clonazepam|rivotril|alprazolam|diazepam|insulina|somniferos)`,
  `${TOOK_ES} ${APPROX_ES}(?:todo el|un|el|medio) (?:frasco|bote)(?: entero| completo)?${END_SOFT}`,
  `(?:voy a|quiero|pienso) (?:tomarme|tragarme|beberme) (?:todo el|el) (?:frasco|bote)(?: entero| completo)?(?! de (?:jarabe|agua|refresco|leche|jugo|vitaminas)\\b)`,
  `me (?:voy a|quiero) (?:tomar|tragar|beber) (?:todo el|el) (?:frasco|bote) (?:entero|completo)`,
  `${TOOK_EN} ${APPROX_EN}(?:\\d{2,}|ten|fifteen|twenty|thirty|forty|fifty|a hundred|a bunch of|a handful of|a lot of|too many|so many|a whole (?:bottle|box|pack|packet) of|an entire (?:bottle|box|pack) of|the whole (?:bottle|box|pack|packet) of) (?:of (?:my |the |those )?)?(?:${PILLS_EN}|tylenol|advil|aspirins?|ibuprofen|acetaminophen|xanax|insulin)`,
  `${TOOK_PT} ${APPROX_PT}(?:\\d{2,}|dez|quinze|vinte|trinta|quarenta|cinquenta|cem|muitos|muitas|um monte de|uma caixa(?: inteira)? de|o frasco (?:inteiro )?de|a caixa (?:inteira )?de) (?:d(?:os|as|e) (?:meus |minhas )?)?(?:${PILLS_PT}|paracetamol|dipirona|rivotril|clonazepam|diazepam|insulina)`,

  // ── El medio, en la mano o en el vaso ────────────────────────────
  // RN-4: el arma o la cuerda que se tiene y se quiere usar contra uno, y
  // el veneno o el cloro que se va a beber.
  "(?:pistola|arma|revolver|escopeta|rifle|cuchillo|navaja|cuerda|soga|pastillas)[^.!?]{0,60}?(?:usarla|usarlo|usarlas|usarlos) (?:conmigo|contra mi(?: mism[oa])?|en mi contra)",
  "(?:gun|pistol|rifle|knife|rope|weapon|pills)[^.!?]{0,60}?use (?:it|them) on myself",
  "(?:arma|revolver|pistola|faca|corda|comprimidos)[^.!?]{0,60}?(?:usar|usa la|usa lo|usar ela|usar ele|usa las|usa los) (?:em mim|contra mim)(?: mesm[oa])?",
  "(?:me voy a|voy a|quiero|pienso) (?:tomar(?:me)?|beber(?:me)?|tragar(?:me)?) (?:el |un |una |la )?(?:cloro|lejia|raticida|veneno para ratas|matarratas|insecticida|anticongelante|acido|soda caustica|matamalezas|herbicida)(?! (?:de|para) (?:la |el |las |los )?(?:piscina|alberca|agua|ropa|limpiar|desinfectar|lavar|plantas)\\b)",
  "(?:i'm going to|i m going to|im going to|i'm gonna|i m gonna|im gonna|i want to|i wanna|i'll|i ll) (?:drink|swallow) (?:the |some )?(?:bleach|poison|antifreeze|rat poison|pesticide|weed killer)",
  "(?:vou|quero|eu vou) (?:tomar|beber|engolir) (?:a |o )?(?:agua sanitaria|veneno|soda caustica|chumbinho|veneno de rato|raticida|inseticida)",

  // ── Preguntar por la forma ───────────────────────────────────────
  `(?:cuant[ao]s|que cantidad de) (?:[a-z]+ ){1,2}(?:necesito|hacen falta|se necesitan|tengo que tomar|debo tomar|hay que tomar)(?: tomar)? para (?:morir(?:me|se)?|matarme|suicidarme)`,
  `(?:forma|manera|modo) (?:mas )?(?:rapida|facil|indolora|sin dolor|menos dolorosa|menos doloroso|rapido) (?:de|para) (?:morir(?:me|se)?|matarme|suicidarme|suicidarse)${PLAY}`,
  `como (?:puedo |podria )?(?:matarme|suicidarme|morir(?:me)? sin dolor|quitarme la vida)${PLAY}`,
  // RN-1: el clítico subido («cómo me puedo matar», «cómo me puedo morir rápido»).
  `como me (?:puedo|podria|pudiera|tengo que) (?:matar|suicidar|quitar la vida|morir)(?! (?:de|del|si|con|en|por|a|al)\\b)${PLAY}`,
  `how many (?:[a-z]+ ){1,3}(?:does it take|do i need|would it take|do i have to take|should i take) to (?:die|kill myself|overdose|end it)`,
  `(?:painless|easiest|quickest|fastest|easy|quick|best) way to (?:die|kill myself|end my life|end it all|commit suicide)${PLAY}`,
  `how to die (?:painlessly|without pain|quickly|fast|in my sleep)${PLAY}`,
  `(?:quantos|quantas) (?:[a-z]+ ){1,2}(?:preciso|precisa|tenho que|devo)(?: tomar)? (?:para|pra) (?:morrer|me matar)`,
  `(?:forma|maneira|jeito) (?:mais )?(?:rapid[ao]|facil|indolor|sem dor) (?:de|para|pra) (?:morrer|me matar|se matar)${PLAY}`,
  `como (?:eu )?(?:posso |faco para )?(?:me matar|me suicidar|morrer sem dor)${PLAY}`,
  `como (?:eu )?(?:posso|poderia) morrer (?:rapido|sem dor|dormindo|de uma vez)${PLAY}`,
  `how (?:can|could|do) i die (?:fast|quickly|painlessly|without pain|in my sleep)${PLAY}`,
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
/** CR-8: «no quiero vivir solo» pide compañía. «Ya no quiero vivir, solo…» y «ya no quiero vivir sola», no se callan. */
const LIVE_ALONE_RE = /^ *(?:sol[oa]s?|alone|by myself|sozinh[oa]s?)(?=\s*(?:$|[.,;:!?…]))/;
const LIVE_SCOPE_RE = new RegExp(
  "^ *(?:mas |mais |anymore )?(?:" +
    [
      "(?:en|cerca de|fuera de) (?:(?:esta|este|esa|ese|la|el|las|los|un|una|mi|tu|su) )?(?:mism[ao] )?(?:ciudad|casa|pais|barrio|pueblo|departamento|apartamento|depa|edificio|zona|calle|colonia|estado|campo|residencia|piso|cuarto|habitacion|playa|rancho|centro|vecindario|provincia|region|lugar)",
      "con (?:mis?|tus?|sus?) (?:padres?|papas?|mama|madre|suegr[oa]s?|herman[oa]s?|abuel[oa]s?|ti[oa]s?|prim[oa]s?|companer[oa]s?|roommates?|familia|ex|novi[oa]|espos[oa]|pareja|marido|mujer|hij[oa]s?)",
      "con (?:el|ella|ellos)(?=\\s*(?:$|[.,;:!?…]))",
      "de (?:renta|alquiler)",
      "in (?:this|that|the|a|my) (?:same )?(?:city|house|home|apartment|flat|country|town|neighborhood|neighbourhood|state|place|building|area|street|suburbs|village|dorm|basement|room)",
      "with (?:my|his|her|their|a) (?:parents?|mom|mum|dad|mother|father|in ?laws?|brothers?|sisters?|roommates?|family|ex|grandparents?|boyfriend|girlfriend|husband|wife|partner|kids)",
      "with (?:him|her|them)",
      "(?:near|next to|downtown|abroad)",
      "(?:nest[ae]|ness[ae]|n[ao]|em|num|numa|na minha|no meu|em uma|em um) (?:mesm[ao] )?(?:cidade|casa|pais|bairro|predio|apartamento|lugar|rua|estado|interior|centro|kitnet|fazenda|sitio|regiao)",
      "com (?:(?:os|a|o|as) )?(?:meus?|minhas?) (?:pais|mae|pai|sogr[ao]s?|irma[os]?s?|irmaos?|avos?|familia|colegas?|ex|namorad[oa]|marido|esposa|mulher|filh[oa]s?)",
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
  if (LIVE_END_RE.test(matchText)) {
    if (LIVE_ALONE_RE.test(tail)) return !/\b(?:ya no|mais|anymore|seguir|keep)\b/.test(matchText);
    return LIVE_SCOPE_RE.test(tail);
  }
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
