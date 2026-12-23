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
import type { Place } from "../../maps/places";
import { LANGS, plain, strip, tr, type Lang } from "./text";

export type MapQuestion =
  | { kind: "where"; lang: Lang }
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

/** Clases del mapa y cómo se las llama. La clave es la de `mapScreen.poi`. */
const POI_WORDS: ReadonlyArray<{ poi: string; es: RegExp; en: RegExp; pt: RegExp }> = [
  { poi: "hospital", es: /^(?:hospital(?:es)?|urgencias|sala de (?:urgencias|emergencias?))$/, en: /^(?:hospitals?|emergency rooms?|er)$/, pt: /^(?:hospita(?:l|is)|pronto socorro|emergencia)$/ },
  { poi: "clinic", es: /^(?:clinicas?|centros? de salud|consultorios?|ambulatorios?|doctor|medico)$/, en: /^(?:clinics?|health centers?|urgent care|doctors?)$/, pt: /^(?:clinicas?|postos? de saude|ubs|medico)$/ },
  { poi: "pharmacy", es: /^(?:farmacias?|boticas?)$/, en: /^(?:pharmac(?:y|ies)|drug ?stores?|chemists?)$/, pt: /^(?:farmacias?|drogarias?)$/ },
  { poi: "defibrillator", es: /^(?:desfibrilador(?:es)?|dea)$/, en: /^(?:defibrillators?|aeds?)$/, pt: /^(?:desfibrilador(?:es)?|dea)$/ },
  { poi: "police", es: /^(?:policia|comisarias?|estacion(?:es)? de policia|delegacion de policia)$/, en: /^(?:police(?: stations?)?)$/, pt: /^(?:policia|delegacias?(?: de policia)?)$/ },
  { poi: "fire_station", es: /^(?:bomberos|estacion(?:es)? de bomberos)$/, en: /^(?:fire ?(?:stations?|house|department))$/, pt: /^(?:bombeiros|corpo de bombeiros)$/ },
  { poi: "drinking_water", es: /^(?:agua(?: potable)?|fuentes?(?: de agua)?|bebederos?)$/, en: /^(?:(?:drinking )?water(?: fountains?)?|drinking fountains?)$/, pt: /^(?:agua(?: potavel)?|bebedouros?)$/ },
  { poi: "shelter", es: /^(?:refugios?|albergues?)$/, en: /^(?:shelters?)$/, pt: /^(?:abrigos?)$/ },
  { poi: "assembly_point", es: /^(?:puntos? de (?:encuentro|reunion))$/, en: /^(?:assembly points?|meeting points?)$/, pt: /^(?:pontos? de encontro)$/ },
  { poi: "toilets", es: /^(?:banos?(?: publicos?)?|sanitarios?|aseos?|servicios|wc)$/, en: /^(?:(?:public )?(?:toilets?|restrooms?|bathrooms?)|wc)$/, pt: /^(?:banheiros?(?: publicos?)?|sanitarios?|wc)$/ },
  { poi: "fuel", es: /^(?:gasolineras?|gasolina|gasolinerias?|estacion(?:es)? de (?:servicio|gasolina)|bencineras?|grifos?)$/, en: /^(?:gas(?: stations?)?|petrol(?: stations?)?|fuel)$/, pt: /^(?:postos?(?: de (?:gasolina|combustivel))?|gasolina)$/ },
  { poi: "supermarket", es: /^(?:supermercados?|super|tiendas? de (?:comida|abarrotes)|abarrotes)$/, en: /^(?:supermarkets?|grocery(?: stores?)?|groceries)$/, pt: /^(?:supermercados?|mercados?|mercearias?)$/ },
  { poi: "airport", es: /^(?:aeropuertos?)$/, en: /^(?:airports?)$/, pt: /^(?:aeroportos?)$/ },
  { poi: "station", es: /^(?:estacion(?:es)?(?: de (?:tren|autobus|metro|camion|bus))?|central de autobuses)$/, en: /^(?:(?:train|bus|metro|subway) stations?)$/, pt: /^(?:estacao(?: de (?:trem|metro|onibus))?|rodoviaria)$/ },
  { poi: "park", es: /^(?:parques?)$/, en: /^(?:parks?)$/, pt: /^(?:parques?)$/ },
  { poi: "beach", es: /^(?:playas?)$/, en: /^(?:beach(?:es)?)$/, pt: /^(?:praias?)$/ },
  { poi: "museum", es: /^(?:museos?)$/, en: /^(?:museums?)$/, pt: /^(?:museus?)$/ },
  { poi: "school", es: /^(?:escuelas?|universidad(?:es)?|colegios?)$/, en: /^(?:schools?|universit(?:y|ies)|colleges?)$/, pt: /^(?:escolas?|universidades?)$/ },
  { poi: "mall", es: /^(?:centros? comercial(?:es)?|mall|mercados?|plaza comercial)$/, en: /^(?:(?:shopping )?malls?|markets?)$/, pt: /^(?:shoppings?|centro comercial)$/ },
  { poi: "library", es: /^(?:bibliotecas?)$/, en: /^(?:librar(?:y|ies))$/, pt: /^(?:bibliotecas?)$/ },
  { poi: "hotel", es: /^(?:hotel(?:es)?|moteles?|hospedaje)$/, en: /^(?:hotels?|motels?)$/, pt: /^(?:hote(?:l|is)|pousadas?)$/ },
  { poi: "bank", es: /^(?:bancos?|cajeros?(?: automaticos?)?)$/, en: /^(?:banks?|atms?|cash machines?)$/, pt: /^(?:bancos?|caixas? eletronicos?)$/ },
  { poi: "worship", es: /^(?:iglesias?|templos?|mezquitas?|sinagogas?)$/, en: /^(?:church(?:es)?|temples?|mosques?|synagogues?)$/, pt: /^(?:igrejas?|templos?)$/ },
  { poi: "food", es: /^(?:restaurantes?|cafes?|cafeterias?|lugar(?:es)? para comer|comida)$/, en: /^(?:restaurants?|cafes?|coffee shops?|places? to eat|food)$/, pt: /^(?:restaurantes?|cafes?|lanchonetes?|lugar(?:es)? para comer)$/ },
  { poi: "charging", es: /^(?:cargador(?:es)?(?: de coches?| electricos?)?)$/, en: /^(?:(?:ev |car )?charg(?:ers?|ing stations?))$/, pt: /^(?:carregador(?:es)?(?: de carros?)?)$/ },
  { poi: "parking", es: /^(?:estacionamientos?|parqueos?|aparcamientos?|parking)$/, en: /^(?:parking(?: lots?| garages?)?|car parks?)$/, pt: /^(?:estacionamentos?)$/ },
];

const ART: Record<Lang, RegExp> = {
  es: /^(?:(?:el|la|los|las|un|una|unos|unas|algun|alguna|al|a la|a los|a las|a el|a un|a una|a) )+/,
  en: /^(?:(?:the|a|an|some|any|to the|to) )+/,
  pt: /^(?:(?:o|a|os|as|um|uma|algum|alguma|ao|a|para o|para a|para|pro|pra) )+/,
};

function poiFor(words: string, l: Lang): string | null {
  const w = words.replace(ART[l], "").trim();
  return POI_WORDS.find((p) => p[l].test(w))?.poi ?? null;
}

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
