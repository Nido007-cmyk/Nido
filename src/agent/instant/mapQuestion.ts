/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * mapQuestion.ts: lo que se le pregunta al mapa desde el chat. «¿Dónde
 * estoy?», «farmacia más cercana», «cómo llego al aeropuerto», «abre el
 * mapa». Aquí solo se entiende la frase y se escribe la respuesta; el GPS y
 * el mapa los pone mapTurn.ts.
 */
import { formatDistance } from "../../maps/distance";
import { signedDelta } from "../../maps/heading";
import { kindAsked } from "../../maps/kindWords";
import type { Place } from "../../maps/places";
import { LANGS, plain, strip, tr, type Lang } from "./text";

/** Los cuatro rumbos que se pueden preguntar: «¿dónde está el norte?». */
export type AskedCardinal = "n" | "e" | "s" | "w";

export type MapQuestion =
  | { kind: "where"; lang: Lang }
  /** La brújula desde el chat: hacia dónde queda un rumbo, o hacia dónde se mira (`want` null). */
  | { kind: "heading"; want: AskedCardinal | null; lang: Lang }
  | { kind: "open"; lang: Lang }
  | { kind: "nearest"; poi: string; asked: string; lang: Lang }
  | {
      kind: "go";
      /** Lo que se busca, sin artículos ni acentos. */
      name: string;
      /** Lo mismo como lo escribió la persona, para repetírselo. */
      said: string;
      poi: string | null;
      lang: Lang;
    };

const ART: Record<Lang, RegExp> = {
  es: /^(?:(?:el|la|los|las|un|una|unos|unas|algun|alguna|al|a la|a los|a las|a el|a un|a una|a) )+/,
  en: /^(?:(?:the|a|an|some|any|to the|to) )+/,
  pt: /^(?:(?:o|a|os|as|um|uma|algum|alguma|ao|a|para o|para a|para|pro|pra) )+/,
};

const poiFor = (words: string, l: Lang): string | null => kindAsked(words.replace(ART[l], "").trim(), l);

const WHERE: Record<Lang, RegExp> = {
  es: /^(?:donde (?:estoy|me encuentro)(?: ahora)?|en que (?:calle|lugar|ciudad|parte|sitio) (?:estoy|me encuentro)|(?:dame |dime |cuales son )?mis coordenadas|(?:cual es |dime |dame )?mi ubicacion(?: actual)?|cual es mi (?:direccion|posicion)(?: actual)?|donde estoy parado)$/,
  en: /^(?:where am i(?: right now| now)?|whats? (?:is )?my (?:current )?(?:location|position|address|coordinates)|what are my coordinates|my (?:location|coordinates)|what (?:street|city|place) am i (?:on|in|at))$/,
  pt: /^(?:onde (?:estou|eu estou)(?: agora)?|em que (?:rua|lugar|cidade) (?:estou|eu estou)|(?:quais sao )?(?:as )?minhas coordenadas|(?:qual e )?(?:a )?minha localizacao(?: atual)?)$/,
};
const OPEN: Record<Lang, RegExp> = {
  es: /^(?:(?:abre|abreme|muestra|muestrame|ensename|pon|quiero ver|ver|ve a|ir a|entra a)(?:me)? )?(?:el |la |los )?(?:mapas?|brujula|mapa y brujula)(?: sin (?:internet|conexion))?$/,
  en: /^(?:(?:open|show|show me|launch|go to|see) )?(?:the |my )?(?:maps?|compass|offline maps?)$/,
  pt: /^(?:(?:abr[ae]|mostr[ae](?:-me)?|quero ver|ver) )?(?:o |a )?(?:mapas?|bussola)$/,
};
/**
 * La brújula desde el chat (idea de BOAR #160, escrita a nuestra manera):
 * «¿hacia dónde queda el norte?», «which way is north», «pra qual lado
 * fica o norte?», y «¿hacia dónde estoy mirando?». Frases enteras: «el
 * norte de México» o «o Norte Shopping» no son la brújula y siguen su camino.
 */
const CARD: Record<Lang, Record<string, AskedCardinal>> = {
  es: { norte: "n", sur: "s", este: "e", oriente: "e", oeste: "w", poniente: "w" },
  en: { north: "n", south: "s", east: "e", west: "w" },
  pt: { norte: "n", sul: "s", leste: "e", este: "e", oeste: "w" },
};
const HEADING_ASK: Record<Lang, RegExp> = {
  es: /^(?:(?:hacia |para |por )?donde (?:queda|esta|cae)|(?:hacia |para |de |por )?(?:que|cual) lado (?:queda|esta|cae)|en que direccion (?:queda|esta)) (?:el )?(norte|sur|este|oeste|oriente|poniente)(?: desde aqui)?$/,
  en: /^(?:(?:which|what) (?:way|direction)s?(?: is)?|wheres?(?: is)?) (north|south|east|west)(?: from here)?$/,
  pt: /^(?:(?:pra|para) (?:onde|que lado|qual lado) fica|onde fica|de que lado fica|(?:pra|para) onde e|qual e o lado d[oe]) (?:o )?(norte|sul|leste|este|oeste)(?: daqui)?$/,
};
const HEADING_FACING: Record<Lang, RegExp> = {
  es: /^(?:(?:hacia |para |a )?donde (?:estoy mirando|miro|estoy viendo|apunta el telefono)|(?:hacia |para )?(?:que|cual) (?:lado|direccion) (?:estoy mirando|miro|estoy viendo)|en que direccion (?:estoy mirando|miro))$/,
  en: /^(?:(?:which|what) (?:way|direction) am i (?:facing|looking|pointing|heading)|where am i (?:facing|looking))$/,
  pt: /^(?:(?:pra|para) (?:onde|que lado|qual lado) (?:eu )?(?:estou|to|tou) (?:virad[oa]|olhando)|(?:em )?qual direcao (?:eu )?(?:estou|to|tou) (?:olhando|virad[oa]))$/,
};

/** «farmacia cerca», «la farmacia más cercana», «hay una farmacia por aquí». */
const NEAR: Record<Lang, RegExp[]> = {
  es: [
    /^(?:(?:busca|buscame|encuentra|encuentrame|dime|muestrame|donde (?:esta|estan|hay|queda|quedan|encuentro|puedo (?:encontrar|conseguir|comprar|cargar))|hay|cual es|cuales son|necesito|quiero|que|existe) )?(.+?) (?:mas )?(?:cercan[oa]s?|proxim[oa]s?)(?: (?:a mi|de mi|de aqui|a mi ubicacion))?$/,
    /^(?:(?:busca|buscame|encuentra|encuentrame|dime|muestrame|donde (?:hay|esta|estan|queda|encuentro|puedo (?:encontrar|conseguir|comprar|cargar))|hay|necesito|quiero|que|existe) )?(.+?) (?:mas )?(?:cerca(?: de (?:mi|aqui|donde estoy))?|por aqui(?: cerca)?|por la zona|en la zona|a la redonda)$/,
    /^donde (?:hay|puedo (?:encontrar|conseguir|cargar)|encuentro|queda|esta) (.+)$/,
    /^(?:busca|buscame|encuentra|encuentrame|localiza) (?:una? |el |la )(.+)$/,
  ],
  en: [
    /^(?:(?:find|find me|show me|wheres?(?: is| are)?|what is|whats|is there|are there|i need|look for|search for) )?(?:the |a |an |any )?(?:nearest|closest) (.+?)(?: to me| from here)?$/,
    /^(?:(?:find|find me|show me|where(?: is| are)|is there|are there|i need|look for|search for|any) )?(.+?) (?:near(?: me| here|by)|close to me|close by|around here|around me)$/,
    /^where can i (?:find|get|buy) (.+)$/,
    /^(?:find|find me|show me|search for|look for|locate) (?:an? |the |some )(.+)$/,
  ],
  pt: [
    /^(?:(?:busque|procure|encontre|me mostre|onde (?:fica|ficam|tem|ha|esta|encontro|posso encontrar)|tem|ha|qual e|preciso de|quero) )?(.+?) (?:mais )?(?:proxim[oa]s?)(?: (?:de mim|daqui))?$/,
    /^(?:(?:busque|procure|encontre|me mostre|onde (?:fica|tem|ha|esta|encontro|posso encontrar)|tem|ha|preciso de|quero) )?(.+?) (?:mais )?(?:(?:aqui )?perto(?: de mim| daqui)?|por aqui(?: perto)?|por perto)$/,
    /^onde (?:tem|ha|posso encontrar|encontro|fica) (.+)$/,
    /^(?:busque|busca|procure|procura|encontre|localize) (?:uma? |o |a )(.+)$/,
  ],
};
const GO: Record<Lang, RegExp[]> = {
  es: [
    /^(?:como (?:llego|llegar|se llega|voy|puedo llegar|le hago para llegar)|llevame|navega|navegar|guiame) (?:hasta |hacia |para )?((?:al?|para) .+|.+)$/,
    /^(?:(?:dame |quiero |muestrame |trazame )?(?:la |una )?ruta|(?:dame )?(?:las )?(?:indicaciones|direcciones)(?: para llegar)?) (?:hasta|hacia|para(?: ir)?|al?) (.+)$/,
    /^(?:a que distancia (?:esta|estoy de)|que tan lejos (?:esta|estoy de|queda)|cuanto falta para llegar|que tan lejos estoy) (.+)$/,
  ],
  en: [
    /^(?:how (?:do i|can i|to) get|take me|navigate(?: me)?|guide me|(?:give me |show me |get )?(?:the )?(?:directions?|route)) to (.+)$/,
    /^how far (?:is|away is|am i from) (.+?)(?: from here)?$/,
  ],
  pt: [
    /^(?:como (?:chego|chegar|eu chego|vou|faco para chegar)|me lev[ae]|navegu?e|navegar|me guie) (?:ate |para )?(.+)$/,
    /^(?:(?:me de |quero |mostre )?(?:a |uma )?rota) (?:ate|para|ao|a) (.+)$/,
    /^(?:a que distancia (?:fica|esta)|quao longe (?:fica|esta)) (.+)$/,
  ],
};
/** Lo que no es un sitio: «cómo llego a fin de mes», «how do I get to sleep». */
const NOT_PLACE =
  /^(?:(?:a |al )?(?:fin de mes|(?:ser|estar|tener|hacer|saber|dormir|vivir|poder)(?: .+)?|cama|mi (?:meta|objetivo|peso)|la (?:meta|conclusion|cima|fama)|un acuerdo|(?:la )?luna|marte|(?:el )?sol|(?:la )?tierra)|(?:to )?(?:sleep|bed|(?:the )?moon|mars|(?:the )?sun|be .+|know .+|(?:the )?point|(?:the )?top|rich|work on time)|(?:o |a )?(?:lua|sol|marte|fim do mes|ser .+))$/;

export function readMapQuestion(raw: string, uiLang: Lang): MapQuestion | null {
  if (!raw || raw.length > 120 || /[\n;]/.test(raw)) return null;
  const p = plain(raw);
  for (const l of [uiLang, ...LANGS.filter((x) => x !== uiLang)]) {
    const s = strip(p, l);
    if (WHERE[l].test(s)) return { kind: "where", lang: l };
    if (OPEN[l].test(s)) return { kind: "open", lang: l };
    const asked = HEADING_ASK[l].exec(s);
    if (asked) return { kind: "heading", want: CARD[l][asked[1]], lang: l };
    if (HEADING_FACING[l].test(s)) return { kind: "heading", want: null, lang: l };
    for (const re of NEAR[l]) {
      const m = re.exec(s);
      const poi = m ? poiFor(m[1], l) : null;
      if (m && poi) return { kind: "nearest", poi, asked: m[1].replace(ART[l], ""), lang: l };
    }
    for (const re of GO[l]) {
      const m = re.exec(s);
      if (!m) continue;
      const name = m[1].replace(/^(?:hasta|hacia|para) /, "").replace(ART[l], "").replace(/ (?:mas cercan[oa]|mais proxim[oa]|nearest)$/, "").trim();
      if (name.length < 3 || NOT_PLACE.test(m[1]) || NOT_PLACE.test(name)) continue;
      const poi = poiFor(name.replace(/^nearest |^closest /, ""), l);
      const words = raw.trim().replace(/[?!.¿¡\s]+$/, "").split(/\s+/);
      return { kind: "go", name, said: words.slice(-name.split(" ").length).join(" "), poi, lang: l };
    }
  }
  return null;
}

/** Los ocho rumbos, con su artículo. */
const TOWARDS: Record<Lang, readonly string[]> = {
  es: ["al norte", "al noreste", "al este", "al sureste", "al sur", "al suroeste", "al oeste", "al noroeste"],
  en: ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"],
  pt: ["ao norte", "a nordeste", "a leste", "a sudeste", "ao sul", "a sudoeste", "a oeste", "a noroeste"],
};
export function towards(bearing: number, l: Lang): string {
  return TOWARDS[l][Math.round((((bearing % 360) + 360) % 360) / 45) % 8];
}

/** «el noroeste», para «estás mirando al noroeste». */
const FACING: Record<Lang, readonly string[]> = {
  es: ["al norte", "al noreste", "al este", "al sureste", "al sur", "al suroeste", "al oeste", "al noroeste"],
  en: ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"],
  pt: ["o norte", "o nordeste", "o leste", "o sudeste", "o sul", "o sudoeste", "o oeste", "o noroeste"],
};
const CARD_NAME: Record<Lang, Record<AskedCardinal, string>> = {
  es: { n: "El norte", e: "El este", s: "El sur", w: "El oeste" },
  en: { n: "North", e: "East", s: "South", w: "West" },
  pt: { n: "O norte", e: "O leste", s: "O sul", w: "O oeste" },
};
const CARD_DEG: Record<AskedCardinal, number> = { n: 0, e: 90, s: 180, w: 270 };

/** Dónde queda un rumbo respecto de hacia dónde se mira. `rel` en grados, positivo a la derecha. */
export function sideOf(rel: number, l: Lang): string {
  const a = Math.abs(rel);
  const right = rel > 0;
  const side = right ? tr(l, "a tu derecha", "to your right", "à sua direita") : tr(l, "a tu izquierda", "to your left", "à sua esquerda");
  if (a <= 22.5) return tr(l, "delante de ti", "straight ahead", "bem à sua frente");
  if (a <= 67.5) return tr(l, `delante, ${side}`, `ahead, ${side}`, `à frente, ${side}`);
  if (a <= 112.5) return side;
  if (a <= 157.5) return tr(l, `detrás, ${side}`, `behind you, ${side}`, `atrás, ${side}`);
  return tr(l, "detrás de ti", "behind you", "atrás de você");
}

/**
 * La respuesta de la brújula. `deg` es el rumbo del borde de arriba del
 * teléfono. Con la brújula poco segura se pide el ocho para calibrarla.
 */
export function headingText(want: AskedCardinal | null, deg: number, shaky: boolean, l: Lang): string {
  const facing = FACING[l][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
  const facingLine = tr(l, `estás mirando ${facing}`, `you're facing ${facing}`, `você está olhando para ${facing}`);
  const lines: string[] = [];
  if (want === null) {
    lines.push(tr(l, `Estás mirando **${facing}**.`, `You're facing **${facing}**.`, `Você está olhando para **${facing}**.`));
  } else {
    const where = sideOf(signedDelta(deg, CARD_DEG[want]), l);
    lines.push(`${CARD_NAME[l][want]} ${tr(l, "queda", "is", "fica")} **${where}** (${facingLine}).`);
  }
  lines.push(tr(l, "Sostén el teléfono plano, con la parte de arriba hacia donde miras.", "Hold the phone flat, with its top pointing where you're looking.", "Segure o telefone deitado, com a parte de cima para onde você olha."));
  if (shaky) lines.push(tr(l, "La brújula está poco segura: mueve el teléfono dibujando un ocho y pregúntame otra vez.", "The compass isn't sure right now: move the phone in a figure eight and ask me again.", "A bússola está pouco segura: mexa o telefone desenhando um oito e pergunte de novo."));
  return lines.join("\n");
}

export interface FoundPlace extends Place {
  distanceM: number;
  bearingDeg: number;
}

/** «**Saint Mary's Hospital**, a 2.5 km al oeste». */
export function placeLine(p: FoundPlace, label: string, l: Lang): string {
  const name = `**${p.name || label}**`;
  const d = formatDistance(p.distanceM, l);
  const dir = towards(p.bearingDeg, l);
  return l === "en" ? `${name}, ${d} ${dir}` : `${name}, a ${d} ${dir}`;
}

export type MapFail = "permission" | "precise" | "off" | "none" | "timeout" | "no-map" | "outside" | "not-found";

/** Por qué no hay respuesta, y qué hacer. */
export function mapFailText(why: MapFail, l: Lang, extra: { map?: string; what?: string } = {}): string {
  switch (why) {
    case "permission":
      return tr(l, "Para eso necesito tu ubicación y ahora no tengo permiso. Vuelve a pedírmelo y toca «Permitir». Tu posición se queda en este teléfono.", "I need your location for that and I don't have permission. Ask me again and tap “Allow”. Your position stays on this phone.", "Para isso preciso da sua localização e não tenho permissão. Peça de novo e toque em «Permitir». Sua posição fica neste telefone.");
    case "precise":
      return tr(l, "Tengo solo tu ubicación aproximada, y el GPS necesita la precisa. En los ajustes de Android, abre los permisos de NIDO y elige «Usar ubicación precisa».", "I only have your approximate location, and GPS needs the precise one. In Android settings, open NIDO's permissions and choose “Use precise location”.", "Só tenho sua localização aproximada, e o GPS precisa da precisa. Nos ajustes do Android, abra as permissões do NIDO e escolha «Usar localização precisa».");
    case "off":
      return tr(l, "La ubicación del teléfono está apagada. Dime «abre los ajustes de ubicación» y enciéndela.", "Location is turned off on the phone. Say “open location settings” and turn it on.", "A localização do telefone está desligada. Diga «abra as configurações de localização» e ligue.");
    case "none":
      return tr(l, "Este aparato no tiene GPS, así que no puedo saber dónde estás.", "This device has no GPS, so I can't tell where you are.", "Este aparelho não tem GPS, então não consigo saber onde você está.");
    case "timeout":
      return tr(l, "El GPS todavía no te encuentra. Bajo techo tarda: acércate a una ventana o sal, y pídemelo otra vez.", "The GPS hasn't found you yet. It takes longer indoors: go near a window or outside, and ask me again.", "O GPS ainda não encontrou você. Dentro de casa demora: vá para perto de uma janela ou para fora e peça de novo.");
    case "no-map":
      return extra.map
        ? tr(l, `Para eso hace falta el mapa. Descarga «${extra.map}», que cubre donde estás: desde entonces funciona sin internet.`, `I need the map for that. Download “${extra.map}”, which covers where you are: after that it works without internet.`, `Para isso preciso do mapa. Baixe «${extra.map}», que cobre onde você está: depois funciona sem internet.`)
        : tr(l, "Todavía no hay un mapa de NIDO para esta zona. Sí puedo darte tus coordenadas: pregúntame «dónde estoy».", "There is no NIDO map for this area yet. I can still give you your coordinates: ask me “where am I”.", "Ainda não há um mapa do NIDO para esta área. Posso dar suas coordenadas: pergunte «onde estou».");
    case "outside":
      return tr(l, "Estás fuera del mapa que tienes descargado.", "You are outside the map you have downloaded.", "Você está fora do mapa que baixou.");
    case "not-found":
      return tr(l, `No encontré «${extra.what ?? ""}» en ${extra.map ?? "el mapa"}. Prueba con otra forma de escribirlo, o abre el mapa y toca el punto.`, `I didn't find “${extra.what ?? ""}” in ${extra.map ?? "the map"}. Try another spelling, or open the map and tap the spot.`, `Não encontrei «${extra.what ?? ""}» em ${extra.map ?? "o mapa"}. Tente outra forma de escrever, ou abra o mapa e toque no ponto.`);
  }
}
