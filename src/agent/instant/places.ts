/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * places.ts (respuestas al momento): ciudades, estados y países con su huso
 * horario (nombre IANA) y sus coordenadas aproximadas.
 *
 * La hora de cada sitio NO sale de aquí: la calcula el teléfono con sus
 * propias reglas de husos (modules/nido-phone), que Android actualiza. Esta
 * tabla solo dice qué huso y qué punto le corresponden a cada nombre. Las
 * coordenadas sirven para la salida y la puesta del sol: medio grado de
 * error son dos minutos.
 *
 * Una línea por sitio: huso | lat,lon | es | en | pt | otros nombres.
 * Con en y pt vacíos, el nombre es el mismo en los tres idiomas.
 */
import type { Lang } from "./text";

export interface Place {
  zone: string;
  lat: number;
  lon: number;
  name: Record<Lang, string>;
}

const TABLE = `
America/New_York|40.7,-74.0|Nueva York|New York|Nova York|ny,nyc,nueva york city,new york city
America/New_York|38.9,-77.0|Washington D. C.|Washington, D.C.|Washington|washington dc,washington d c
America/New_York|25.8,-80.2|Miami|||
America/New_York|28.5,-81.4|Orlando|||
America/New_York|28.0,-82.0|Florida||Flórida|
America/New_York|27.9,-82.5|Tampa|||
America/New_York|33.7,-84.4|Atlanta|||georgia usa
America/New_York|42.4,-71.1|Boston|||massachusetts
America/New_York|40.0,-75.2|Filadelfia|Philadelphia|Filadélfia|pensilvania,pennsylvania
America/New_York|35.2,-80.8|Charlotte|||carolina del norte,north carolina
America/New_York|40.2,-74.7|Nueva Jersey|New Jersey|Nova Jersey|
America/Detroit|42.3,-83.0|Detroit|||michigan
America/New_York|40.0,-83.0|Ohio|||columbus,cleveland
America/Indiana/Indianapolis|39.8,-86.2|Indianápolis|Indianapolis|Indianápolis|indiana
America/Chicago|41.9,-87.6|Chicago|||illinois
America/Chicago|29.8,-95.4|Houston|||
America/Chicago|32.8,-96.8|Dallas|||
America/Chicago|29.4,-98.5|San Antonio|||
America/Chicago|30.3,-97.7|Austin|||
America/Chicago|31.0,-99.0|Texas|||tejas
America/Chicago|30.0,-90.1|Nueva Orleans|New Orleans|Nova Orleans|luisiana,louisiana
America/Chicago|45.0,-93.3|Mineápolis|Minneapolis|Minneapolis|minnesota
America/Chicago|36.2,-86.8|Nashville|||tennessee
America/Chicago|39.1,-94.6|Kansas City|||misuri,missouri,kansas
America/Chicago|35.5,-97.5|Oklahoma City|||oklahoma
America/Denver|39.7,-105.0|Denver|||colorado
America/Denver|31.8,-106.5|El Paso|||
America/Denver|35.1,-106.6|Albuquerque|||nuevo mexico,new mexico,novo mexico
America/Denver|40.8,-111.9|Salt Lake City|||utah
America/Boise|43.6,-116.2|Boise|||idaho
America/Phoenix|33.4,-112.1|Phoenix|||fenix
America/Phoenix|32.2,-110.9|Tucson|||
America/Phoenix|34.0,-111.5|Arizona|||
America/Los_Angeles|34.1,-118.2|Los Ángeles|Los Angeles|Los Angeles|la california
America/Los_Angeles|37.8,-122.4|San Francisco|||
America/Los_Angeles|32.7,-117.2|San Diego|||
America/Los_Angeles|37.0,-120.0|California||Califórnia|
America/Los_Angeles|36.2,-115.1|Las Vegas|||nevada
America/Los_Angeles|47.6,-122.3|Seattle|||
America/Los_Angeles|45.5,-122.7|Portland|||oregon
America/Anchorage|61.2,-149.9|Alaska||Alasca|anchorage
Pacific/Honolulu|21.3,-157.9|Hawái|Hawaii|Havaí|honolulu,hawai
America/Puerto_Rico|18.5,-66.1|Puerto Rico||Porto Rico|san juan,san juan de puerto rico
America/Toronto|43.7,-79.4|Toronto|||ontario
America/Toronto|45.5,-73.6|Montreal|||quebec
America/Toronto|45.4,-75.7|Ottawa|||
America/Vancouver|49.3,-123.1|Vancouver|||
America/Edmonton|51.0,-114.1|Calgary|||alberta,edmonton
America/Halifax|44.6,-63.6|Halifax|||
America/Mexico_City|19.4,-99.1|Ciudad de México|Mexico City|Cidade do México|cdmx,df,mexico df,mexico d f
America/Mexico_City|20.7,-103.4|Guadalajara|||jalisco
America/Monterrey|25.7,-100.3|Monterrey|||nuevo leon
America/Mexico_City|19.0,-98.2|Puebla|||
America/Mexico_City|21.1,-101.7|León|||guanajuato
America/Mexico_City|20.6,-100.4|Querétaro|||
America/Merida|21.0,-89.6|Mérida|||yucatan
America/Mexico_City|17.1,-96.7|Oaxaca|||
America/Mexico_City|16.9,-99.9|Acapulco|||
America/Mexico_City|19.2,-96.1|Veracruz|||
America/Cancun|21.2,-86.9|Cancún|||quintana roo,playa del carmen,tulum
America/Hermosillo|29.1,-111.0|Hermosillo|||sonora,nogales
America/Mazatlan|24.8,-107.4|Culiacán|||sinaloa
America/Mazatlan|23.2,-106.4|Mazatlán|||
America/Mazatlan|22.9,-109.9|Los Cabos|||cabo san lucas,la paz mexico,baja california sur
America/Chihuahua|28.6,-106.1|Chihuahua|||
America/Ciudad_Juarez|31.7,-106.5|Ciudad Juárez|||juarez
America/Tijuana|32.5,-117.0|Tijuana|||baja california,mexicali,ensenada
America/Guatemala|14.6,-90.5|Guatemala|||ciudad de guatemala
America/El_Salvador|13.7,-89.2|El Salvador|||san salvador
America/Tegucigalpa|14.1,-87.2|Honduras|||tegucigalpa,san pedro sula
America/Managua|12.1,-86.3|Nicaragua||Nicarágua|managua
America/Costa_Rica|9.9,-84.1|Costa Rica|||san jose de costa rica
America/Panama|9.0,-79.5|Panamá|Panama|Panamá|ciudad de panama
America/Belize|17.3,-88.8|Belice|Belize|Belize|
America/Havana|23.1,-82.4|Cuba|||la habana,havana
America/Havana|23.1,-82.4|La Habana|Havana|Havana|
America/Santo_Domingo|18.5,-69.9|República Dominicana|Dominican Republic|República Dominicana|santo domingo,dominicana
America/Port-au-Prince|18.5,-72.3|Haití|Haiti|Haiti|puerto principe
America/Jamaica|18.0,-76.8|Jamaica|||kingston
America/Bogota|4.7,-74.1|Colombia||Colômbia|
America/Bogota|4.7,-74.1|Bogotá|||
America/Bogota|6.2,-75.6|Medellín|||
America/Bogota|3.4,-76.5|Cali|||
America/Bogota|11.0,-74.8|Barranquilla|||cartagena
America/Caracas|10.5,-66.9|Venezuela|||
America/Caracas|10.5,-66.9|Caracas|||maracaibo
America/Caracas|10.2,-68.0|Valencia (Venezuela)|||valencia venezuela
America/Guayaquil|-0.2,-78.5|Ecuador||Equador|
America/Guayaquil|-0.2,-78.5|Quito|||
America/Guayaquil|-2.2,-79.9|Guayaquil|||
America/Lima|-12.0,-77.0|Perú|Peru|Peru|
America/Lima|-12.0,-77.0|Lima|||cusco,arequipa
America/La_Paz|-16.5,-68.1|Bolivia||Bolívia|la paz,la paz bolivia,santa cruz de la sierra
America/Santiago|-33.4,-70.7|Chile|||
America/Santiago|-33.4,-70.7|Santiago de Chile|Santiago|Santiago|santiago,valparaiso
America/Argentina/Buenos_Aires|-34.6,-58.4|Argentina|||
America/Argentina/Buenos_Aires|-34.6,-58.4|Buenos Aires|||
America/Argentina/Cordoba|-31.4,-64.2|Córdoba (Argentina)|||cordoba argentina,rosario
America/Argentina/Mendoza|-32.9,-68.8|Mendoza|||
America/Montevideo|-34.9,-56.2|Uruguay||Uruguai|montevideo
America/Asuncion|-25.3,-57.6|Paraguay||Paraguai|asuncion
America/Sao_Paulo|-23.5,-46.6|São Paulo|||sao paulo,san pablo
America/Sao_Paulo|-22.9,-43.2|Río de Janeiro|Rio de Janeiro|Rio de Janeiro|rio
America/Sao_Paulo|-15.8,-47.9|Brasilia||Brasília|
America/Sao_Paulo|-19.9,-43.9|Belo Horizonte|||minas gerais
America/Sao_Paulo|-25.4,-49.3|Curitiba|||
America/Sao_Paulo|-30.0,-51.2|Porto Alegre|||
America/Bahia|-13.0,-38.5|Salvador|||bahia,salvador de bahia
America/Fortaleza|-3.7,-38.5|Fortaleza|||ceara
America/Recife|-8.1,-34.9|Recife|||pernambuco
America/Manaus|-3.1,-60.0|Manaos|Manaus|Manaus|amazonas
America/Belem|-1.5,-48.5|Belém|||
Europe/Madrid|40.4,-3.7|Madrid|||
Europe/Madrid|41.4,2.2|Barcelona|||
Europe/Madrid|39.5,-0.4|Valencia|||
Europe/Madrid|37.4,-6.0|Sevilla|Seville|Sevilha|
Europe/Madrid|43.3,-2.9|Bilbao|||
Europe/Madrid|36.7,-4.4|Málaga|||
Atlantic/Canary|28.1,-15.4|Canarias|Canary Islands|Canárias|islas canarias,las palmas,tenerife
Europe/Lisbon|38.7,-9.1|Portugal|||
Europe/Lisbon|38.7,-9.1|Lisboa|Lisbon|Lisboa|
Europe/Lisbon|41.1,-8.6|Oporto|Porto|Porto|
Atlantic/Azores|37.7,-25.7|Azores||Açores|
Europe/London|51.5,-0.1|Reino Unido|United Kingdom|Reino Unido|uk,england,inglaterra,gran bretana,great britain
Europe/London|51.5,-0.1|Londres|London|Londres|
Europe/London|55.9,-3.2|Escocia|Scotland|Escócia|edimburgo,edinburgh
Europe/Dublin|53.3,-6.3|Irlanda|Ireland|Irlanda|dublin
Europe/Paris|48.9,2.4|Francia|France|França|
Europe/Paris|48.9,2.4|París|Paris|Paris|
Europe/Brussels|50.8,4.4|Bélgica|Belgium|Bélgica|bruselas,brussels,bruxelas
Europe/Amsterdam|52.4,4.9|Países Bajos|Netherlands|Países Baixos|holanda,holland,the netherlands
Europe/Amsterdam|52.4,4.9|Ámsterdam|Amsterdam|Amsterdã|
Europe/Berlin|52.5,13.4|Alemania|Germany|Alemanha|
Europe/Berlin|52.5,13.4|Berlín|Berlin|Berlim|
Europe/Berlin|48.1,11.6|Múnich|Munich|Munique|
Europe/Berlin|50.1,8.7|Fráncfort|Frankfurt|Frankfurt|
Europe/Zurich|47.4,8.5|Suiza|Switzerland|Suíça|zurich,ginebra,geneva,berna
Europe/Vienna|48.2,16.4|Austria||Áustria|viena,vienna
Europe/Rome|41.9,12.5|Italia|Italy|Itália|
Europe/Rome|41.9,12.5|Roma|Rome|Roma|
Europe/Rome|45.5,9.2|Milán|Milan|Milão|
Europe/Rome|41.9,12.5|Vaticano|Vatican City|Vaticano|
Europe/Athens|38.0,23.7|Grecia|Greece|Grécia|atenas,athens
Europe/Copenhagen|55.7,12.6|Dinamarca|Denmark|Dinamarca|copenhague,copenhagen
Europe/Oslo|59.9,10.8|Noruega|Norway|Noruega|oslo
Europe/Stockholm|59.3,18.1|Suecia|Sweden|Suécia|estocolmo,stockholm
Europe/Helsinki|60.2,24.9|Finlandia|Finland|Finlândia|helsinki
Atlantic/Reykjavik|64.1,-21.9|Islandia|Iceland|Islândia|reikiavik,reykjavik
Europe/Warsaw|52.2,21.0|Polonia|Poland|Polônia|varsovia,warsaw
Europe/Prague|50.1,14.4|República Checa|Czech Republic|República Tcheca|praga,prague,chequia,czechia
Europe/Budapest|47.5,19.0|Hungría|Hungary|Hungria|budapest
Europe/Bucharest|44.4,26.1|Rumania|Romania|Romênia|bucarest,bucharest
Europe/Sofia|42.7,23.3|Bulgaria||Bulgária|sofia
Europe/Belgrade|44.8,20.5|Serbia||Sérvia|belgrado,belgrade
Europe/Zagreb|45.8,16.0|Croacia|Croatia|Croácia|zagreb
Europe/Kyiv|50.5,30.5|Ucrania|Ukraine|Ucrânia|kiev,kyiv
Europe/Moscow|55.8,37.6|Moscú|Moscow|Moscou|
Europe/Istanbul|41.0,29.0|Turquía|Turkey|Turquia|ankara
Europe/Istanbul|41.0,29.0|Estambul|Istanbul|Istambul|
Asia/Jerusalem|31.8,35.2|Israel|||jerusalen,jerusalem,tel aviv
Asia/Dubai|25.2,55.3|Dubái|Dubai|Dubai|emiratos arabes,emiratos arabes unidos,united arab emirates,uae,abu dabi,abu dhabi
Asia/Riyadh|24.7,46.7|Arabia Saudita|Saudi Arabia|Arábia Saudita|arabia saudi,riad,riyadh,la meca,mecca
Asia/Qatar|25.3,51.5|Catar|Qatar|Catar|qatar,doha
Asia/Tehran|35.7,51.4|Irán|Iran|Irã|teheran,tehran
Asia/Baghdad|33.3,44.4|Irak|Iraq|Iraque|bagdad,baghdad,iraq
Asia/Beirut|33.9,35.5|Líbano|Lebanon|Líbano|beirut
Asia/Damascus|33.5,36.3|Siria|Syria|Síria|damasco
Asia/Kabul|34.5,69.2|Afganistán|Afghanistan|Afeganistão|kabul
Asia/Karachi|24.9,67.0|Pakistán|Pakistan|Paquistão|karachi,islamabad
Asia/Kolkata|28.6,77.2|India||Índia|nueva delhi,new delhi,delhi,bombay,mumbai,calcuta,bangalore
Asia/Kathmandu|27.7,85.3|Nepal|||katmandu,kathmandu
Asia/Dhaka|23.8,90.4|Bangladés|Bangladesh|Bangladesh|bangladesh,daca,dhaka
Asia/Bangkok|13.8,100.5|Tailandia|Thailand|Tailândia|bangkok
Asia/Ho_Chi_Minh|21.0,105.8|Vietnam||Vietnã|hanoi,ho chi minh
Asia/Kuala_Lumpur|3.1,101.7|Malasia|Malaysia|Malásia|kuala lumpur
Asia/Singapore|1.4,103.8|Singapur|Singapore|Singapura|
Asia/Jakarta|-6.2,106.8|Yakarta|Jakarta|Jacarta|
Asia/Makassar|-8.4,115.2|Bali|||
Asia/Manila|14.6,121.0|Filipinas|Philippines|Filipinas|manila,the philippines
Asia/Shanghai|39.9,116.4|China|||pekin,beijing,pequim
Asia/Shanghai|31.2,121.5|Shanghái|Shanghai|Xangai|
Asia/Hong_Kong|22.3,114.2|Hong Kong|||
Asia/Taipei|25.0,121.6|Taiwán|Taiwan|Taiwan|taipei
Asia/Seoul|37.6,127.0|Corea del Sur|South Korea|Coreia do Sul|corea,korea,coreia,seul,seoul
Asia/Pyongyang|39.0,125.8|Corea del Norte|North Korea|Coreia do Norte|pyongyang
Asia/Tokyo|35.7,139.7|Japón|Japan|Japão|
Asia/Tokyo|35.7,139.7|Tokio|Tokyo|Tóquio|
Asia/Tokyo|34.7,135.5|Osaka|||kioto,kyoto,quioto
Asia/Almaty|43.2,76.9|Kazajistán|Kazakhstan|Cazaquistão|almaty
Australia/Sydney|-33.9,151.2|Sídney|Sydney|Sydney|
Australia/Melbourne|-37.8,145.0|Melbourne|||
Australia/Brisbane|-27.5,153.0|Brisbane|||
Australia/Perth|-31.9,115.9|Perth|||
Pacific/Auckland|-36.8,174.8|Nueva Zelanda|New Zealand|Nova Zelândia|auckland,wellington
Pacific/Fiji|-18.1,178.4|Fiyi|Fiji|Fiji|
Africa/Cairo|30.0,31.2|Egipto|Egypt|Egito|el cairo,cairo
Africa/Casablanca|33.6,-7.6|Marruecos|Morocco|Marrocos|casablanca,marrakech,rabat
Africa/Algiers|36.8,3.1|Argelia|Algeria|Argélia|argel
Africa/Tunis|36.8,10.2|Túnez|Tunisia|Tunísia|
Africa/Lagos|6.5,3.4|Nigeria||Nigéria|lagos
Africa/Accra|5.6,-0.2|Ghana||Gana|acra
Africa/Dakar|14.7,-17.5|Senegal|||dakar
Africa/Nairobi|-1.3,36.8|Kenia|Kenya|Quênia|nairobi
Africa/Addis_Ababa|9.0,38.8|Etiopía|Ethiopia|Etiópia|
Africa/Johannesburg|-26.2,28.0|Sudáfrica|South Africa|África do Sul|johannesburgo,johannesburg,ciudad del cabo,cape town
Africa/Luanda|-8.8,13.2|Angola|||luanda
Africa/Maputo|-25.9,32.6|Mozambique||Moçambique|maputo
Atlantic/Cape_Verde|14.9,-23.5|Cabo Verde|Cape Verde|Cabo Verde|
Africa/Malabo|3.8,8.8|Guinea Ecuatorial|Equatorial Guinea|Guiné Equatorial|malabo
`;

/** Países con varios husos: se contesta con sus ciudades más conocidas. */
const MANY: Array<{ names: Record<Lang, string>; keys: string[]; cities: string[] }> = [
  { names: { es: "Estados Unidos", en: "the United States", pt: "Estados Unidos" }, keys: ["estados unidos", "eeuu", "ee uu", "ee. uu", "usa", "us", "eua", "united states", "the united states", "the us", "the usa", "america"], cities: ["Nueva York", "Chicago", "Denver", "Phoenix", "Los Ángeles"] },
  { names: { es: "México", en: "Mexico", pt: "México" }, keys: ["mexico"], cities: ["Ciudad de México", "Cancún", "Hermosillo", "Tijuana"] },
  { names: { es: "Canadá", en: "Canada", pt: "Canadá" }, keys: ["canada"], cities: ["Toronto", "Calgary", "Vancouver"] },
  { names: { es: "España", en: "Spain", pt: "Espanha" }, keys: ["espana", "spain", "espanha"], cities: ["Madrid", "Canarias"] },
  { names: { es: "Brasil", en: "Brazil", pt: "Brasil" }, keys: ["brasil", "brazil"], cities: ["São Paulo", "Manaos"] },
  { names: { es: "Rusia", en: "Russia", pt: "Rússia" }, keys: ["rusia", "russia"], cities: ["Moscú"] },
  { names: { es: "Australia", en: "Australia", pt: "Austrália" }, keys: ["australia"], cities: ["Sídney", "Brisbane", "Perth"] },
  { names: { es: "Indonesia", en: "Indonesia", pt: "Indonésia" }, keys: ["indonesia"], cities: ["Yakarta", "Bali"] },
];

const key = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.,']/g, "").replace(/\s+/g, " ").trim();

let index: Map<string, Place> | null = null;
function table(): Map<string, Place> {
  if (index) return index;
  const map = new Map<string, Place>();
  for (const line of TABLE.trim().split("\n")) {
    const [zone, ll, es, en, pt, alias] = line.split("|");
    const [lat, lon] = ll.split(",").map(Number);
    const p: Place = { zone, lat, lon, name: { es, en: en || es, pt: pt || es } };
    for (const n of [es, en, pt, ...(alias ? alias.split(",") : [])]) {
      if (n) {
        const k = key(n);
        // Manda la primera línea que nombra el sitio.
        if (!map.has(k)) map.set(k, p);
      }
    }
  }
  index = map;
  return map;
}

/** Un sitio por su nombre, o null. */
export function findPlace(raw: string): Place | null {
  const k = key(raw).replace(/^(?:la ciudad de|ciudad de|the city of|a cidade de|el estado de|the state of|la|el|the|o|a)\s+(?=\S)/, (m, off, whole) => (table().has(whole) ? m : ""));
  return table().get(k) ?? table().get(key(raw)) ?? null;
}

/** Un país con varios husos, con sus ciudades. */
export function findMany(raw: string): { name: Record<Lang, string>; places: Place[] } | null {
  const k = key(raw);
  const m = MANY.find((x) => x.keys.includes(k));
  if (!m) return null;
  return { name: m.names, places: m.cities.map((c) => table().get(key(c))!).filter(Boolean) };
}

/** El sitio de la tabla que mejor representa un huso (para el sol «de aquí»). */
export function placeOfZone(zone: string): Place | null {
  const city = key(zone.split("/").pop()!.replace(/_/g, " "));
  const own = table().get(city);
  if (own && own.zone === zone) return own;
  for (const p of table().values()) if (p.zone === zone) return p;
  return null;
}

/** Para las pruebas: todos los sitios. */
export function allPlaces(): Place[] {
  return [...new Set(table().values())];
}
