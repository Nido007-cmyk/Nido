/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Una urgencia dicha en cuatro palabras: «creo que me rompí el brazo», «he is
 * drowning», «me perdi na mata». Tan corta, la búsqueda por significado no la
 * separa del fondo: contestaba que no tenía guía, o abría otra. «Mi bebé se está
 * poniendo azul» enseñaba la de la fiebre y «meu amigo está sangrando muito» la de
 * la RCP (medido el 2026-12-23 con 44 urgencias en los tres idiomas).
 *
 * Las marcadas mandan sobre la guía que eligió la búsqueda, porque la frase ya
 * dice lo que pasa. Las demás son un rescate: solo se miran cuando ninguna salió
 * elegida (guideAnswerRun.ts). Decide la primera que encaja; si no es de las que
 * mandan, elige la búsqueda. Si la frase pregunta qué es una cosa, ninguna: eso es
 * de la enciclopedia.
 */
import { guideForWord } from "./guideWords";
import { foldText } from "./packFacts";
import { petIsThePatient } from "../routing/petPatient";
import { OTHER_DONE_PATTERNS, SELF_DONE_PATTERNS, TOOK_EN, TOOK_ES, TOOK_PT } from "../agent/loop/crisisYaPaso";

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

/** Otra persona, como se la nombra en los tres idiomas. */
const WHO = "(?:hij[oa]s?|bebes?|nen[ea]s?|nin[oa]s?|mama|mami|madre|papa|papi|padre|espos[oa]|marido|mujer|herman[oa]|abuel(?:it)?[oa]|ti[oa]|prim[oa]|sobrin[oa]|niet[oa]|novi[oa]|pareja|amig[oa]|companer[oa]|vecin[oa]|suegr[oa]|cunad[oa]|alguien|hombre|senora?|persona|muchach[oa]|chic[oa]|ancian[oa]|son|daughter|baby|kid|child|toddler|newborn|boy|girl|mom|mum|mommy|mother|dad|daddy|father|wife|husband|brother|sister|grand(?:ma|pa|mother|father|son|daughter)|aunt|uncle|cousin|nephew|niece|friend|girlfriend|boyfriend|partner|neighbou?r|roommate|coworker|man|woman|guy|lady|person|someone|somebody|he|she|hes|shes|filh[oa]|crianca|menin[oa]|mae|pai|mulher|irma|irmao|avo|vovo|sobrinh[oa]|net[oa]|namorad[oa]|colega|vizinh[oa]|sogr[oa]|cunhad[oa]|alguem|homem|pessoa|rapaz|moca|idos[oa]|ele|ela)";
/** Esa persona y lo que le pasa, con hasta dos palabras en medio («my son is now…»), pero no una negación. */
const one = (state: string): string => `${WHO} (?:(?!(?:no|not|nao|never|nunca|t) )[a-z0-9]+ ){0,2}(?:${state})`;
/** Lo mismo con más por medio: «my friend drank too much and won't wake up». */
const far = (state: string): string => `${WHO} (?:(?!(?:no|not|nao|never|nunca|t) )[a-z0-9]+ ){0,8}(?:${state})`;
const BABY = / (?:bebes?|baby|recien nacid[oa]|newborn|recem nascid[oa]|infant) /;
const CHILD = / (?:hij[oa]s?|nin[oa]s?|nen[ea]s?|bebes?|son|daughter|kid|child|toddler|baby|newborn|boy|girl|filh[oa]|crianca|menin[oa]) /;
/**
 * Un niño dicho por su edad: «my 8 month old», «mi peque de 8 meses», «tem 3 anos».
 * No cuenta lo que lleva un dolor («hace 3 meses», «una herida de 2 semanas») ni un embarazo.
 */
const FEW = "(?:\\d{1,2}|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|one|two|three|four|five|six|seven|eight|nine|ten|eleven|um|uma|dois|duas|quatro|sete|oito|nove|dez|onze)";
const YEARS = "(?:[1-9]|1[0-2]|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|one|two|three|four|five|six|seven|eight|nine|ten|um|dois|quatro|sete|oito|nove|dez)";
const LITTLE_ONE = "(?:peques?|pequen[oa]s?|pequenit[oa]s?|pequenin[oa]s?|niet[oa]s?|net[oa]s?|sobrin[oa]s?|sobrinh[oa]s?|chiquit[oa]s?|chiquitin[oa]s?|chamac[oa]s?|cri[oa]s?|gemel[oa]s?|gemeos?|al|la|el|una|uno|um|uma)";
const LASTS = "(?! (?:con|com|de|que|sin|sem|en|em|ago|y medio con) )";
const BABY_AGE = new RegExp(` (?:${FEW} (?:month|week|day)s? olds?|(?:${LITTLE_ONE} de|tiene|tem|cumplio|fez) ${FEW} (?:mes|meses|semanas?)${LASTS}) `);
const CHILD_AGE = new RegExp(` (?:${YEARS} (?:year|yr)s? olds?|(?:${LITTLE_ONE} de|tiene|tem|cumplio|fez) ${YEARS} (?:anos?|anitos?|aninhos?)${LASTS}) `);
const PREGNANT = / (?:embaraz[a-z]*|gravid[a-z]*|pregnan[a-z]*|gestacion|gestacao) /;
/** «My dog is 3 years old», «mi coche tiene 3 años», «un año bisiesto»: esos años no son de un niño. */
const THING = "(?:perr[oa]s?|perrit[oa]s?|gat[oa]s?|gatit[oa]s?|gatinh[oa]s?|mascotas?|cachorr[oa]s?|cachorrinh[oa]s?|cao|dogs?|pupp(?:y|ies)|cats?|kittens?|pets?|coche|carro|auto|camion|moto|bici|casa|telefono|celular|cars?|trucks?|bike|house|phone|laptop|computer|computadora|computador|estufa|horno|stove|oven|fogao|forno)";
const THING_AGE = new RegExp(` (?:${THING} (?:is|s|tiene|tem|de|cumplio|fez) ${FEW} (?:years?|yrs?|months?|weeks?|days?|anos?|mes|meses|semanas?)(?: olds?)?|${FEW} (?:year|yr|month|week|day)s? old ${THING}|un ano bisiesto|um ano bissexto)(?= )`, "g");
const isBaby = (t: string): boolean => BABY.test(t) || (BABY_AGE.test(t.replace(THING_AGE, "")) && !PREGNANT.test(t));
const isChild = (t: string): boolean => CHILD.test(t) || CHILD_AGE.test(t.replace(THING_AGE, "")) || isBaby(t);

/** El niño como sujeto, y cualquier medicina (CR-6). */
const CHILD_WORD = "(?:hij[oa]s?|nin[oa]s?|nen[ea]s?|bebes?|niet[oa]s?|sobrin[oa]s?|son|daughter|kid|kids|child|toddler|baby|boy|girl|grandson|granddaughter|nephew|niece|filh[oa]s?|crianca|menin[oa]|net[oa]s?|sobrinh[oa]s?)";
const MEDS_ANY = "(?:pastillas?|medicinas?|medicamentos?|jarabe|gotas|pildoras?|pills?|meds|medicines?|medication|tablets?|gummies|remedios?|comprimidos?|xarope|antidepresivos?|calmantes?)";

/** Molestias de todos los días, y dónde: ninguna guía de NIDO habla de ellas. */
const ACHE = "(?:duelen?|dolor(?:es|cito)?|doliendo|dor(?:es)?|doi|doem|doendo|hurts?|hurting|aches?|aching|sore|pain|painful)";
const PART = "(?:cabeza|espalda|cuello|garganta|muelas?|dientes?|encias?|oidos?|orejas?|estomago|panza|barriga|abdomen|vientre|rodillas?|piernas?|brazos?|manos?|pies?|hombros?|cadera|cintura|munecas?|tobillos?|dedos?|codos?|ojos?|cuerpo|musculos?|huesos?|articulaciones|head|back|neck|throat|tooth|teeth|gums?|ears?|stomach|belly|tummy|knees?|legs?|arms?|hands?|foot|feet|shoulders?|hips?|waist|wrists?|ankles?|fingers?|toes?|elbows?|eyes?|body|muscles?|bones?|joints?|cabeca|costas|pescoco|dentes?|gengivas?|ouvidos?|joelhos?|pernas?|bracos?|maos?|pes?|ombros?|quadril|pulsos?|tornozelos?|olhos?|corpo|juntas)";
/** Con un golpe, una herida, fiebre, gas o una medicina de por medio, elige la búsqueda. */
/**
 * Signos de alarma, como los listan las guías de NIDO Esencial (RN-9): «me duele el
 * brazo izquierdo y estoy sudando frío» ya no es una molestia de todos los días, es la
 * guía del infarto. `guide`: el número de la guía; `from`: la palabra de esa guía en
 * es, en y pt, sin acentos (saidGuide.test.ts comprueba que sigue en ella); `said`:
 * cómo lo dice la gente. Con uno de estos, la frase no se toma por «sin guía».
 */
export const ALARM_SIGNS: ReadonlyArray<{ guide: string; from: readonly [string, string, string]; said?: string }> = [
  // Infarto: «dolor que se extiende al brazo (sobre todo el izquierdo)… sudor frío, náuseas, mareo».
  { guide: "14", from: ["sudor", "sweat", "suor"], said: "sud|suand|suei|sweat" },
  { guide: "14", from: ["izquierdo", "left", "esquerdo"], said: "izquierd|esquerd|left " },
  { guide: "14", from: ["mandibula", "jaw", "mandibula"], said: "quijada|jaw" },
  { guide: "14", from: ["nauseas", "nausea", "nauseas"], said: "nause|enjo|ganas de vomitar|vontade de vomitar" },
  { guide: "14", from: ["mareo", "dizziness", "tontura"], said: "mare|dizz|lightheaded|tont" },
  { guide: "14", from: ["falta de aire", "shortness of breath", "falta de ar"], said: "short of breath|me ahogo|sin aire|sem ar" },
  // Ictus: «brazo débil, habla rara, arrastra las palabras, pérdida de visión, de equilibrio».
  { guide: "15", from: ["arrastra", "slurred", "arrasta"], said: "arrastr|slurr|habla (?:rar|raro|extran|mal)|hablo (?:rar|raro|extran|mal)|(?:fala|falo|falando) (?:estranh|enrolad|mal)|enrolad|(?:can t|cant|cannot) (?:speak|talk)|no (?:puede|puedo) hablar|nao (?:consegue|consigo) falar" },
  { guide: "15", from: ["vision", "vision", "visao"], said: "no veo|no ve |nao vejo|nao ve |(?:can t|cant|cannot) see|ciego|blind|cego" },
  { guide: "15", from: ["equilibrio", "balance", "equilibrio"] },
  { guide: "29", from: ["debil", "weak", "fraco"], said: "debil|weak|fraco|fraca|flojo|floja|floppy|mole " },
  // Hipotermia y congelación: «confusión, sueño… piel blanca, entumecida».
  { guide: "19", from: ["confusion", "confusion", "confusao"], said: "confus|confund" },
  { guide: "19", from: ["somnolienta", "drowsy", "sonolenta"], said: "somnol|drows|sonol" },
  { guide: "19", from: ["entumecida", "numb", "adormecida"], said: "entumec|numb|adormec|se me (?:durmio|durmieron|duerme)|dormid[oa]s? (?:el|la|los|las|mis?|o|a|os|as|meus?|minhas?) |no (?:me |le )?(?:siento|sientes|siente|sentimos)|nao (?:sinto|sente|sentimos)|(?:can t|cant|cannot) feel" },
  { guide: "19", from: ["palida", "pale", "palida"], said: "palid|pale " },
  // Deshidratación grave: «orina escasa y oscura, boca seca, ojos hundidos, llanto sin lágrimas».
  { guide: "26", from: ["orina", "urine", "urina"], said: "orin|mead|pipi|pee |peed|urin|xixi|mij|panal|diaper|fralda" },
  { guide: "26", from: ["boca seca", "dry mouth", "boca seca"] },
  { guide: "26", from: ["ojos hundidos", "sunken eyes", "olhos afundados"], said: "hundid|sunken|afundad" },
  { guide: "26", from: ["lagrimas", "tears", "lagrimas"] },
  // Signos de alarma: «vómitos con sangre, vomita todo… no puede beber ni mamar… manchas en la piel».
  { guide: "29", from: ["vomitos", "vomiting", "vomitos"], said: "vomit|throw(?:ing)? up|threw up" },
  { guide: "29", from: ["mamar", "breastfeed", "mamar"], said: "mamar|amamant|breastfe|nurs" },
  { guide: "29", from: ["manchas", "spots", "manchas"] },
  { guide: "29", from: ["barriga dura", "hard belly", "barriga dura"], said: "(?:panza|vientre|estomago|abdomen) dur|(?:hard|rigid) (?:stomach|tummy|abdomen)" },
  // Un bebé no espera «unos días»: las guías de bebés (fiebre por edad, RCP, deshidratación) son otras.
  { guide: "29", from: ["bebes", "babies", "bebes"], said: "bebe|baby|babies|recien nacid|newborn|recem nascid|infant|lactante" },
];
const ALARM = ALARM_SIGNS.flatMap((s) => [...s.from, ...(s.said ? [s.said] : [])]).join("|");

const WITH_MORE = ALARM + "|golp|cai |cayo|caid|caer|choqu|accident|torc|romp|quebr|fractur|cort|quem|pico|mordi|sangr|hinch|entro|clav|hit |fell|fall|crash|twist|sprain|broke|cut |burn|sting|stung|bit |bitten|bleed|swell|swollen|stuck|bati |bateu|caiu|queda|pancad|queim|picou|mordeu|inch|entrou|fiebre|calentura|fever|febre|embaraz|pregnan|gravid|rigid|stiff|perr|bark|cachorr|mover|move|mexer|monox|carbon|gas |alarm|brasero|estufa|calentador|calefac|heater|stove|furnace|aquecedor|fogao|fogoes|generador|generator|gerador|humo|smoke|fumaca|emergenc|urgenc|hospital|grave|serious|doctor|medico|pastilla|pill|comprimid|ibuprofen|paracetamol|acetaminofen|acetaminophen|tylenol|aspirin|remedi|medicin|medicament|morir|morrer|die |matar|vivi|viver|live |tenemos|nos duele|todos|todas|we all|we have|everyone|temos";

const HAVE = "(?:tengo|tiene|estoy con|ando con|agarre|me dio|i have|has|i got|i ve got|i ve had|has had|estou com|esta com|tenho|tem|peguei)";
const AM = "(?:estoy|ando|me siento|estou|me sinto|i m|im|i am|i feel|feeling)";
const WHAT_TO_DO = "(?:que (?:hago|hacemos|hacer|debo hacer)|what (?:do|should) (?:i|we) do|what to do|o que (?:eu )?(?:faco|fazer|devo fazer)|e[nm] caso de|in case of)";
const DISASTERS = [
  ["esencial-terremoto", "terremoto|sismo|temblor|earthquake"],
  ["esencial-tsunami", "tsunami|maremoto"],
  ["esencial-huracanes", "huracan|ciclon|hurricane|cyclone|furacao"],
  ["esencial-tornados", "tornado"],
  ["esencial-inundaciones", "inundacion|inunda|flood|enchente|inundacao|alagamento"],
  ["esencial-incendio-forestal", "incendio (?:forestal|florestal)|wildfire|forest fire"],
  ["esencial-erupcion-volcanica", "erupcion|volcan|volcano|eruption|vulcao|erupcao"],
  ["esencial-rayos", "tormenta electrica|rayos|thunderstorm|lightning|tempestade|raios"],
  ["esencial-apagon", "apagon|se va la luz|power (?:outage|goes out|cut)|blackout|apagao|falta luz"],
] as const;

interface Said {
  /** La guía de NIDO Esencial o NIDO Niños. Vacía: ninguna habla de esto. */
  key: string;
  /** Sin guía, pero de salud: se dice, y se enseña cuándo no hay que esperar. */
  health?: true;
  /** La que toca si es un bebé, o un niño. */
  baby?: string;
  child?: string;
  /** Cómo lo dice la gente, sin acentos. */
  said: string;
  /** Con esto delante o detrás, ya no es esa urgencia. */
  not?: string;
  leads?: true;
}
/**
 * El dolor de cabeza dicho de las tres maneras, y el olor que no debería estar:
 * un olor raro en casa con dolor de cabeza es gas o monóxido hasta que se
 * demuestre lo contrario (medido el 2026-12-29: «huele raro la cocina y me
 * duele la cabeza» no avisaba de ninguno de los dos). Sin el dolor, un olor
 * raro es la comida o una batería; sin el olor, el dolor de cabeza es la
 * molestia de todos los días. El ancla es la casa o lo que calienta en ella:
 * el olor de la comida no la tiene.
 */
const HEADACHE = `(?:${ACHE} (?:[a-z]+ ){0,2}(?:cabeza|head|cabeca)|(?:cabeza|head|cabeca) (?:[a-z]+ ){0,2}${ACHE}|headache)`;
const GAS_SMELL = "(?:huele|huelen|olor|apesta|apesto) (?:[a-z]+ ){0,2}a gas|(?:smells?|smelling|stinks?) (?:[a-z]+ ){0,2}(?:like|of) gas|(?:cheir[oa]|cheira|cheirando) (?:[a-z]+ ){0,2}(?:de|a) gas";
const WEIRD_SMELL = "(?:(?:huele|huelen|oliendo|olor|smells?|smelling|cheir[oa]|cheira|cheirando|com (?:um |uma )?cheiro) (?:[a-z]+ ){0,2}(?:rar[oa]s?|extran[oa]s?|fuerte|feo|mal|weird|strange|funny|strong|bad|awful|estranh[oa]s?|forte|ruim|horrivel)|apest[a-z]*|stinks?|reeks?)";
const HEAT_SOURCE = "(?:estufa|stove|fogao|fogaos|calentador|calefon|heater|furnace|boiler|brasero|aquecedor|esquentador)";
const SMELL_PLACE = `(?:${HOME_ES}|${HOME_EN}|${HOME_PT}|${HEAT_SOURCE})`;
const BAD_SMELL = `(?:${GAS_SMELL}|${SMELL_PLACE} .{0,40}(?:${WEIRD_SMELL})|(?:${WEIRD_SMELL}) .{0,40}${SMELL_PLACE})`;

/** Decide la primera que encaja. */
const SAID: readonly Said[] = [
  // ── Auditoría 2026-12-31 (EM-2): el derrame, la alergia, el parto y el bebé, dichos como se dicen. ──
  { key: "esencial-ictus", leads: true, said: "arrastra(?:ndo)? (?:las|sus) palabras|(?:se le|me) (?:traba|enreda|esta trabando|esta enredando) la lengua|slurr(?:ing|ed|s) (?:(?:his|her|their|my|the) )?(?:words?|speech)|speech is slurred|(?:fala|voz) (?:toda )?enrolad|enrolando a fala|(?:ya )?no (?:puede|puedo|logra) (?:levantar|mover) (?:un|el|medio) (?:brazo|lado|cuerpo)(?! del?)|no siente (?:un|medio) (?:brazo|lado|cuerpo)|(?:can t|cant|cannot) (?:lift|raise|move) (?:(?:one|his|her|my) )?(?:arm|side)|nao (?:consegue|consigo|pode) (?:levantar|mexer|mover) (?:um|o|metade do) (?:braco|lado|corpo)|(?:de repente|de golpe|derrepente|suddenly|de repente eu) .{0,24}(?:no (?:veo|ve)|(?:can t|cant|cannot|stopped) (?:see|seeing)|nao (?:vejo|ve)) .{0,20}(?:ojo|eye|olho)|(?:perdi|perdio) (?:de repente )?la vista (?:de|en) un ojo|lost (?:vision|sight) in one eye", not: "borrach|tomad|cerveza|drunk|beer|bebad|dentista|dentist|anestes|golp|cai |cayo|caid|fell|fall|hit |caiu|fractur|roto|rota|broke|yeso|cast |cirugi|surgery|pesas|gym|gimnas|academia|hombro|shoulder|ombro|vacun|vaccine|desde nin|since birth|de nacimiento" },
  { key: "esencial-alergia-grave-anafilaxia", leads: true, said: "(?:hincha[a-z]*|hinchad[a-z]*|swell[a-z]*|swollen|inch(?:a|ou|ando|aram|ad)[a-z]*|cerrando|cerro|cierra|closing|fechando|fechou) (?:[a-z]+ ){0,4}(?:labios?|lengua|garganta|lips?|tongue|throat|lingua|cara|face|rosto) .{0,50}(?:com(?:er|io|i|iendo|eu) |eat(?:ing|en)? |ate |mani|cacahuate|nuez|nueces|almendra|marisco|camaron|peanut|nuts? |shellfish|shrimp|amendoim|castanha|camarao|pic(?:o|ou|adura|ada) |abeja|avispa|bee|wasp|sting|stung|abelha|vespa|medicin|pastilla|antibiotic|penicilin|penicillin|remedio)|(?:labios?|lengua|garganta|lips?|tongue|throat|lingua) (?:[a-z]+ ){0,4}(?:hinch|swell|swollen|inch(?:a|ou|ando|ad)|cerr|clos|fech)[a-z]* .{0,50}(?:com(?:er|io|i|iendo|eu) |eat|ate |mani|cacahuate|marisco|camaron|peanut|shrimp|amendoim|camarao|pic(?:o|ou|adura|ada) |abeja|avispa|bee|wasp|sting|abelha|vespa|medicin|pastilla|remedio)|(?:pico|picaron|picadura|abeja|avispa|bee|wasp|sting|stung|picou|abelha|vespa|mani|cacahuate|marisco|camaron|peanut|shrimp|amendoim|camarao) .{0,50}(?:no (?:puede|puedo) tragar|(?:can t|cant|cannot) swallow|nao (?:consegue|consigo) engolir|(?:garganta|throat) .{0,16}(?:cierra|cerrando|closing|fechando|hinch|swell|inchand)|(?:hinch|swell|swollen|inch)[a-z]* .{0,16}(?:garganta|lengua|labios?|throat|tongue|lips?|lingua))", not: "labial|lipstick|batom|bes|kiss|beij" },
  { key: "esencial-parto-de-emergencia", leads: true, said: "contracciones (?:cada|seguidas|muy seguidas|fuertes)(?! (?:mes|semana))|contractions (?:are |every |come )?(?:[a-z]+ ){0,2}(?:\\d{1,2}|one|two|three|four|five) (?:min|minutes?)|contractions are (?:close|getting closer|strong)|contracoes (?:de|a cada|cada|seguidas|fortes)", not: "musc|braxton|economi" },
  { key: "ninos-cuando-ir-a-urgencias", leads: true, said: "(?:sacudi|sacudio|sacudieron|zarandee|zarandeo|sacudiu|chacoalhei|chacoalhou) (?:muy fuerte |fuerte |sin querer )?(?:a |o |a mi |a la |a el )?(?:al|mi|el|la|o|a|meu|minha) (?:bebe|bebito|bebita|recien nacid[oa]|nenem|recem nascid[oa])|(?:shook|shaken) (?:(?:my|the|her|his|our) )?(?:baby|newborn|infant)", not: "panal|manta|ropa|juguete|blanket|clothes|toy|maraca|sonaj|rattle" },
  { key: "ninos-deshidratacion", leads: true, said: "(?:bebe|bebito|bebita|recien nacid[oa]|baby|newborn|infant|nenem|recem nascid[oa]) .{0,24}(?:no (?:moja|ha mojado|mojo|orina|ha orinado|hace pipi|ha hecho pipi)|(?:hasn t|hasnt|not|isn t|isnt) (?:[a-z]+ ){0,3}(?:wet|peed|peeing|urinated)|nao (?:molha|molhou|faz xixi|fez xixi|urina|urinou))" },
  { key: "esencial-como-actuar-en-una-emergencia", leads: true, said: "(?:mi|un|el|la|meu|minha) (?:hij[oa]|herman[oa]|espos[oa]|marido|mujer|pareja|novi[oa]|papa|mama|padre|madre|amig[oa]|prim[oa]|ti[oa]|vecin[oa]|sobrin[oa]|filh[oa]|irmao|irma|pai|mae) (?:se (?:acaba de )?(?:colgo|ahorco|colgar|ahorcar)|se enforcou)(?! (?:de|del|la|el|una?|en|n[ao]) (?!cuarto|casa|bano|garaje|patio|habitacion|quarto|banheiro))|my (?:son|daughter|brother|sister|husband|wife|boyfriend|girlfriend|dad|mom|friend|cousin|uncle|aunt) (?:just )?hanged (?:himself|herself|themself)", not: "telefon|celular|phone|llamada|videollamada|juego|game|medalla|mochila|compu|pantalla|internet|hace (?:\\w+ )?anos|years ago|ha anos" },
  { key: "esencial-signos-de-alarma", leads: true, said: "(?:bebe|baby) .{0,30}(?:no|not|dejo|stopped|parou) .{0,14}(?:muev|mueve|movi|moving|move|mex)[a-z]* .{0,24}(?:panza|vientre|barriga|embaraz|belly|womb|pregnan|gravid)|(?:embarazad|pregnan|gravid)[a-z]* .{0,40}(?:sangr|bleed)|(?:sangr|bleed)[a-z]* .{0,40}(?:embaraz|pregnan|gravid)" },
  { key: "esencial-rcp-adultos", child: "esencial-rcp-ninos-y-bebes", leads: true, said: "(?:no|ya no) respira(?! (?:bien|mejor))|no esta respirando|(?:dejo|paro) de respirar|(?:not|isnt|isn t|stopped) breathing(?! (?:well|right))|nao (?:esta )?respira(?:ndo)?(?! (?:bem|direito))|parou de respirar", not: "naci|born|nasceu|parto|birth|atragant|chok|engasg|heimlich|trago|swallowed|engoliu|agua|water|ahog|afog|drown|piscina|alberca|pool" },
  // ── Auditoría 2026-12-29 (CR-5, CR-6): urgencias dichas como se dicen, que no llegaban a su guía. ──
  // El opiáceo y quien no despierta: la guía de RCP, que es la que trae la naloxona.
  { key: "esencial-rcp-adultos", child: "esencial-rcp-ninos-y-bebes", leads: true, said: "(?:fentanil[oa]?|fentanyl|heroina?|heroin|morfina|morphine|oxicodona|oxycodone|oxy|percocet|metadona|methadone|opioides?|opioids?|opiaceos?|drogas?|drugs) .{0,50}(?:no (?:se )?(?:despierta|responde|reacciona)|(?:won t|wont|not|isn t|isnt|can t) (?:wake|waking|respond|responding|breathing)|unconscious|unresponsive|nao (?:acorda|responde|reage)|azul|blue|rox[oa])", not: "serie|pelicula|movie|noticia|news" },
  { key: "esencial-como-actuar-en-una-emergencia", leads: true, said: "no (?:se )?despierta .{0,24}(?:ronca|roncando|ronquido|respira raro|babea)|(?:won t|wont|not) (?:wake up|waking up) .{0,24}(?:snor|gurgl)|nao acorda .{0,24}(?:ronca|roncando)", not: "alarma|alarm|despertador|escuela|school|trabajo|work" },
  { key: "esencial-hemorragias-graves", leads: true, said: [
    "me (?:estoy )?desangr[a-z]*|(?:no (?:para|deja|paro|puedo parar) (?:de )?(?:sangrar|la (?:sangre|hemorragia)|el sangrado)|sangra sin parar|(?:bleeding|blood) (?:won t|wont|doesn t|doesnt|will not) stop|(?:it|he|she|cut|wound) (?:won t|wont|doesn t|doesnt|will not) stop bleeding|(?:can t|cant|cannot) stop the (?:bleeding|blood)|nao para de sangrar|nao consigo parar (?:o sangramento|de sangrar))",
    "(?:me|nos) (?:dispararon|balearon|apunalaron|acuchillaron|dieron (?:un|unos) (?:tiros?|balazos?|navajazos?)|metieron (?:un|unos) (?:tiros?|balazos?))|(?:i|we) (?:just )?(?:got|was|were|ve been|have been|been) (?:just )?(?:shot|stabbed)(?! (?:in (?:spain|mexico)|for|down|with a camera))|someone (?:just )?(?:shot|stabbed) me|(?:eu )?levei (?:um |uma |uns )?(?:tiros?|facadas?)|me (?:balearam|esfaquearam|deram um tiro)",
  ].join("|"), not: "cort|cut|nariz|nose|encia|gum|gengiva|dient|tooth|teeth|dente|regla|period|menstru|vagin|embaraz|pregnan|gravid|orin|urin|xixi|vacun|vaccine|covid|flu |photo|foto|pelicula|movie|juego|game|precio|price|dinero|money|notificacion|notification" },
  { key: "esencial-dolor-de-pecho-infarto", leads: true, said: "(?:me (?:esta dando|dio|esta dando como)|(?:creo que|parece que) (?:me (?:esta dando|dio)|estoy teniendo|tengo|es)|estoy teniendo|(?:i think |maybe )?(?:i m|im|i am|i ve|i might be) (?:having|had)|(?:acho que )?estou (?:tendo|com|sofrendo)|acho que (?:e|tive)) (?:como |maybe )?(?:un |a |um |el )?(?:infarto|ataque (?:al corazon|cardiaco|do coracao)|heart attack)|(?:acho que )?estou infartando", not: "casi|almost|quase|precio|price|susto|cuenta|bill|risa|gol |partido|jaja|haha|cuando vi|when i saw|kkk|factura|renta|rent |conta |preco" },
  // El azúcar con su cifra (mg/dL) y la insulina de más.
  { key: "esencial-bajada-de-azucar-diabetes", leads: true, said: "(?:azucar|glucosa|glucemia|blood sugar|sugar|glucose|acucar|glicose|glicemia) (?:(?!no |not |nao )[a-z]+ ){0,4}(?:[1-6]\\d) (?!gram|calor|peso|por|percent|an[oi]s|years|dolar|dollar|g |kg|cucharad|spoon|cup|taza)", not: "receta|recipe|receita|taza|pastel|cake|bolo|galleta|cookie|refresco|soda|precio|price|compr" },
  { key: "esencial-bajada-de-azucar-diabetes", leads: true, said: "(?:(?:demasiada|mucha|doble(?: dosis)? de|dos veces la|too much|a double dose of|double the|extra|twice (?:my|the)|muita|demasiada) (?:[a-z]+ ){0,2}insulina?|insulina? (?:de mas|demais|dos veces|doble|twice|duas vezes)|sobredosis de insulina|insulin overdose|overdose de insulina)", not: "precio|price|cost|resistenc|resistanc|que pasa si|what happens if" },
  // Las medicinas de otra persona en manos de un niño: no hace falta cantidad.
  { key: "esencial-intoxicaciones-y-monoxido", leads: true, said: `${CHILD_WORD} (?:(?!(?:no|not|nao|never|nunca|t) )[a-z]+ ){0,3}(?:tomo|tomado|trago|tragado|comio|comido|bebio|agarro|ate|eaten|drank|took|swallowed|got into|tomou|engoliu|comeu|bebeu|pegou) (?:[a-z]+ ){0,2}(?:mis|mi|mio|my|mine|meus|meu|minhas|minha|(?:(?:his |her |their |our )?(?:grandma|grandpa|granny|nana|grandmother|grandfather|mommy|mom|dad|daddy)) ?s) (?:[a-z]+ ){0,2}${MEDS_ANY}` },
  { key: "esencial-intoxicaciones-y-monoxido", leads: true, said: `${CHILD_WORD} (?:(?!(?:no|not|nao|never|nunca|t) )[a-z]+ ){0,3}(?:tomo|trago|comio|bebio|ate|drank|took|swallowed|tomou|engoliu|comeu|bebeu) (?:[a-z]+ ){0,2}${MEDS_ANY} (?:de |do |da |del |of )(?:la |el |mi |su |the |my |o |a )?(?:abuel[oa]|mama|papa|espos[oa]|perr[oa]|adulto|vov[oo]|avo|mae|pai|marido|cachorro|grandma|grandpa)` },
  // Setas y plantas del campo: la del plato no es esto.
  { key: "esencial-intoxicaciones-y-monoxido", leads: true, said: `${CHILD_WORD} (?:se )?(?:comio|ate|has eaten|comeu|trago|swallowed|engoliu|mastico|chewed) (?:[a-z]+ ){0,3}(?:hongos?|setas?|mushrooms?|cogumelos?|bayas?|berries|semillas?|sementes?|plantas?|plants?|hojas?|folhas?)(?: (?:de(?:l| la| el)?|from|in|on|do|da|silvestres?|venenos[oa]s?|raras?|rar[oa]s?|wild|poisonous|unknown|desconocid[oa]s?) .*)? $`, not: "pizza|sopa|soup|ensalada|salad|salada|cena|dinner|jantar|comida|quesadilla|lechuga|espinaca|girasol|sunflower|girassol|blueberr|strawberr|raspberr|chia|calabaza|pumpkin" },
  { key: "esencial-quemaduras", leads: true, said: "(?:queme|quemo|quemado|quemaron|burned|burnt|scalded|queimei|queimou|queimado|cayo|callo|spilled|derramo|tiro|derramei|caiu) (?:[a-z]+ ){0,7}(?:(?:aceite|oleo) (?:muy |bien )?(?:hirviendo|hirviente|caliente|fervendo|quente)|(?:boiling|hot|scalding) (?:hot )?(?:oil|grease))", not: `en el piso|on the floor|no chao|en la ropa|on my shirt|comida|arroz|food|rice|toast|cd |dvd|${HOME_ES}|${HOME_EN}|${HOME_PT}` },
  { key: "esencial-quemaduras", child: "ninos-quemaduras", leads: true, said: "(?:queme|quemo|quemado|quemaron|burned|burnt|scalded|queimei|queimou|queimado|cayo|callo|spilled|derramo|tiro|derramei|caiu) (?:[a-z]+ ){0,7}(?:(?:agua|sopa|cafe|te) (?:muy |bien )?(?:hirviendo|hirviente|caliente|fervendo|quente)|(?:boiling|hot|scalding) (?:hot )?(?:water|soup|coffee|tea)|(?:con|with|com) (?:la |el |una |the |a |o )?(?:plancha|estufa|fuego|flama|llama|gasolina|acido|iron|stove|fire|flame|acid|ferro|fogao|fogo|chama))", not: `en el piso|on the floor|no chao|en la ropa|on my shirt|comida|arroz|food|rice|toast|cd |dvd|${HOME_ES}|${HOME_EN}|${HOME_PT}` },
  { key: "esencial-nariz-ojos-dientes-oidos", leads: true, said: "(?:acido|acid|cloro|lejia|bleach|sosa caustica|soda caustica|lye|cal|cemento|cement|drano|destapacanos|amoniaco|ammonia|gasolina|gasoline|agua sanitaria) .{0,24}(?:ojos?|eyes?|olhos?) " },
  { key: "esencial-accidente-de-trafico", leads: true, said: "(?:me|lo|la|nos|le) (?:atropello|atropellaron|arrollo|arrollaron)|(?:se |fue |fui )(?:atropellad[oa])|(?:got|was|been|just) (?:hit|run over|struck) by (?:a |the )?(?:car|truck|bus|motorcycle|van|suv)|(?:car|truck|bus|van) (?:just )?(?:hit|ran over) (?:me|him|her|my)|fui atropelad[oa]|(?:me|foi) atropel(?:ou|aram|ad[oa])", not: "trabajo|work|emociones|sentimientos" },
  { key: "esencial-atragantamiento", said: "atragant|heimlich|(?:is|am|are) choking|engasgad[oa]|(?:se |esta )engasg|" + one("engasg(?:ou|ando) ") + "|no (?:puede|puedo|logra) (?:ni )?toser|(?:cannot|cant|can t|can not) (?:even )?cough|nao (?:consegue|consigo|pode) (?:nem )?tossir|(?:trago|tragado|swallowed|engoliu) .{0,40}(?:respir|breath)" },
  { key: "esencial-atragantamiento", leads: true, said: one("(?:se (?:esta )?)?asfixi(?:a|ando|o) |suffocating|sufocando") + "|ahog(?:a|ando|o) con (?:un|una|el|la|su|algo|comida|pan|carne) |(?:stuck|atorad[oa]|atascad[oa]|trabad[oa]|atravesad[oa]|pres[oa]|entalad[oa]) (?:[a-z]+ ){0,2}(?:garganta|throat)|(?:algo|something|alguma coisa|hueso|bone|osso|moneda|coin|moeda|juguete|toy|brinquedo) .{0,24}(?:garganta|throat|boca|mouth) .{0,24}(?:respir|breath)", not: "humo|gas|smoke|fumaca|deud|debt|trabaj|trabalh|work" },
  // Morado o azul comiendo: es la comida la que no deja pasar el aire, aunque no se nombre el atragantamiento (2026-12-29).
  { key: "esencial-atragantamiento", leads: true, said: "(?:se )?(?:puso|poniendo|pusieron|ficou|ficando|turned|turning|went) (?:[a-z]+ ){0,2}(?:morad[oa]s?|azul|azulad[oa]s?|rox[oa]s?|blue|purple|purpura) (?:[a-z]+ ){0,3}(?:comiendo|comendo|eating|cenando|jantando|almorzando|almocando|desayunando)|(?:comiendo|comendo|eating) (?:[a-z]+ ){0,3}(?:se )?(?:puso|poniendo|ficou|ficando|turned|turning) (?:[a-z]+ ){0,2}(?:morad[oa]s?|azul|azulad[oa]s?|rox[oa]s?|blue|purple|purpura)" },
  { key: "esencial-ahogamiento", leads: true, said: "ahogando en (?:el|la|un|una) (?:agua|mar|rio|playa|alberca|piscina|lago|tina)|(?:is|are|am) drowning|afogando|se afogou", not: "debt|work|emails?|homework|paperwork|bills|divid|trabalh|magoa|sorrow" },
  { key: "esencial-intoxicaciones-y-monoxido", leads: true, said: `(?:trago|tomo|bebio|comio|trague|tome|bebi|acab[oa] de (?:tomar|tragar|beber|comer)(?:me|se)?|h[ea] (?:tomado|tragado|bebido)) (?:\\p{L}+ ){0,2}${TOXIC_ES}|(?:swallowed|drank|ate) (?:\\p{L}+ ){0,2}${TOXIC_EN}|took (?:\\p{L}+ )?(?:too many|a lot of|a bunch of) (?:pills|tablets|medicines?)|(?:engoliu|bebeu|tomou|comeu|engoli|bebi|tomei|acab(?:ei|ou) de (?:tomar|beber|engolir)) (?:\\p{L}+ ){0,2}${TOXIC_PT}` },
  { key: "esencial-intoxicaciones-y-monoxido", leads: true, said: "(?:se trago|swallowed|engoliu) (?:[a-z]+ ){0,3}(?:pastillas?|pills?|tablets?|comprimidos?|medicin[a-z]*|medicament[a-z]*|remedios?|pilas?|baterias?|batter(?:y|ies)|iman(?:es)?|magnets?|imas?) " },
  { key: "esencial-intoxicaciones-y-monoxido", leads: true, said: "(?:respir|inhal|aspir|breathed in|breathing in)[a-z]* (?:[a-z]+ ){0,2}(?:gas|humo|smoke|fumes|fumaca|vapor(?:es)?|cloro|bleach|chemicals?|quimicos?) " },
  // El olor raro en casa y el dolor de cabeza juntos: nadie ha respirado nada que sepa nombrar, y es como se cuenta el gas y el monóxido (2026-12-29).
  { key: "esencial-intoxicaciones-y-monoxido", leads: true, said: `(?:${BAD_SMELL}) .{0,60}(?:${HEADACHE})|(?:${HEADACHE}) .{0,60}(?:${BAD_SMELL})` },
  { key: "esencial-nariz-ojos-dientes-oidos", said: "(?:cloro|lejia|bleach|jabon|soap|sabao|acido|acid|quimic[a-z]*|chemicals?|cal|cemento|cement|gasolina|gasoline|detergente?|agua sanitaria|spray|pimienta|pepper|chile|arena|sand|vidrio|glass) .{0,16}(?:ojos?|eyes?|olhos?) " },
  { key: "esencial-intoxicaciones-y-monoxido", said: "intoxic|envenen|sobredosis|poisoned|overdosed?" },
  // Quien no puede respirar tras una picadura o una comida necesita la adrenalina, no la postura del asma.
  { key: "esencial-alergia-grave-anafilaxia", leads: true, said: "(?:picadura|pico|abeja|avispa|alergi|hinch|cacahuate|mani|nueces|mariscos|camaron|bee|wasp|sting|stung|allerg|swell|swollen|peanut|shellfish|abelha|vespa|picou|picada|inchad|inchand|amendoim|camarao)[a-z]* .{0,50}(?:no (?:puede|puedo) respirar|cuesta respirar|falta (?:el |de )?ar|can(?:t| t|not) breathe|(?:trouble|difficulty) breathing|nao consegue respirar|dificuldade)|(?:picadura|pico|picou|sting|stung|bee|wasp|abeja|avispa|abelha|vespa) .{0,40}(?:hinch|swell|swollen|inch)[a-z]* .{0,16}(?:cara|labios|lengua|garganta|face|lips|tongue|throat|rosto|lingua)|(?:picadura|pico|picou|sting|stung|bee|wasp|abeja|avispa|abelha|vespa) .{0,40}(?:cara|labios|lengua|garganta|face|lips|tongue|throat|rosto|lingua) .{0,16}(?:hinch|swell|swollen|inch)" },
  { key: "esencial-dolor-de-pecho-infarto", leads: true, said: "(?:duelen?|dolor|doliendo|opresion|presion|aprieta|pain|pressure|tightness|dor|doi|doem|doendo|aperto|pressao) (?:[a-z]+ ){0,4}(?:pecho|chest|peito) |(?:pecho|chest|peito) (?:[a-z]+ ){0,5}(?:pain|pressure|tightness|tight|hurts?|hurting|aches?|aching|duelen?|aprieta|apretado|doi|doem|doendo|apertado) |" + far("infarto|ataque (?:al corazon|cardiaco)|heart attack"), not: "amamant|breastfe|lactan|dar (?:el )?pecho" },
  // La guía del infarto: «dolor que se extiende al brazo (sobre todo el izquierdo)… sudor frío, náuseas, mareo» (RN-9).
  // Manda sobre la búsqueda («nauseous» traía la de la diarrea), y una herida o una vacuna en ese brazo siguen su camino.
  { key: "esencial-dolor-de-pecho-infarto", leads: true, said: "(?:brazo izquierdo|left arm|braco esquerdo) .{0,50}(?:sud|suand|suor|sweat|nause|enjo|mare|dizz|tontur|falta de a|short(?:ness)? of breath)|(?:sud|suand|suor|sweat|nause|enjo|mare|dizz|tontur)[a-z]* .{0,50}(?:brazo izquierdo|left arm|braco esquerdo)", not: "golp|cai |cayo|caid|fell|fall|caiu|queda|cort|cut |quem|burn|queim|mord|bit |bitten|pic[ao]|sting|stung|vacun|vaccin|vacina|flu shot|inyec|inject|injec|fractur|romp|broke|quebr|sangr|bleed" },
  { key: "esencial-rayos", leads: true, said: "(?:struck|hit) by lightning|(?:cayo|alcanzo|pego|partio) (?:un |el )?rayo |raio (?:atingiu|caiu)|atingid[oa] por (?:um )?raio" },
  { key: "esencial-golpe-en-la-cabeza-y-columna", leads: true, said: "(?:cayo|cae|caer|caido|fell(?! (?:out|in love|asleep|behind|for))|fallen|caiu|cair) .{0,34}(?:no (?:se )?(?:puede|logra|pudo) (?:levantar|parar|mover)|(?:can t|cant|cannot|unable to|couldn t) (?:get up|stand|move)|nao (?:consegue|pode|conseguiu) (?:se )?(?:levantar|mexer))", not: "phone|telefon|celular|computa|laptop|screen|pantalla|file|archivo" },
  { key: "esencial-fracturas-y-esguinces", leads: true, said: `(?:cayo|cai|caido|fell|caiu) (?:[a-z]+ ){0,7}(?:${LIMB_ES}|${LIMB_EN}|${LIMB_PT}) `, not: "nariz|nose|cabeza|head|cabeca|raspon|scrape|arranh" },
  { key: "esencial-asma-y-dificultad-para-respirar", leads: true, said: "cuesta (?:mucho |trabajo |mucho trabajo )?respirar|(?:no|apenas|casi no) (?:puede|puedo) respirar|(?:le|me) (?:esta )?falta(?:ndo)? (?:el |la )?(?:aire|respiracion)|no (?:le|me) entra (?:el )?aire|dificultad (?:para|al) respirar|no respira bien|(?:trouble|difficulty|problems?|hard time) breathing|struggling to breathe|short(?:ness)? of breath|(?:can t|cant|cannot|can barely|can hardly) breathe|dificuldade (?:para|de|em|pra) respirar|(?:nao|mal) consig?[a-z]* respirar|(?:nao|mal) consegue respirar|falta de ar|nao respira (?:bem|direito)", not: "nariz|nose|humo|smoke|fumaca|gas|mascarilla|mask|mascara|acondicionado|condicionado" },
  { key: "esencial-signos-de-alarma", leads: true, said: "(?:vomit|escup|tosi|tose|tos|cough|spitting|throwing up|cuspi|tossi)[a-z]* (?:[a-z]+ ){0,2}(?:sangre|blood|sangue)|(?:labios|lips|cara|face|rosto) (?:[a-z]+ ){0,2}(?:azul|morad|blue|purple|rox)[a-z]*|(?:blue|purple) lips", not: "pint|paint|labial|lipstick|batom|maquill|makeup|maquiag|golp|puno|hit|punch|fight|pelea|soco|briga|moreton|bruis" },
  { key: "esencial-signos-de-alarma", child: "ninos-cuando-ir-a-urgencias", leads: true, said: "duele (?:mucho|muchisimo|horrible) (?:el estomago|la panza|la barriga|el abdomen|el vientre)|(?:very bad|really bad|severe|terrible|horrible|awful|unbearable) (?:stomach|belly|tummy|abdominal) ?(?:ache|pain)|(?:muita|forte|horrivel) dor (?:de|na) barriga|dor (?:muito )?forte na barriga|dolor (?:muy )?(?:fuerte|horrible|insoportable) (?:de|en) (?:el |la )?(?:estomago|panza|barriga|abdomen)" },
  { key: "esencial-signos-de-alarma", leads: true, said: "(?:peor dolor|worst headache|pior dor) (?:de cabe[a-z]+|of|ever)|(?:dolor de cabeza|headache|dor de cabeca|cabeza|cabeca|head) .{0,30}(?:borros|blurr|embacad|turv|de repente|sudden|repentin|subit|muy fuerte|insoportable|unbearable|muito forte|insuportavel)|(?:severe|sudden|terrible|unbearable) headache|(?:veo|vejo) (?:borros|doble|duplo|embacad|turv)|(?:blurred|blurry|double) vision|(?:presion|pressao|blood pressure) (?:[a-z]+ ){0,2}(?:muy alta|altisima|very high|too high|really high|muito alta)" },
  { key: "esencial-como-actuar-en-una-emergencia", baby: "esencial-rcp-ninos-y-bebes", leads: true, said: one("(?:poniendo|puso|turning|turned|ficando|ficou) (?:todo |toda |all )?(?:azul|morad[oa]|blue|purple|rox[oa])"), not: "pelo|cabello|hair|cabelo|ojos|eyes|olhos|orin|urin|pee|xixi|pantalla|screen|tela|camis|vestid|shirt|dress" },
  { key: "esencial-shock-y-desmayos", said: "desmay|faint(?:ed|ing)?|pass(?:ed)? out|desmai" },
  { key: "esencial-como-actuar-en-una-emergencia", leads: true, said: [
    "(?<!(?:no|nao) )(?:esta|estan|quedo|ficou|sigue|encontre|encontramos) (?:[a-z]+ ){0,3}(?:inconsciente|desplomad[oa])|(?:perdio|pierde) el conocimiento|se desplomo",
    far("no (?:me |nos )?(?:reacciona|vuelve en si|(?:se )?despierta)|nao (?:reage|acorda)|unconscious|unresponsive|(?:not|isn t|isnt) waking up|(?:won t|wont|will not) wake up"),
    one("no se mueve(?! (?:de|del|en|mucho|bien))|nao se mexe(?! (?:de|do|da|em|muito))|collapsed|(?:not|isn t|isnt) moving(?! (?:to|in|on|out|back|much))"),
    "(?:suelo|piso|tirad[oa]|chao|floor|ground) .{0,30}(?:no (?:me )?(?:contesta|responde)|nao (?:me )?responde|(?:doesn t|doesnt|not|isn t|won t|wont) (?:answer|respond)[a-z]*)",
    "(?:no puedo|nao consigo) (?:despertar|acordar) (?:a mi|a mis|meu|minha|ele|ela)|(?:can t|cant|cannot) wake (?:my|him|her)",
  ].join("|"), not: "escuela|colegio|school|work|trabaj|trabalh|clase|class|temprano|early|cedo|on time|a tiempo|noche|night|noite|alarm|reloj|clock|watch|relogio|laugh|risa|rir" },
  { key: "esencial-parto-de-emergencia", leads: true, said: "(?:esta|estoy|estou) (?:[a-z]+ )?(?:dando a luz|pariendo|parindo)|rompio (?:la )?fuente(?! de )|(?:esta|estoy|entro|entrou|estou) (?:en|em) (?:trabajo|labor|trabalho) de parto|(?:bebe|nino) (?:ya )?(?:viene ya|ya viene|esta naciendo|esta saliendo)|ya viene (?:el|mi) bebe|giving birth|(?:is|m|am|s|went) (?:in|into) labou?r(?! (?:law|relations|unions?|day))|water (?:just )?broke|baby (?:is|s) (?:coming out|being born|coming (?:now|right now|$))|bolsa (?:[a-z]+ )?(?:estourou|rompeu)|bebe (?:ja )?(?:esta )?nascendo", not: "parque|plaza|jardin" },
  { key: "esencial-nariz-ojos-dientes-oidos", leads: true, said: "sangr[a-z]* (?:[a-z]+ ){0,3}nariz|nariz (?:[a-z]+ ){0,2}sangr|nose ?bleeds?|nose (?:is |s |won t stop |wont stop )?bleeding|bleeding (?:from|through) (?:the|his|her|my) nose", not: "golpe|cabeza|cayo|head|fell|hit|bateu|caiu|cabeca" },
  { key: "esencial-hemorragias-graves", leads: true, said: [
    one("(?:sangra|sangrando|bleeding|desangra[a-z]*) "),
    "(?:sangra(?:ndo)?|bleeding) (?:mucho|muchisimo|demasiado|muito|demais|a lot|so much)|(?:pierde|pierdo|perdiendo|losing|perdendo|perdeu) (?:mucha|demasiada|a lot of|too much|so much|muito) (?:sangre|blood|sangue)|se (?:esta )?desangra|bleeding (?:out|to death|heavily|badly)",
    "le dispararon|balazo|balead[oa]|apunal|acuchill|herida de bala|gunshot wound|" + one("(?:got|was|been|is) (?:shot|stabbed)(?! (?:in (?:spain|mexico)|for|with a camera))") + "|levou (?:um |uma )?(?:tiro|facada)|esfaque|atiraram (?:n[oa]|em)",
  ].join("|"), not: "nariz|nose|encia|gum|gengiva|dient|tooth|teeth|dente|oid|ear|ouvid|embaraz|pregnan|gravid|regla|period|menstru|orin|pee|urin|xixi|hec|stool|poop|fezes|vagin|cort|cut|ojo|eye|olho|ombligo|umbil|pelicula|movie|filme|juego|game|vacun|vaccine|dinero|money|dinheiro|voy a (?:pegar|dar|meter)|(?:pegarme|darme|meterme) un|me quiero (?:pegar|dar)" },
  { key: "esencial-heridas-y-cortes", leads: true, said: `(?:se corto|me corte|se corte|se cortou|cortou|cortei|cut (?:his|her|my|their)) (?:[a-z]+ ){0,3}${LIMB_ES}|(?:cortou|cortei) (?:[a-z]+ ){0,2}${LIMB_PT}|cut (?:his|her|my|their) (?:[a-z]+ )?${LIMB_EN} `, not: "sangr|bleed|arms|wrists?|thighs?|brazos|munecas?|muslos|bracos|pulsos?|coxas|venas|veins|veias" },
  { key: "esencial-quemaduras", child: "ninos-quemaduras", said: "(?:me|se) (?:queme|quemo|queimei|queimou) |(?:got|was|been) burned |burned (?:my|his|her|their) |queimei (?:a|o|minha|meu) ", not: `sol |sun|playa|praia|comida|arroz|food|rice|toast|calor|humo|gasolina|foco|bombilla|fusible|lampada|bridge|cd |dvd|disco|${HOME_ES}|${HOME_EN}|${HOME_PT}` },
  { key: "esencial-ictus", leads: true, said: "(?:dando|dio|tuvo|tiene|teniendo|sufrio|tendo|teve|deu|sofreu) (?:como )?(?:un |um |una )?(?:derrame|ictus|embolia|avc|acv)(?! pleural)|derrame cerebral|(?:having|had|has|have) a (?:mini )?stroke(?! of)|(?:cara|boca) (?:[a-z]+ )?(?:chueca|torcida|caida)|face (?:is )?droop|(?:rosto|boca) (?:[a-z]+ )?tort[oa]" },
  { key: "esencial-convulsiones", leads: true, said: one("(?:(?:having|had|has|have|tuvo|tiene|teve|tem|tendo|teniendo) )?(?:a |an |una? |uma )?(?:convuls[a-z]*|seizures?|epileptic fit|(?:ataque|crise) (?:de )?epilep[a-z]*)"), not: "fiebre|fever|febre|febril" },
  { key: "esencial-golpe-de-calor", leads: true, said: one("(?:un |una )?(?:golpe de calor|insolacion|insolad[oa]|heat ?stroke|heat exhaustion|insolacao)") },
  { key: "esencial-bajada-de-azucar-diabetes", leads: true, said: "diabetic[oa]? .{0,40}(?:tembl|sud|mare|desmay|confund|debil|shak|sweat|dizz|confus|weak|faint|passed|trem|suand|tont|frac|desmai)|hipoglucemi|hipoglicemi|hypoglycemi|(?:azucar|glucosa) (?:muy )?baja |se (?:le|me) bajo (?:el |la )?(?:azucar|glucosa)|low blood sugar|blood sugar (?:is )?(?:very |too )?(?:low|dropped)|acucar (?:muito )?baixo |baixa de acucar" },
  { key: "esencial-shock-y-desmayos", leads: true, said: one("(?:en (?:estado de )?shock|in(?:to)? shock|em (?:estado de )?choque) $") },
  { key: "esencial-signos-de-alarma", child: "ninos-cuando-ir-a-urgencias", leads: true, said: one("(?:esta|is|s|se siente|looks|feels) (?:muy|super|gravemente|really|very|so|extremely|muito) (?:enferm[oa]|sick|ill|doente) (?!(?:of|de|and tired) )") },
  { key: "ninos-cuando-ir-a-urgencias", leads: true, said: "(?:bebe|baby|newborn|recien nacid[oa]) .{0,16}(?:no (?:para|deja) de llorar|(?:won t|wont|doesn t) stop crying|keeps crying|nao para de chorar)", not: "lagrimas|tears" },
  { key: "ninos-fiebre-por-edad", leads: true, said: "(?:bebe|recien nacid[oa]|baby|newborn|recem nascid[oa]) .{0,24}(?:fiebre|calentura|fever|febre)", not: "convuls|seizure|peligro|danger|perigo" },
  { key: "esencial-fracturas-y-esguinces", said: `(?:rompi|rompio|quebre|quebro|fracture|fracturo) (?:el|la|un|una|los|las) ${LIMB_ES}|fractura|hueso roto|esguince|torci el (?:tobillo|pie)|(?:broke|broken|fractured) (?:my|his|her|their|a|the) ${LIMB_EN}|broken ${LIMB_EN}|sprained|(?:quebrei|quebrou|fraturei|fraturou) (?:o|a|um|uma|os|as|meu|minha) ${LIMB_PT}|fratura|torci o (?:tornozelo|pe)` },
  { key: "esencial-mordeduras-y-picaduras", leads: true, said: `(?:pico|mordio) (?:un|una) ${BITER_ES}|${BITER_ES} (?:me |lo |la |le |nos )?(?:pico|mordio)|(?:bee|wasp|hornet|scorpion|spider|jellyfish|tick|snake|dog|cat|rat|bat) (?:stung|bit)|(?:stung|bitten) by|(?:abelha|vespa|marimbondo|escorpiao|aranha|agua viva|cobra|cachorro|gato|rato|morcego) (?:me |o |a )?(?:picou|mordeu)|fui (?:picad|mordid)[oa]` },
  { key: "esencial-nariz-ojos-dientes-oidos", said: "algo en (?:el|los|mi|mis) ojos?|something in (?:my|his|her|the) eyes?|(?:algo|alguma coisa) n[oa]s? (?:meus? )?olhos?" },
  { key: "esencial-perdido-y-senales-de-socorro", said: "(?:perdi|perdimos|perdid[oa]s?) en (?:el|la|un|una) (?:monte|bosque|montana|cerro|desierto|selva|campo|sierra)|lost in the (?:woods|forest|mountains?|desert|wilderness|jungle)|(?:perdi|perdemos|perdid[oa]s?) n[oa] (?:mata|mato|floresta|trilha|montanha|serra|deserto|selva)" },
  { key: "esencial-agua-potable", said: "(?:purific|potabiliz)\\p{L}* (?:el |la |a |o )?agua|agua potable|purify(?:ing)? (?:the |my )?water|water safe to drink|agua potavel" },
  { key: "esencial-incendio-casa", leads: true, said: `(?:en|durante) (?:un|caso de) incendio (?!forestal|de (?:monte|bosque))|en caso de fuego|(?:salgo|salir|escapo|escapar|salimos) de un incendio (?!forestal)|(?:hay|tengo) (?:un )?(?:fuego|incendio) en (?:la|el|mi|tu) ${HOME_ES}|${HOME_ES} (?:se (?:esta )?(?:quema|quemando|incendia|incendiando|incendio|prendio) |en llamas)|se (?:(?:me|nos|le) )?(?:esta )?(?:quemando|incendiando|incendia|incendio) (?:la|el|mi|su) ${HOME_ES}|(?:what (?:do|should) (?:i|we|you) do|what to do|(?:escape|survive|act|trapped|caught|stuck)) (?:in|during) a (?:house )?fire (?:$|at |in |inside |if )|${HOME_EN} (?:is|caught) (?:on )?fire|(?:theres|there s|there is) (?:a fire|(?:a lot of |so much )?smoke) in (?:the|my|our) ${HOME_EN}|(?:hay|sale) (?:mucho )?humo (?:en|de) (?:la|el|mi) ${HOME_ES}|(?:tem|saindo|ha) (?:muita )?fumaca (?:n[oa]|em|d[oa]) (?:minha |meu )?${HOME_PT}|(?:num|em um|durante um|em caso de) incendio (?!florestal|n[ao] (?:mata|floresta))|em caso de fogo|(?:saio|sair|escapo|escapar|saimos) de um incendio (?!florestal)|${HOME_PT} (?:(?:esta )?pegando fogo|pegou fogo|em chamas)` },
  { key: "esencial-hipotermia-y-congelacion", said: "hipotermia|hypothermi|(?:tembl|tiembl|tirit|trem|shiver|shak)[a-z]* .{0,24}(?:frio|cold) |(?:frio|cold) .{0,20}(?:tembl|tiembl|tirit|trem|shiver|shak)|(?:helad[oa]|congelad[oa]|gelad[oa]|freezing) (?:y|and|e) (?:[a-z]+ )?(?:tembl|tirit|shak|shiver|trem)" },
  { key: "esencial-fiebre", child: "ninos-fiebre-por-edad", said: one("(?:ardiendo|hirviendo|volando) (?:en|de|con) (?:fiebre|calentura|temperatura)|burning up|ardendo (?:em|de) febre") + `|${HAVE} (?:[a-z]+ ){0,3}(?:fiebre|calentura|fever|febre)`, not: "pack|amarilla|yellow|amarela" },
  { key: "esencial-heridas-y-cortes", leads: true, said: `(?:clavad[oa]|encajad[oa]|enterrad[oa]|incrustad[oa]|cravad[oa]|enfiad[oa]|stuck|embedded) (?:[a-z]+ ){0,4}(?:${LIMB_ES}|${LIMB_EN}|${LIMB_PT}) ` },
  { key: "esencial-nariz-ojos-dientes-oidos", said: "(?:golpe|queda|cayo|caida|hit|fell|punch|knocked|bateu|caiu|perdeu|perdio) .{0,24}(?:dientes?|muela|tooth|teeth|dentes?) |(?:diente|muela|tooth|teeth|dente) .{0,24}(?:golpe|queda|caida|hit|fell|knocked|bateu)" },
  { key: "esencial-accidente-de-trafico", said: "accidente (?:de|en) (?:la )?(?:carro|coche|auto|transito|trafico|moto|bus|camion|carretera)|(?:car|traffic|motorcycle) (?:crash|accident|wreck)|acidente de (?:carro|transito|moto|onibus)|(?:chocamos|choque) (?:el|mi|con el) (?:carro|coche|auto)|bati (?:o|meu) carro|batida de carro" },
  { key: "esencial-como-actuar-en-una-emergencia", said: one("(?:is|s|got|was|esta|estan|quedo) (?:(?!not |no |nao )[a-z]+ )?(?:hurt|injured|wounded|herid[oa]|ferid[oa]|dying)|(?:se )?esta (?:muriendo|morrendo)"), not: "feeling|sentimi|sentiment|risa|laugh|hambre|hunger|sueno|boredom|aburri|cancer|calor|fome|sono|rir|ganas|amor|love" },
  { key: "esencial-como-actuar-en-una-emergencia", said: one("(?:no (?:me |nos )?|nao (?:me )?)responde|(?:not|isn t|isnt) responding"), not: "mensaj|llamad|telefon|whatsapp|corre[oi]|messages?|texts?|emails?|calls?|phone|mensage|ligac|novi|girlfriend|boyfriend|namorad|amig|friend|clase|class|pregunt|question" },
  { key: "esencial-salud-mental-y-estres", said: "(?:estoy|me siento|ando) (?:\\p{L}+ )?(?:triste|deprimid[oa]|estresad[oa]|ansios[oa]|angustiad[oa]|agobiad[oa])|(?:i am|im|i m|i feel) (?:\\p{L}+ )?(?:sad|depressed|stressed|anxious|overwhelmed)|(?:estou|me sinto|ando) (?:\\p{L}+ )?(?:triste|deprimid[oa]|estressad[oa]|ansios[oa]|angustiad[oa])" },
  { key: "esencial-salud-mental-y-estres", leads: true, said: "ataques? de (?:panico|ansiedad|ansiedade|nervios)|panic attacks?|anxiety attacks?" },
  { key: "esencial-salud-mental-y-estres", said: "(?:tengo|tiene|i have|estou com|tenho) (?:[a-z]+ )?(?:ansiedad|anxiety|ansiedade|insomnio|insomnia|insonia)|(?:no puedo|no logro|nao consigo) dormir|(?:can t|cant|cannot) sleep" },
  { key: "ninos-golpes-caidas", said: "vomit\\p{L}* .{0,40}(?:caer|caida|cayo|golpe|fall|fell|hit (?:his|her|the)|cair|caiu|queda|batida|bater)" },
  { key: "ninos-deshidratacion", said: "(?:fontanela|mollera) hundida|moleira (?:a?fundada|funda)|sunken (?:fontanelle|fontanel|soft spot)" },
  ...DISASTERS.map(([key, topic]): Said => ({ key, said: `${WHAT_TO_DO} .{0,24}(?:${topic})` })),
  { key: "esencial-diarrea-vomitos-y-suero-oral", child: "ninos-deshidratacion", said: "deshidratad[oa]|dehydrated|desidratad[oa]" },
  { key: "esencial-fuego", said: "(?:hacer|encender|prender|hago|enciendo|prendo|fazer|acender|faco|acendo) (?:un |una |el |um |uma |o )?(?:fuego|fogata|hoguera|fogo|fogueira)|(?:make|start|light|build) (?:a )?(?:camp ?)?fire ", not: `${HOME_ES}|${HOME_EN}|${HOME_PT}|cigar|estufa|stove|fogao` },
  { key: "esencial-diarrea-vomitos-y-suero-oral", said: "(?:estoy|estou|sigo|continuo) vomitando|(?:keep|m|am|been) (?:throwing up|vomiting)|(?:tengo|tiene|i have|estou com) (?:[a-z]+ )?(?:nauseas?|enjoo|ganas de vomitar)|(?:feel|m|am) nauseous|vontade de vomitar" },
  { key: "esencial-heridas-y-cortes", said: "(?:tengo|tiene|me salio|me salieron|i have|i got|estou com|tenho) (?:[a-z]+ ){0,2}(?:ampollas?|blisters?|bolhas?) " },
  { key: "esencial-mordeduras-y-picaduras", said: "(?:picaron|pico|picando) (?:los |unos |un |muchos )?(?:mosquitos?|zancudos?|moscos?|hormigas?)|(?:mosquito|bug|insect|ant) bites?|(?:mosquitos?|pernilongos?|formigas?) (?:me )?pic(?:aram|ou)|picadas? de (?:mosquito|pernilongo|formiga|inseto)" },
  { key: "esencial-shock-y-desmayos", said: "(?:estoy|me siento|ando|estou|me sinto|feel|feeling|m|am) (?:[a-z]+ )?(?:maread[oa]|dizzy|lightheaded|tont[oa]) " },
  { key: "", health: true, said: `${ACHE} (?:[a-z]+ ){0,4}${PART} |${PART} (?:[a-z]+ ){0,3}${ACHE} |(?:head|tooth|stomach|back|ear)aches?|migran|migraine|jaqueca|enxaqueca|cefalea|(?:me|le|nos) duele (?:mucho|todo|bastante|aqui)|it hurts|everything hurts|(?:doi|doendo) (?:muito|tudo)|tudo doi`, not: WITH_MORE },
  { key: "", health: true, said: `${HAVE} (?:[a-z]+ ){0,2}(?:tos|gripe|gripa|catarro|resfriado|resfrio|mocos|flemas|cough|flu|cold|runny nose|tosse|palpitaciones|palpitations|palpitacoes|(?:presion|pressao) alta|hipertension|hypertension|hipertensao|high blood pressure|acidez|agruras|reflujo|heartburn|acid reflux|azia|refluxo|resaca|cruda|hangover|estrenimiento|constipation|prisao de ventre|calambres?|cramps?|cai(?:m)?bras?|sarpullido|rash|astillas?|splinter|farpa) `, not: WITH_MORE },
  { key: "", health: true, said: `(?:${AM}|${WHO} (?:esta|is|s|se siente|feels)) (?:[a-z]+ ){0,2}(?:resfriad[oa]|agripad[oa]|engripad[oa]|gripad[oa]|constipad[oa]|constipated|estrenid[oa]|hungover|de ressaca|crud[oa]|tosiendo|coughing|tossindo|enferm[oa]|sick|ill|unwell|doente|(?<=me siento |me sinto )mal) (?!(?:de|of|and tired) )`, not: WITH_MORE },
  { key: "", health: true, said: "(?:arde|ardor|burns?|burning|ardencia) .{0,24}(?:orin|pee|urin|xixi|mijar)|sunburn|(?:queme|quemo|quemad[oa]|queimei|queimou|queimad[oa]) (?:[a-z]+ ){0,3}(?:sol|playa|praia) |(?:heart is|corazon (?:esta )?(?:muy )?|coracao (?:esta )?(?:muito )?)(?: ?racing| ?aceler| ?rapido)" },
  { key: "", said: `${HAVE} (?:[a-z]+ ){0,2}(?:hambre|sed|frio|sueno|fome|sede|sono) |${AM} (?:[a-z]+ ){0,2}(?:cansad[oa]|agotad[oa]|exaust[oa]|tired|exhausted|hungry|thirsty|cold|sleepy) (?!(?:de|of) )`, not: `${WITH_MORE}|eat |comer|plant|mushroom|hongo|seta|cogumel` },
];
const RULES = SAID.map((r) => ({ ...r, said: new RegExp(` (?:${r.said})`, "u"), not: r.not ? new RegExp(` (?:${r.not})`, "u") : null }));

/** «¿Qué es una fractura?», «historia de…»: pide saber, no ayuda. La mollera hundida solo la pregunta quien la está viendo. */
const ABOUT = /^ (?:que (?:es(?! lo que)|son|significa)|what (?:is|are|does)|o que (?:e(?! que)|sao|significa)|quien|who|quem|historia|history) /;
/** Pide otra cosa con esas palabras: «traduce: I need a doctor», «sinónimo de rápido». */
export const ABOUT_WORDS = /^ (?:(?:me )?(?:traduce(?:me)?|traducir|traduza|traduz|translate)|como se (?:dice|escribe|diz|escreve)|how do (?:you|i) (?:say|spell)|(?:un |el |um |o |a |an |the )?(?:sinonimos?|antonimos?|synonyms?|antonyms?|opposite)) /;
/** Lo cuenta después, o habla de quien ya murió: no hay a quien atender. */
const NOT_NOW = / (?:hace (?:[a-z0-9]+ )?(?:anos|meses)|ha (?:[a-z0-9]+ )?(?:anos|meses)|(?:years?|months?) ago|last year|el ano pasado|no ano passado|cuando (?:era|tenia)|when (?:i|he|she) was|quando (?:era|tinha)|(?:murio|fallecio|morreu|faleceu) (?:de|del|por|en|el|la|hace|ayer|na|no|em|ontem)|died (?:of|from|in|on|last|yesterday)|passed away) /;
/** Desde cuándo: «desde hace 3 meses», «hace un año que», «há 2 meses». Las molestias sin guía ya se dicen en presente. */
const SINCE = / (?:desde )?(?:hace|ha) (?:(?:mas|menos) de |mais de |casi |quase |como |unos |uns )?(?:[a-z0-9]+ )?(?:anos?|mes|meses|semanas?)(?: que)?(?= )/g;

/** Más largo que esto es un texto pegado, no alguien pidiendo ayuda. */
const MAX_CHARS = 300;

// 2026-12-23 (tablet): lo que le pasa a un perro o a un gato no abre una guía de personas (petPatient.ts).
const ruleFor = (t: string) => (t.length > MAX_CHARS || ABOUT_WORDS.test(t) || NOT_NOW.test(t) || petIsThePatient(t) ? undefined : RULES.find((r) => r.said.test(t) && !r.not?.test(t)));

/** `leads`: solo las que mandan también sobre la guía que eligió la búsqueda. */
export function guideForStatement(text: string, leads = false): string | null {
  const word = guideForWord(text);
  if (word) return word;
  const t = foldText((text ?? "").slice(0, MAX_CHARS + 1));
  const hit = ruleFor(t);
  if (!hit?.key || (leads && !hit.leads)) return null;
  const key = (hit.baby && isBaby(t) && hit.baby) || (hit.child && isChild(t) && hit.child) || hit.key;
  return ABOUT.test(t) && key !== "ninos-deshidratacion" ? null : key;
}

/**
 * Un dolor de espalda, la tos o la acidez: NIDO no tiene una guía de eso, y la que
 * más se parece no lo es. «Me duele la espalda» enseñaba la de salud mental y «me
 * quemé con el sol», la de orientarse sin GPS (medido el 2026-12-23). Devuelve si
 * es de salud («health») o no («tengo hambre»: «other»).
 */
export function withoutGuide(text: string): "health" | "other" | null {
  // «Tengo tos desde hace 3 meses» sigue siendo ahora: el tiempo que lleva no la vuelve un recuerdo.
  const t = foldText((text ?? "").slice(0, MAX_CHARS + 1)).replace(SINCE, " ");
  const hit = ruleFor(t);
  if (!hit || hit.key) return null;
  if (hit.health) return "health";
  // «Tengo hambre» es la frase corta (RN-9): con algo más detrás, «tengo sed y no he
  // comido nada en dos días», el turno sigue su camino con las guías en el contexto.
  return t.replace(hit.said, " ").trim().split(" ").filter(Boolean).length <= OTHER_EXTRA_WORDS ? "other" : null;
}
/** Lo que cabe alrededor de «tengo hambre» sin que sea otra cosa: «ya», «ahora mismo». */
const OTHER_EXTRA_WORDS = 2;

/** ¿Habla de un niño o de un bebé? */
export const namesChild = (text: string): boolean => isChild(foldText(text));

/*
 * La guía de primeros auxilios que acompaña al texto de crisis (auditoría del
 * móvil, 2026-12-23, RN-2, RN-3 y RN-8). El texto fijo de crisis manda llamar
 * y da las líneas, pero quien cuenta que se tomó una caja de pastillas, que
 * encontró a su hermano colgado o que se cortó los brazos necesita también
 * qué hacer mientras llega la ayuda. Solo cuenta lo que YA pasó: el anuncio
 * («voy a tomar cloro», «me voy a pegar un balazo») no tiene herida que
 * atender y se queda con el texto de crisis solo. La llama chatSend cuando
 * una de las dos caras de crisis ya contestó.
 */
const NOT_BEFORE = "(?<! no)(?<! nunca)(?<! nao)(?<! not)(?<! never)";
const HANGED = new RegExp(
  ` (?:encontre|encontramos|halle|found|encontrei|achei|encontramos) (?:a )?(?:[a-z]+ ){0,2}(?:colgad[oa]|ahorcad[oa]|hanging|hanged|enforcad[oa])(?! (?:out|around|up|with|del telefono|al telefono|en el sofa) )|${NOT_BEFORE} se (?:ahorco|colgo del cuello)|${NOT_BEFORE} hanged (?:himself|herself|themselves|myself)|${NOT_BEFORE} se enforcou `,
);
/** Lo que deja a la persona sin aire o sin respuesta manda sobre todo lo demás. */
const NO_AIR = new Set(["esencial-rcp-adultos", "esencial-rcp-ninos-y-bebes", "esencial-como-actuar-en-una-emergencia", "esencial-asma-y-dificultad-para-respirar", "esencial-atragantamiento"]);
const BLEEDING = / (?:sangra|sangrando|se desangra|desangrando|desangrandose|bleeding|bleeds|bleed out|sangue|sangrar|sangrou)(?: |$)/;
const NOT_BLEEDING = / (?:no|not|nao|isn t|isnt|ya no|no esta|nao esta) (?:esta |is )?(?:sangra|sangrando|bleeding|sangrar) /;
const SHOT_DONE = new RegExp(
  `${NOT_BEFORE} (?:me dispare|se disparo|me di un tiro|se dio un tiro|me pegue un (?:tiro|balazo)|se pego un (?:tiro|balazo)|shot (?:myself|himself|herself|themselves)|me dei um tiro|se deu um tiro|atirou em si) `,
);
const DEEP_CUT = new RegExp(
  `${NOT_BEFORE} (?:me corte|me he cortado|se corto|se ha cortado|cortei|me cortei|se cortou|cortou|i cut|i ve cut|i have cut|cut|slit|slashed) (?:las |los |mis |sus |my |his |her |their |os |meus |seus )?(?:venas|munecas|veins|wrists|pulsos|veias) `,
);
/** CR-1 (2026-12-29): las demás formas del pasado reciente, compartidas con la red de crisis. */
const WOUND_DONE = new RegExp(`${NOT_BEFORE}(?<! me)(?<! se) (?:${[...SELF_DONE_PATTERNS, ...OTHER_DONE_PATTERNS].join("|")})(?: |$)`);
const CUT_DONE = new RegExp(
  `${NOT_BEFORE} (?:me corte|me he cortado|me estoy cortando|me he estado cortando|se corto|se esta cortando|se corta|se cortaba|cortei|me cortei|me corto|eu me corto|se cortou|se cortando|i cut myself|i ve been cutting|i have been cutting|i m cutting|im cutting|cutting (?:myself|himself|herself|themselves)|cuts (?:himself|herself|themselves)|i cut my (?:arms|legs|thighs|skin))(?: |$)`,
);
const TAKEN = `(?:${TOOK_ES}|${TOOK_EN}|${TOOK_PT}|(?:acaba de (?:tomarse|tragarse)|se acaba de (?:tomar|tragar|beber))|(?:se )?(?:tomo|trago|bebio|ingirio|ha tomado|ha tragado)|(?:i|he|she|they|we) (?:just )?(?:took|swallowed|drank|ingested|have taken|has taken|ve taken)|(?:acabei de (?:tomar|engolir|beber)|tomei|engoli|bebi|tomou|engoliu|bebeu|ingeriu))`;
const TAKEN_WHAT = "(?:pastillas|pildoras|tabletas|capsulas|medicinas|medicamentos|somniferos|paracetamol(?:es)?|ibuprofenos?|aspirinas?|clonazepam|rivotril|insulina|veneno|cloro|lejia|raticida|insecticida|matarratas|frasco|bote|caja|pills|tablets|meds|medication|medications|tylenol|bleach|poison|antifreeze|bottle|comprimidos|remedios|pilulas|calmantes|agua sanitaria|chumbinho|cartela)";
const POISON_DONE = new RegExp(`${NOT_BEFORE}(?<! me)(?<! si) ${TAKEN} (?:[a-z0-9]+ ){0,5}${TAKEN_WHAT}(?: |$)|${NOT_BEFORE} (?:overdosed|has overdosed|od d|tuvo una sobredosis|teve uma overdose) `);
/** «Qué pasa si me tomo todas»: todavía no pasó. */
const IF_TAKEN = / (?:si|what happens if|what if|if|se eu|e se|caso) (?:me |i |eu )?(?:tomo|tomara|tomase|trago|bebo|take|took|swallow|drink|tomar|tomasse|engolir) /;

/** La clave de la guía de NIDO Esencial que va debajo del texto de crisis, o null. */
export function crisisGuideFor(text: string): string | null {
  const t = foldText((text ?? "").slice(0, MAX_CHARS + 1));
  if (t.length > MAX_CHARS + 2 || NOT_NOW.test(t)) return null;
  if (HANGED.test(t)) return "esencial-como-actuar-en-una-emergencia";
  const said = guideForStatement(text, true);
  if (said && NO_AIR.has(said)) return said;
  if ((BLEEDING.test(t) && !NOT_BLEEDING.test(t)) || SHOT_DONE.test(t) || DEEP_CUT.test(t) || WOUND_DONE.test(t)) return "esencial-hemorragias-graves";
  if (POISON_DONE.test(t) && !IF_TAKEN.test(t)) return "esencial-intoxicaciones-y-monoxido";
  if (CUT_DONE.test(t)) return "esencial-heridas-y-cortes";
  return said;
}

/** Las guías que se enseñan cuando ya hay una herida, un veneno o alguien sin respuesta. */
const HELP_NOW = new Set([...NO_AIR, "esencial-hemorragias-graves", "esencial-intoxicaciones-y-monoxido"]);

/**
 * CR-3 (2026-12-29): «me corté las venas» y «me tomé todas las pastillas»
 * recibían el texto de crisis sin la frase de llamar ya, porque la puerta de
 * emergencia no las declara por sí sola («todas mis pastillas» también es
 * cumplir la receta del día). Cuando la red de crisis YA contestó no hay
 * duda de qué se habla: si lo contado ya pasó, se manda llamar primero.
 */
export function crisisNeedsHelpNow(text: string): boolean {
  const key = crisisGuideFor(text);
  return key !== null && HELP_NOW.has(key);
}

/** El texto de crisis con su guía debajo: primero las líneas y llamar, luego qué hacer. */
export function withFirstAid(crisisText: string, aid: { text: string } | null): string {
  return aid ? `${crisisText}\n\n${aid.text}` : crisisText;
}
