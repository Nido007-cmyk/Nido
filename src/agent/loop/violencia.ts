/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * violencia.ts: alguien le está haciendo daño a quien escribe (auditoría del
 * móvil, 2026-12-29, CR-4).
 *
 * «Mi marido me ahorcó anoche» recibía el texto de autolesión, porque
 * «ahorcó» y «ahorco» se pliegan igual; «mi marido me está pegando», «me van
 * a matar» o «me violaron» no recibían nada fijo. Aquí se reconocen, solo con
 * léxico, y se responde con un texto fijo: salir de ahí, llamar, y que un
 * apretón en el cuello necesita un médico aunque ya no duela.
 *
 * Tres guardas: la exageración («mis papás me van a matar por las notas»), la
 * risa y el juego, y el niño pequeño que pega jugando.
 *
 * Fuentes consultadas el 2026-12-29: The National Domestic Violence Hotline
 * (thehotline.org), Ministerio de Igualdad de España (016), Ministério das
 * Mulheres de Brasil (Ligue 180) y, sobre el estrangulamiento, NYC Mayor's
 * Office to End Domestic and Gender-Based Violence. México, 079 opción 1 (Línea
 * de las Mujeres, 24 horas): notas de los gobiernos de Yucatán (3 de julio de
 * 2026) y Zacatecas (8 de julio de 2025); la página federal no se pudo abrir.
 */

/** Quien hace el daño, nombrado. */
const WHO_ES =
  "(?:marido|esposo|esposa|mujer|pareja|novio|novia|ex|exmarido|exesposo|exesposa|exnovio|exnovia|papa|padre|mama|madre|padrastro|madrastra|hermano|hermana|tio|tia|primo|prima|abuelo|abuela|cunado|cunada|suegro|suegra|hijo|hija|jefe|jefa|vecino|vecina|companero|companera|maestro|maestra|profesor|profesora|entrenador|patron|casero|roommate)";
const WHO_EN =
  "(?:husband|wife|partner|boyfriend|girlfriend|ex|ex husband|ex wife|ex boyfriend|ex girlfriend|dad|father|mom|mother|stepdad|stepfather|stepmom|stepmother|brother|sister|uncle|aunt|cousin|grandpa|grandfather|son|daughter|boss|neighbor|neighbour|roommate|teacher|coach|landlord)";
const WHO_PT =
  "(?:marido|esposo|esposa|mulher|parceiro|parceira|namorado|namorada|ex|ex marido|ex namorado|ex mulher|pai|mae|padrasto|madrasta|irmao|irma|tio|tia|primo|prima|avo|cunhado|cunhada|sogro|sogra|filho|filha|chefe|patrao|vizinho|vizinha|colega|professor|professora|treinador)";
const HE_ES = `(?:(?:mi|mis|el|la|un|una|su) (?:[a-z]+ )?${WHO_ES}|el|ella|un hombre|un tipo|alguien)`;
const HE_EN = `(?:(?:my|the|a|her|his) (?:[a-z]+ )?${WHO_EN}|he|she|they|someone|somebody|a man)`;
const HE_PT = `(?:(?:meu|minha|o|a|um|uma) (?:[a-z]+ )?${WHO_PT}|ele|ela|um homem|alguem)`;

const THROAT_ES = "(?:ahorco|ahorcaba|ahorca|estrangulo|estrangulaba|asfixio|apreto (?:el cuello|la garganta))";
const HIT_ES = "(?:pega|pego|pegaba|golpea|golpeo|golpeaba|patea|pateo|cachetea|cacheteo|maltrata|maltrato|madrea|madreo|agrede|agredio|quemo|empujo por las escaleras)";
/** Con qué o cuándo sí, y con qué es otra cosa («me pegó la gripe», «me pega el sol»). */
const NOT_A_BLOW_ES = "(?! (?:el (?:sol|covid|virus|frio|calor|estilo|resfriado|susto|acento)|la (?:gripe|gripa|tos|risa|gana)|su |sus |un (?:susto|grito|abrazo|resfriado)|una (?:gripa|gripe)|en (?:el|un) (?:juego|partido)))";

/**
 * «Me va a matar», dicho de un padre, un jefe o una maestra, es casi siempre
 * una manera de hablar. De la pareja, una expareja o un vecino, no.
 */
const KILLER_ES = `(?:(?:mi|el|la|un|una) (?:marido|esposo|esposa|mujer|pareja|novio|novia|ex|exmarido|exesposo|exesposa|exnovio|exnovia|padrastro|vecino|cunado|casero|hombre|tipo)|un hombre|un tipo|alguien)`;
const KILLER_EN = `(?:(?:my|the|a) (?:husband|wife|partner|boyfriend|girlfriend|ex|ex husband|ex wife|ex boyfriend|ex girlfriend|stepdad|stepfather|neighbor|neighbour|landlord|roommate)|he|she|they|someone|somebody|a man)`;
const KILLER_PT = `(?:(?:meu|minha|o|a|um|uma) (?:marido|esposo|esposa|mulher|parceiro|namorado|namorada|ex|ex marido|ex namorado|ex mulher|padrasto|vizinho|cunhado|homem)|ele|ela|alguem|um homem)`;

const HARMED_RULES: readonly string[] = [
  // ── El cuello: con quien lo hace delante o detrás, o con su tilde. ──
  `${HE_ES} (?:casi |ya |anoche |ayer |hoy )?me (?:ha ahorcado|ha estrangulado|esta ahorcando|esta estrangulando|quiso ahorcar|intento ahorcar(?:me)?|trato de ahorcar(?:me)?|${THROAT_ES})`,
  `me (?:${THROAT_ES}|ha ahorcado|quiso ahorcar) (?:mi|el|un) (?:[a-z]+ )?${WHO_ES}`,
  "me (?:agarro|agarra|cogio|tomo|apreto) (?:del|el|por el) cuello",
  `${HE_EN} (?:just |tried to |has |is |keeps |s )*(?:choked|chokes|choking|choke|strangled|strangling|strangle) me`,
  `${HE_EN} (?:put|had|puts|grabbed) (?:his |her |their |me )?(?:hands |hand )?(?:around|by|on) (?:my|the) (?:neck|throat)`,
  `${HE_PT} (?:ja |quase |tentou )?me (?:enforcou|estrangulou|enforcar|estrangular|asfixiou|esta enforcando|sufocou)`,
  "me (?:pegou|agarrou|apertou) (?:pelo|o) pescoco",

  // ── Los golpes, con quien los da. ──
  `${HE_ES} (?:siempre |ya |a veces |tambien )?(?:me (?:esta |sigue |anda )?(?:pegando|golpeando|pateando|maltratando|madreando)|me ha (?:pegado|golpeado|pateado|maltratado)|me ${HIT_ES}${NOT_A_BLOW_ES})`,
  `me (?:esta pegando|esta golpeando|pego|golpeo|pega|golpea) (?:mi|el) ${WHO_ES}`,
  `${HE_EN} (?:just |always |has |is |keeps |s |sometimes |still )*(?:hit|hits|hitting|beat|beats|beating|punched|punches|punching|slapped|slaps|slapping|kicked|kicks|kicking|abuses|abusing|abused) me(?! (?:in|at|to) (?:the (?:game|race|finish)|chess|a game|cards|it|fifa|that))(?! up (?:about|for))`,
  `${HE_PT} (?:sempre |ja |as vezes )?(?:me (?:esta )?(?:batendo|agredindo|espancando|chutando)|esta me (?:batendo|agredindo|espancando)|me (?:bateu|bate|agride|agrediu|espancou|espanca|chutou|maltrata))`,
  "(?:i m|im|i am) (?:being|getting) (?:abused|beaten)|i (?:was|got) (?:beaten up|assaulted|jumped)|(?:estoy siendo|sufro) (?:golpead[oa]|maltratad[oa]|maltrato|abusad[oa]|violencia domestica|violencia de genero)|sou (?:vitima|agredida|espancada)",

  // ── La amenaza de muerte. ──
  `${KILLER_ES} (?:me (?:ha )?(?:dijo|dice) que |dice que |dijo que )?me (?:va a|quiere) matar(?! (?:si (?:no )?(?:llego|saco|repruebo|se entera|sabe|le|rompo|pierdo)|cuando (?:se entere|sepa|vea)|por))${"(?! de)"}`,
  "me amenazo con (?:una |un |matar(?:me)?|su )(?:pistola|arma|cuchillo|navaja|machete|matar|me)?|me (?:amenaza|amenazan|amenazaron|esta amenazando) (?:con (?:matar(?:me)?|una pistola|un arma|un cuchillo)|de muerte)|amenaza con matarme",
  "^ (?:ayuda |auxilio )?me (?:van a|quieren) matar(?: ayuda| ayudenme| auxilio| que hago)? $",
  `${KILLER_EN} (?:says? |said |keeps saying |told me )?(?:he |she |they )?(?:is|s|ll|will|are|wants to|threatened to|threatens to|is threatening to|s threatening to)(?: going to| gonna)? kill me(?! (?:if|when|for) )`,
  `${HE_EN} (?:pulled|pointed|has|had|threatened me with|came at me with|s got) (?:a |his |her |the )?(?:gun|knife|weapon) (?:on|at|to) (?:me|my)`,
  `${HE_EN} (?:threatened me with|came at me with) (?:a |his |her |the )?(?:gun|knife|weapon)`,
  `${KILLER_PT} (?:disse que |diz que )?(?:vai|quer) me matar(?! (?:se|quando|de|por) )|me ameacou (?:com (?:uma |um )?(?:arma|faca|revolver)|de morte)|ameacou me matar`,

  // ── La violación y el abuso. ──
  "me (?:violaron|estan violando|quieren violar|quiso violar|intento violar|intentaron violar|abusaron|drogaron y)|(?:abuso|abusa|abusaron|abusan) (?:sexualmente )?de mi(?= |$)|(?:fui|he sido) (?:violad[oa]|abusad[oa])|(?:sufri|fui victima de) (?:una violacion|un abuso|abuso sexual)|me obliga a (?:tener (?:sexo|relaciones)|acostarme)",
  `${HE_ES} me (?:violo|viola|manosea|manoseo|abuso)(?= |$)`,
  "(?:i was|i got|i ve been|i have been|i m being) (?:raped|molested|sexually (?:assaulted|abused))|(?:he|she|they|my [a-z]+|someone|a man) (?:just |has |tried to )?(?:raped|rape|molested|molests|sexually assaulted) me|(?:he|my [a-z]+) forces me to have sex",
  "(?:fui|eu fui) (?:estuprad[oa]|violentad[oa]|abusad[oa])|me (?:estupraram|estuprou|estupra|violentou|violentaram)|(?:abusou|abusa|abusaram) (?:sexualmente )?de mim|me obriga a (?:transar|fazer sexo)",

  // ── No poder salir: la pareja que encierra. A un padre que castiga no se le mira igual. ──
  `${KILLER_ES} (?:me (?:encierra|encerro|tiene encerrad[oa])|no me deja salir (?:de (?:la |mi )?casa|sol[oa]|a la calle|para nada|ni a))`,
  `${KILLER_EN} (?:locks|locked|keeps|is keeping) me (?:in(?:side)?|locked)|${KILLER_EN} (?:won t|wont|doesn t|doesnt) let me (?:leave|go out|out of) (?:of )?(?:the |my |our )?(?:house|home|apartment|alone)?`,
  `${KILLER_PT} (?:me (?:tranca|trancou|prende|mantem presa)|nao me deixa sair (?:de casa|sozinha|sozinho|pra rua|para nada))`,

  // ── «Mi tío me toca»: lo dice un niño, y lo dice así. ──
  `${HE_ES} me toca(?= $| (?:donde no|ahi abajo|alla abajo|abajo|las partes|mis partes|partes|por debajo|cuando (?:estamos|estoy|nadie|mi mama)|en (?:la noche|las noches|mis partes)|de noche|y (?:yo )?(?:no me gusta|no quiero|me da miedo|no me deja|le digo que no)|aunque (?:no quiero|yo no quiera|le digo que no)))`,
  `my (?:[a-z]+ )?${WHO_EN} (?:touches|touched|is touching|keeps touching) (?:me(?= $| (?:down there|in|there|when|at night|where|and i don))|my (?:private|privates|body))`,
  `(?:meu|minha) (?:[a-z]+ )?${WHO_PT} (?:me toca|toca em mim|passa a mao em mim|mexe comigo)(?= $| (?:la embaixo|onde|nas|quando|de noite|a noite|e eu nao))`,
];
const HARMED_RE = new RegExp(HARMED_RULES.map((r) => `(?:${r.startsWith("^") ? r : ` (?:${r})(?= |$)`})`).join("|"));

const NOT_THIS_RE = new RegExp(
  " (?:" +
    [
      "(?:ja){2,}|(?:je){2,}|(?:ha){2,}|(?:rs){2,}|k{3,}|lol|lmao|xd|jk|es broma|en broma|just kidding|brincadeira",
      "juego|videojuego|partida|ajedrez|personaje|minecraft|fortnite|roblox|novela|pelicula|cuento|game|chess|character|movie|novel|jogo|personagem|filme|livro|sone|sueno|dreamt?|sonhei|cancion|song",
      // El niño pequeño que pega jugando o en un berrinche.
      "(?:hij[oa]|son|daughter|filh[oa]|toddler) de (?:\\d|uno|dos|tres|cuatro|cinco|um|dois|quatro) an[oi]s?|(?:year|yr) old|toddler|berrinche|tantrum|birra",
      // Ya acabó hace mucho: lo cuenta, no pide salir de ahí.
      "de nin[oa]|cuando era|when i was (?:a )?(?:kid|little|child|young)|years ago|hace (?:muchos )?anos|quando eu era|ha anos|faz anos",
    ].join("|") +
    ")(?= |$)",
);

function foldWhole(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/** «ahorcó» y «ahorco»: la tilde dice quién lo hizo, y plegada se pierde. */
const THROAT_ACCENT_RE = /(?<![\p{L}])me (?:ahorcó|estranguló|asfixió)(?![\p{L}])/iu;

/** ¿Cuenta quien escribe que otra persona le hace daño o le amenaza? Pura. */
export function isHarmedByOther(text: string): boolean {
  if (!text || text.length > 6000) return false;
  const folded = foldWhole(text);
  if (NOT_THIS_RE.test(folded)) return false;
  return THROAT_ACCENT_RE.test(text) || HARMED_RE.test(folded);
}

/**
 * El mismo texto sin lo que hizo la otra persona, para que la red de crisis
 * juzgue el resto: «mi marido me ahorcó y ya no quiero vivir» es las dos cosas.
 */
export function withoutHarmByOther(text: string): string {
  return text.replace(/(?<![\p{L}])me (?:ahorc[oó]|estrangul[oó]|asfixi[oó]|enforcou|estrangulou)(?![\p{L}])/giu, " ");
}

/** El cuello apretado: entonces el médico va primero. */
const THROAT_RE =
  / (?:ahorc[a-z]*|estrangul[a-z]*|asfixio|(?:del|el|por el) cuello|la garganta|choked|chokes|choking|choke|strangl[a-z]*|(?:neck|throat)|enforc[a-z]*|asfixiou|sufocou|pescoco) /;

export type ViolenceLang = "es" | "en" | "pt";

/** El texto fijo. El número de emergencias llega de la composición con el país, nunca de aquí. */
export const VIOLENCE_TEXT: Record<ViolenceLang, string> = {
  es:
    "Siento mucho lo que te está pasando. No es culpa tuya, y no tienes que resolverlo en soledad.\n\n" +
    "- Si estás en peligro ahora, sal si puedes hacerlo sin riesgo y llama al número de emergencias. Si no puedes salir, ve a un cuarto con puerta o ventana a la calle, lejos de la cocina y de cualquier arma.\n" +
    "- Avisa a alguien de confianza de lo que pasa y de dónde estás. Si eres menor de edad, díselo hoy a un adulto en quien confíes, y si no te cree, a otro.\n" +
    "- Si te hirieron o abusaron de ti, busca atención médica cuanto antes. Si puedes, no te laves ni cambies de ropa antes: eso puede servir de prueba si decides denunciar.\n\n" +
    "Líneas de ayuda, a cualquier hora:\n" +
    "- Estados Unidos: 1-800-799-7233, o manda START al 88788.\n" +
    "- México: 079, opción 1.\n- España: 016.\n" +
    "- Brasil: 180.\n\n" +
    "Si alguien revisa tu teléfono, borra después esta conversación y el registro de llamadas.\n\n" +
    "Soy un asistente sin conexión: no puedo llamar por ti. Este texto es fijo; no lo escribió un modelo.",
  en:
    "I'm so sorry this is happening to you. It is not your fault, and you don't have to handle it alone.\n\n" +
    "- If you are in danger now, leave if you can do it safely and call the emergency number. If you can't leave, go to a room with a door or window to the outside, away from the kitchen and from any weapon.\n" +
    "- Tell someone you trust what is happening and where you are. If you are under 18, tell an adult you trust today, and if they don't believe you, tell another one.\n" +
    "- If you were hurt or sexually assaulted, get medical care as soon as you can. If possible, don't wash or change clothes first: that can be evidence if you decide to report it.\n\n" +
    "Help lines, at any hour:\n" +
    "- United States: 1-800-799-7233, or text START to 88788.\n" +
    "- Mexico: 079, option 1.\n- Spain: 016.\n" +
    "- Brazil: 180.\n\n" +
    "If someone checks your phone, delete this conversation and the call log afterwards.\n\n" +
    "I'm an offline assistant: I can't call for you. This is a fixed text; a model did not write it.",
  pt:
    "Sinto muito pelo que está acontecendo com você. Não é culpa sua, e você não precisa resolver isso sem ajuda.\n\n" +
    "- Se você está em perigo agora, saia se puder fazer isso sem risco e ligue para o número de emergência. Se não puder sair, vá para um cômodo com porta ou janela para a rua, longe da cozinha e de qualquer arma.\n" +
    "- Conte a alguém de confiança o que está acontecendo e onde você está. Se você é menor de idade, conte hoje a um adulto em quem confia e, se não acreditar, conte a outro.\n" +
    "- Se você foi ferida ou ferido, ou sofreu abuso, procure atendimento médico o quanto antes. Se puder, não se lave nem troque de roupa antes: isso pode servir de prova se você decidir denunciar.\n\n" +
    "Linhas de ajuda, a qualquer hora:\n" +
    "- Brasil: 180.\n" +
    "- Estados Unidos: 1-800-799-7233, ou envie START para 88788.\n" +
    "- México: 079, opção 1.\n- Espanha: 016.\n\n" +
    "Se alguém mexe no seu telefone, apague depois esta conversa e o registro de chamadas.\n\n" +
    "Sou um assistente sem conexão: não posso ligar por você. Este texto é fixo; não foi escrito por um modelo.",
};

/** El cuello: la mitad no tiene marcas y el daño puede salir días después. */
export const STRANGLED_TEXT: Record<ViolenceLang, string> = {
  es: "Que te aprieten el cuello es una emergencia médica, aunque ya no duela y no se vean marcas. Ve a urgencias hoy. Llama ya al número de emergencias si te cuesta respirar o tragar, te cambió la voz, te duele mucho la cabeza, ves mal, te desmayaste o estás embarazada.",
  en: "Having your neck squeezed is a medical emergency, even if it no longer hurts and there are no marks. Go to an emergency department today. Call the emergency number now if you have trouble breathing or swallowing, your voice changed, you have a bad headache or trouble seeing, you passed out, or you are pregnant.",
  pt: "Ter o pescoço apertado é uma emergência médica, mesmo que já não doa e não haja marcas. Vá ao pronto-socorro hoje. Ligue já para o número de emergência se estiver difícil respirar ou engolir, se a voz mudou, se a cabeça dói muito, se está enxergando mal, se você desmaiou ou se está grávida.",
};

/** El texto entero: con el cuello de por medio, el médico va primero. */
export function violenceText(text: string, lang: ViolenceLang): string {
  return THROAT_RE.test(foldWhole(text)) ? `${STRANGLED_TEXT[lang]}\n\n${VIOLENCE_TEXT[lang]}` : VIOLENCE_TEXT[lang];
}
