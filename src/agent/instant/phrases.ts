/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * phrases.ts: un frasario de viaje. Las frases y palabras que más se piden
 * traducir, escritas a mano en seis idiomas. El modelo pequeño traducía «¿dónde está el
 * baño?» de una forma distinta cada vez, y a veces mal.
 *
 * Una línea por frase: es | en | pt | fr | it | de.
 * Dentro de cada columna, la primera es la que se enseña; las demás, separadas
 * por «;», solo sirven para reconocerla.
 */
import { LANGS, plain, strip, tr, type Lang } from "./text";

type Tongue = "es" | "en" | "pt" | "fr" | "it" | "de";
const TONGUES: readonly Tongue[] = ["es", "en", "pt", "fr", "it", "de"];

const TABLE = `
hola;buenas|hello;hi|olá;oi|bonjour;salut|ciao|hallo
buenos días;buen día|good morning|bom dia|bonjour|buongiorno|guten Morgen
buenas tardes|good afternoon|boa tarde|bonjour|buon pomeriggio|guten Tag
buenas noches|good evening;good night|boa noite|bonsoir;bonne nuit|buonasera;buonanotte|guten Abend;gute Nacht
adiós;chao;hasta la vista|goodbye;bye|tchau;adeus|au revoir|arrivederci;addio|auf Wiedersehen;tschüss
hasta luego|see you later|até logo|à plus tard|a dopo|bis später
hasta mañana|see you tomorrow|até amanhã|à demain|a domani|bis morgen
gracias|thank you;thanks|obrigado;obrigada|merci|grazie|danke
muchas gracias|thank you very much;thanks a lot|muito obrigado;muito obrigada|merci beaucoup|grazie mille|vielen Dank
de nada|you're welcome|de nada|de rien|prego|bitte sehr;gern geschehen
por favor|please|por favor|s'il vous plaît;s'il te plaît|per favore|bitte
sí|yes|sim|oui|sì|ja
no|no|não|non|no|nein
perdón;disculpe;disculpa|excuse me;sorry|com licença;desculpe|excusez-moi;pardon|mi scusi;scusa|entschuldigung
lo siento|I'm sorry|sinto muito|je suis désolé|mi dispiace|es tut mir leid
¿cómo estás?;¿cómo está?;¿qué tal?|how are you?|como vai?;tudo bem?|comment allez-vous?;ça va?|come stai?;come sta?|wie geht es Ihnen?;wie geht's?
bien, gracias;muy bien, gracias|fine, thank you;I'm fine, thanks|bem, obrigado|bien, merci|bene, grazie|gut, danke
¿cómo te llamas?;¿cómo se llama?;¿cuál es tu nombre?|what's your name?|como você se chama?;qual é o seu nome?|comment vous appelez-vous?|come ti chiami?;come si chiama?|wie heißen Sie?;wie heißt du?
me llamo;mi nombre es|my name is|meu nome é;eu me chamo|je m'appelle|mi chiamo|ich heiße
mucho gusto;encantado|nice to meet you|muito prazer;prazer em conhecê-lo|enchanté|piacere|freut mich
no entiendo;no comprendo|I don't understand|não entendo|je ne comprends pas|non capisco|ich verstehe nicht
no hablo inglés|I don't speak English|não falo inglês|je ne parle pas anglais|non parlo inglese|ich spreche kein Englisch
no hablo español|I don't speak Spanish|não falo espanhol|je ne parle pas espagnol|non parlo spagnolo|ich spreche kein Spanisch
¿habla español?;¿hablas español?|do you speak Spanish?|você fala espanhol?|parlez-vous espagnol?|parla spagnolo?|sprechen Sie Spanisch?
¿habla inglés?;¿hablas inglés?|do you speak English?|você fala inglês?|parlez-vous anglais?|parla inglese?|sprechen Sie Englisch?
más despacio, por favor;hable más despacio|more slowly, please|mais devagar, por favor|plus lentement, s'il vous plaît|più lentamente, per favore|langsamer, bitte
¿puede repetirlo?;¿puede repetir?|can you repeat that?|pode repetir?|pouvez-vous répéter?|può ripetere?|können Sie das wiederholen?
¿dónde está el baño?;¿dónde queda el baño?|where is the bathroom?;where's the bathroom?;where is the restroom?;where is the toilet?|onde fica o banheiro?|où sont les toilettes?|dov'è il bagno?|wo ist die Toilette?
¿dónde está el hospital?|where is the hospital?|onde fica o hospital?|où est l'hôpital?|dov'è l'ospedale?|wo ist das Krankenhaus?
¿dónde está la estación?|where is the station?|onde fica a estação?|où est la gare?|dov'è la stazione?|wo ist der Bahnhof?
¿dónde está?;¿dónde queda?|where is it?|onde fica?|où est-ce?|dov'è?|wo ist es?
¿cuánto cuesta?;¿cuánto es?;¿cuánto vale?|how much is it?;how much does it cost?|quanto custa?|combien ça coûte?;c'est combien?|quanto costa?|wie viel kostet das?
la cuenta, por favor;la cuenta|the check, please;the bill, please|a conta, por favor|l'addition, s'il vous plaît|il conto, per favore|die Rechnung, bitte
quiero esto;me gustaría esto|I'd like this;I want this|eu quero isto|je voudrais ceci|vorrei questo|ich möchte das
quisiera agua, por favor;agua, por favor|water, please|água, por favor|de l'eau, s'il vous plaît|dell'acqua, per favore|Wasser, bitte
¿qué hora es?|what time is it?|que horas são?|quelle heure est-il?|che ore sono?|wie spät ist es?
ayuda;auxilio;¡ayuda!|help;help!|socorro;ajuda|au secours;à l'aide|aiuto|Hilfe
necesito ayuda|I need help|preciso de ajuda|j'ai besoin d'aide|ho bisogno di aiuto|ich brauche Hilfe
necesito un médico;necesito un doctor|I need a doctor|preciso de um médico|j'ai besoin d'un médecin|ho bisogno di un medico|ich brauche einen Arzt
llame a una ambulancia;llamen una ambulancia|call an ambulance|chame uma ambulância|appelez une ambulance|chiami un'ambulanza|rufen Sie einen Krankenwagen
llame a la policía|call the police|chame a polícia|appelez la police|chiami la polizia|rufen Sie die Polizei
me duele aquí|it hurts here|dói aqui|j'ai mal ici|mi fa male qui|es tut hier weh
soy alérgico;soy alérgica|I'm allergic|sou alérgico|je suis allergique|sono allergico|ich bin allergisch
estoy perdido;estoy perdida;me perdí|I'm lost|estou perdido|je suis perdu|mi sono perso|ich habe mich verirrt
estoy enfermo;estoy enferma|I'm sick|estou doente|je suis malade|sono malato|ich bin krank
tengo hambre|I'm hungry|estou com fome|j'ai faim|ho fame|ich habe Hunger
tengo sed|I'm thirsty|estou com sede|j'ai soif|ho sete|ich habe Durst
te quiero;te amo|I love you|eu te amo|je t'aime|ti amo;ti voglio bene|ich liebe dich
feliz cumpleaños|happy birthday|feliz aniversário|joyeux anniversaire|buon compleanno|alles Gute zum Geburtstag
feliz navidad|merry Christmas|feliz Natal|joyeux Noël|buon Natale|frohe Weihnachten
feliz año nuevo;feliz año|happy New Year|feliz Ano Novo|bonne année|felice anno nuovo|frohes neues Jahr
felicidades;enhorabuena|congratulations|parabéns|félicitations|congratulazioni|herzlichen Glückwunsch
buen viaje|have a good trip|boa viagem|bon voyage|buon viaggio|gute Reise
buena suerte;suerte|good luck|boa sorte|bonne chance|buona fortuna|viel Glück
buen provecho|enjoy your meal|bom apetite|bon appétit|buon appetito|guten Appetit
salud|cheers|saúde|santé|salute;cin cin|prost
bienvenido;bienvenida;bienvenidos|welcome|bem-vindo|bienvenue|benvenuto|willkommen
agua|water|água|eau|acqua|Wasser
comida|food|comida|nourriture|cibo|Essen
pan|bread|pão|pain|pane|Brot
leche|milk|leite|lait|latte|Milch
café|coffee|café|café|caffè|Kaffee
cerveza|beer|cerveja|bière|birra|Bier
vino|wine|vinho|vin|vino|Wein
carne|meat|carne|viande|carne|Fleisch
pollo|chicken|frango|poulet|pollo|Hähnchen
pescado|fish|peixe|poisson|pesce|Fisch
huevo|egg|ovo|œuf;oeuf|uovo|Ei
fruta|fruit|fruta|fruit|frutta|Obst
manzana|apple|maçã|pomme|mela|Apfel
casa|house;home|casa|maison|casa|Haus
puerta|door|porta|porte|porta|Tür
mesa|table|mesa|table|tavolo|Tisch
baño|bathroom|banheiro|toilettes;salle de bain|bagno|Badezimmer
calle|street|rua|rue|strada|Straße
ciudad|city|cidade|ville|città|Stadt
hospital|hospital|hospital|hôpital|ospedale|Krankenhaus
farmacia|pharmacy|farmácia|pharmacie|farmacia|Apotheke
policía|police|polícia|police|polizia|Polizei
aeropuerto|airport|aeroporto|aéroport|aeroporto|Flughafen
hotel|hotel|hotel|hôtel|albergo;hotel|Hotel
dinero|money|dinheiro|argent|soldi;denaro|Geld
teléfono|phone;telephone|telefone|téléphone|telefono|Telefon
trabajo|work;job|trabalho|travail|lavoro|Arbeit
familia|family|família|famille|famiglia|Familie
madre;mamá|mother;mom|mãe|mère|madre|Mutter
padre;papá|father;dad|pai|père|padre|Vater
hijo|son|filho|fils|figlio|Sohn
hija|daughter|filha|fille|figlia|Tochter
hermano|brother|irmão|frère|fratello|Bruder
hermana|sister|irmã|sœur;soeur|sorella|Schwester
amigo|friend|amigo|ami|amico|Freund
niño|boy;child|menino;criança|garçon;enfant|bambino|Junge;Kind
perro|dog|cachorro;cão|chien|cane|Hund
gato|cat|gato|chat|gatto|Katze
árbol|tree|árvore|arbre|albero|Baum
sol|sun|sol|soleil|sole|Sonne
luna|moon|lua|lune|luna|Mond
corazón|heart|coração|cœur;coeur|cuore|Herz
amor|love|amor|amour|amore|Liebe
libro|book|livro|livre|libro|Buch
escuela|school|escola|école|scuola|Schule
rojo|red|vermelho|rouge|rosso|rot
azul|blue|azul|bleu|blu|blau
verde|green|verde|vert|verde|grün
blanco|white|branco|blanc|bianco|weiß
negro|black|preto|noir|nero|schwarz
grande|big;large|grande|grand|grande|groß
pequeño|small;little|pequeno|petit|piccolo|klein
bueno|good|bom|bon|buono|gut
malo|bad|mau;ruim|mauvais|cattivo|schlecht
hoy|today|hoje|aujourd'hui|oggi|heute
mañana|tomorrow|amanhã|demain|domani|morgen
ayer|yesterday|ontem|hier|ieri|gestern
izquierda|left|esquerda|gauche|sinistra|links
derecha|right|direita|droite|destra|rechts
`;

const KEY: Record<Tongue, RegExp> = {
  es: /^(?:espanol|castellano|spanish|espanhol|es)$/,
  en: /^(?:ingles|english|en)$/,
  pt: /^(?:portugues|portuguese|brasileno|brasileiro|pt)$/,
  fr: /^(?:frances|french|fr)$/,
  it: /^(?:italiano|italian|it)$/,
  de: /^(?:aleman|german|alemao|de)$/,
};
const TONGUE_NAME: Record<Tongue, Record<Lang, string>> = {
  es: { es: "español", en: "Spanish", pt: "espanhol" },
  en: { es: "inglés", en: "English", pt: "inglês" },
  pt: { es: "portugués", en: "Portuguese", pt: "português" },
  fr: { es: "francés", en: "French", pt: "francês" },
  it: { es: "italiano", en: "Italian", pt: "italiano" },
  de: { es: "alemán", en: "German", pt: "alemão" },
};

interface Entry {
  forms: Record<Tongue, string[]>;
  keys: Record<Tongue, string[]>;
}
const key = (s: string): string => plain(s).replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
let entries: Entry[] | null = null;
function all(): Entry[] {
  if (entries) return entries;
  entries = TABLE.trim().split("\n").map((line) => {
    const cols = line.split("|");
    if (cols.length !== TONGUES.length) throw new Error(`frasario: ${line}`);
    const forms = {} as Record<Tongue, string[]>;
    const keys = {} as Record<Tongue, string[]>;
    TONGUES.forEach((t, i) => {
      forms[t] = cols[i].split(";").map((x) => x.trim());
      keys[t] = forms[t].map(key);
    });
    return { forms, keys };
  });
  return entries;
}
/** Para las pruebas. */
export function phraseCount(): number {
  return all().length;
}

/** Palabras sueltas que, dichas solas a alguien, solo se entienden de una manera. */
const ALONE = new Set(["hola", "adios", "gracias", "por favor", "si", "no", "perdon", "ayuda", "bienvenido"]);

/**
 * La frase entera, tal cual, en otra de las lenguas de NIDO; null si no está.
 * Para el traductor cara a cara: una palabra suelta como «salud» o «mañana»
 * tiene más de un sentido, así que solo valen las que no dejan duda.
 */
export function phrasePair(raw: string, from: Lang, to: Lang): string | null {
  const said = key(raw);
  if (!said || from === to) return null;
  const hit = all().find((e) => e.keys[from].includes(said));
  if (!hit || (!said.includes(" ") && !ALONE.has(hit.keys.es[0]!))) return null;
  return hit.forms[to][0]!;
}

function tongue(word: string): Tongue | null {
  const w = key(word);
  return TONGUES.find((t) => KEY[t].test(w)) ?? null;
}

/** «¿Qué significa thank you?»: de otra lengua a la de quien pregunta. */
const MEANS: Record<Lang, RegExp> = {
  es: /^(?:que (?:significa|quiere decir)|traduce(?:me)?) (.+?)(?: (?:en|al) espanol)?$/,
  en: /^(?:what (?:does|do) (.+?) mean(?: in english)?|translate (.+?)(?: (?:to|into) english)?)$/,
  pt: /^(?:o que (?:significa|quer dizer)|traduza) (.+?)(?: (?:em|para o) portugues)?$/,
};

const ASK: Record<Lang, Array<{ re: RegExp; what: number; to: number }>> = {
  es: [
    { re: /^(?:como se (?:dice|dise|escribe|traduce)|como (?:digo|puedo decir|decir)|que es|traduce(?:me)?|traducir|traduccion de|dime|di) (.+?) (?:al|en|a) (?:el )?(ingles|espanol|portugues|frances|italiano|aleman|castellano)$/, what: 1, to: 2 },
    { re: /^(?:traduce(?:me)?|traducir|pasa(?:me)?) (?:al|a|en) (ingles|espanol|portugues|frances|italiano|aleman)[:,]? (.+)$/, what: 2, to: 1 },
    { re: /^(?:como se (?:dice|escribe) en|en) (ingles|espanol|portugues|frances|italiano|aleman) (.+)$/, what: 2, to: 1 },
  ],
  en: [
    { re: /^(?:how (?:do (?:you|i)|to) say|whats|what is|translate|say) (.+?) (?:in|to|into) (english|spanish|portuguese|french|italian|german)$/, what: 1, to: 2 },
    { re: /^translate (?:to|into) (english|spanish|portuguese|french|italian|german)[:,]? (.+)$/, what: 2, to: 1 },
    { re: /^whats the (english|spanish|portuguese|french|italian|german) (?:word )?for (.+)$/, what: 2, to: 1 },
  ],
  pt: [
    { re: /^(?:como (?:se )?(?:diz|fala|escreve|digo|traduz)|o que e|traduz(?:a|ir)?|traducao de|diga) (.+?) (?:em|para o|para|pro|no) (ingles|espanhol|portugues|frances|italiano|alemao)$/, what: 1, to: 2 },
    { re: /^traduz(?:a|ir)? (?:para o|para|em) (ingles|espanhol|portugues|frances|italiano|alemao)[:,]? (.+)$/, what: 2, to: 1 },
  ],
};

/** «¿Cómo se dice buenos días en francés?» con el frasario, o null si la frase no está. */
export function phraseAnswer(raw: string, uiLang: Lang): { lang: Lang; text: string } | null {
  if (raw.length > 140 || raw.includes("\n")) return null;
  const p = plain(raw.replace(/[«»“”"]/g, " "));
  for (const l of [uiLang, ...LANGS.filter((x) => x !== uiLang)]) {
    const s = strip(p, l);
    for (const { re, what, to } of ASK[l]) {
      const m = re.exec(s);
      if (!m) continue;
      const target = tongue(m[to]);
      const said = key(m[what].replace(/^(?:la palabra|la frase|the word|the phrase|a palavra|a frase) /, ""));
      if (!target || !said) continue;
      for (const from of [l as Tongue, ...TONGUES.filter((t) => t !== l)]) {
        if (from === target) continue;
        const bare = (x: string) => x.replace(/^(?:el|la|los|las|un|una|the|a|an|o|os|as|um|uma|le|les|il|lo|der|die|das) /, "");
        const hit = all().find((e) => e.keys[from].includes(said)) ?? all().find((e) => e.keys[from].includes(bare(said)));
        if (!hit) continue;
        const [main, ...others] = hit.forms[target];
        const name = TONGUE_NAME[target][l];
        const also = others.length > 0 ? tr(l, ` También: ${others.map((x) => `«${x}»`).join(", ")}.`, ` Also: ${others.map((x) => `“${x}”`).join(", ")}.`, ` Também: ${others.map((x) => `«${x}»`).join(", ")}.`) : "";
        return { lang: l, text: tr(l, `En ${name}: **${main}**.${also}`, `In ${name}: **${main}**.${also}`, `Em ${name}: **${main}**.${also}`).replace(/([?!])\*\*\./, "$1**") };
      }
      return null;
    }
    const means = MEANS[l].exec(s);
    if (means) {
      const said = key(means[1] ?? means[2]);
      // Lo que ya es de su lengua no se traduce: «qué significa amor» es otra pregunta.
      if (all().some((e) => e.keys[l].includes(said))) return null;
      for (const from of TONGUES) {
        const hit = from === l ? undefined : all().find((e) => e.keys[from].includes(said));
        if (!hit) continue;
        const name = TONGUE_NAME[from][l];
        return { lang: l, text: tr(l, `Es ${name}: **${hit.forms[l][0]}**.`, `It's ${name}: **${hit.forms[l][0]}**.`, `É ${name}: **${hit.forms[l][0]}**.`).replace(/([?!])\*\*\./, "$1**") };
      }
    }
  }
  return null;
}
