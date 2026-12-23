/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * atlas.ts (respuestas al momento): capitales de los países y tabla
 * periódica. Son listas cerradas: contestarlas de memoria, exactas y al
 * instante, vale más que preguntárselas a un modelo pequeño.
 */
import { plain, tr, type Lang } from "./text";

/** país es|en|pt|otros nombres > capital es|en|pt (vacío: igual que en español) */
const CAPITALS = `
Afganistán|Afghanistan|Afeganistão|>Kabul||Cabul
Albania|Albania|Albânia|>Tirana||
Alemania|Germany|Alemanha|>Berlín|Berlin|Berlim
Andorra|Andorra|Andorra|>Andorra la Vieja|Andorra la Vella|Andorra-a-Velha
Angola|Angola|Angola|>Luanda||
Antigua y Barbuda|Antigua and Barbuda|Antígua e Barbuda|>Saint John's||
Arabia Saudita|Saudi Arabia|Arábia Saudita|arabia saudi>Riad|Riyadh|Riade
Argelia|Algeria|Argélia|>Argel|Algiers|Argel
Argentina|Argentina|Argentina|>Buenos Aires||
Armenia|Armenia|Armênia|>Ereván|Yerevan|Erevan
Australia|Australia|Austrália|>Canberra||Camberra
Austria|Austria|Áustria|>Viena|Vienna|Viena
Azerbaiyán|Azerbaijan|Azerbaijão|>Bakú|Baku|Baku
Bahamas|The Bahamas|Bahamas|bahamas>Nasáu|Nassau|Nassau
Bangladés|Bangladesh|Bangladesh|bangladesh>Daca|Dhaka|Daca
Barbados|Barbados|Barbados|>Bridgetown||
Baréin|Bahrain|Bahrein|bahrein>Manama||
Bélgica|Belgium|Bélgica|>Bruselas|Brussels|Bruxelas
Belice|Belize|Belize|>Belmopán|Belmopan|Belmopan
Benín|Benin|Benim|>Porto Novo|Porto-Novo|Porto Novo
Bielorrusia|Belarus|Bielorrússia|>Minsk||
Birmania|Myanmar|Mianmar|myanmar,burma>Naipyidó|Naypyidaw|Naipidau
Bolivia|Bolivia|Bolívia|>Sucre (y La Paz es la sede del gobierno)|Sucre (La Paz is the seat of government)|Sucre (La Paz é a sede do governo)
Bosnia y Herzegovina|Bosnia and Herzegovina|Bósnia e Herzegovina|bosnia>Sarajevo||
Botsuana|Botswana|Botsuana|>Gaborone||
Brasil|Brazil|Brasil|>Brasilia||Brasília
Brunéi|Brunei|Brunei|>Bandar Seri Begawan||
Bulgaria|Bulgaria|Bulgária|>Sofía|Sofia|Sófia
Burkina Faso|Burkina Faso|Burkina Faso|>Uagadugú|Ouagadougou|Uagadugu
Burundi|Burundi|Burundi|>Guitega|Gitega|Gitega
Bután|Bhutan|Butão|>Timbu|Thimphu|Timphu
Cabo Verde|Cape Verde|Cabo Verde|cabo verde>Praia||
Camboya|Cambodia|Camboja|>Nom Pen|Phnom Penh|Phnom Penh
Camerún|Cameroon|Camarões|>Yaundé||
Canadá|Canada|Canadá|>Ottawa||
Catar|Qatar|Catar|qatar>Doha||
Chad|Chad|Chade|>Yamena|N'Djamena|N'Djamena
Chile|Chile|Chile|>Santiago||
China|China|China|>Pekín|Beijing|Pequim
Chipre|Cyprus|Chipre|>Nicosia||Nicósia
Colombia|Colombia|Colômbia|>Bogotá||
Comoras|Comoros|Comores|>Moroni||
Corea del Norte|North Korea|Coreia do Norte|>Pionyang|Pyongyang|Pyongyang
Corea del Sur|South Korea|Coreia do Sul|corea,korea,coreia>Seúl|Seoul|Seul
Costa de Marfil|Ivory Coast|Costa do Marfim|cote divoire>Yamusukro|Yamoussoukro|Yamoussoukro
Costa Rica|Costa Rica|Costa Rica|>San José|San José|San José
Croacia|Croatia|Croácia|>Zagreb||
Cuba|Cuba|Cuba|>La Habana|Havana|Havana
Dinamarca|Denmark|Dinamarca|>Copenhague|Copenhagen|Copenhague
Dominica|Dominica|Dominica|>Roseau||
Ecuador|Ecuador|Equador|>Quito||
Egipto|Egypt|Egito|>El Cairo|Cairo|Cairo
El Salvador|El Salvador|El Salvador|salvador>San Salvador||
Emiratos Árabes Unidos|United Arab Emirates|Emirados Árabes Unidos|emiratos arabes,uae>Abu Dabi|Abu Dhabi|Abu Dhabi
Eritrea|Eritrea|Eritreia|>Asmara||
Eslovaquia|Slovakia|Eslováquia|>Bratislava||
Eslovenia|Slovenia|Eslovênia|>Liubliana|Ljubljana|Liubliana
España|Spain|Espanha|>Madrid||
Estados Unidos|United States|Estados Unidos|eeuu,ee uu,usa,us,eua,the united states,estados unidos de america>Washington D. C.|Washington, D.C.|Washington, D.C.
Estonia|Estonia|Estônia|>Tallin|Tallinn|Tallinn
Esuatini|Eswatini|Essuatíni|suazilandia,swaziland>Mbabane||
Etiopía|Ethiopia|Etiópia|>Adís Abeba|Addis Ababa|Adis Abeba
Filipinas|Philippines|Filipinas|the philippines>Manila||
Finlandia|Finland|Finlândia|>Helsinki||Helsinque
Fiyi|Fiji|Fiji|>Suva||
Francia|France|França|>París|Paris|Paris
Gabón|Gabon|Gabão|>Libreville||
Gambia|The Gambia|Gâmbia|gambia>Banjul||
Georgia|Georgia|Geórgia|>Tiflis|Tbilisi|Tbilisi
Ghana|Ghana|Gana|>Acra|Accra|Acra
Granada|Grenada|Granada|>Saint George's||
Grecia|Greece|Grécia|>Atenas|Athens|Atenas
Guatemala|Guatemala|Guatemala|>Ciudad de Guatemala|Guatemala City|Cidade da Guatemala
Guinea|Guinea|Guiné|>Conakri|Conakry|Conacri
Guinea-Bisáu|Guinea-Bissau|Guiné-Bissau|>Bisáu|Bissau|Bissau
Guinea Ecuatorial|Equatorial Guinea|Guiné Equatorial|>Malabo||
Guyana|Guyana|Guiana|>Georgetown||
Haití|Haiti|Haiti|>Puerto Príncipe|Port-au-Prince|Porto Príncipe
Honduras|Honduras|Honduras|>Tegucigalpa||
Hungría|Hungary|Hungria|>Budapest||Budapeste
India|India|Índia|>Nueva Delhi|New Delhi|Nova Délhi
Indonesia|Indonesia|Indonésia|>Yakarta (el país construye una capital nueva, Nusantara)|Jakarta (the country is building a new capital, Nusantara)|Jacarta (o país está construindo uma nova capital, Nusantara)
Irak|Iraq|Iraque|iraq>Bagdad|Baghdad|Bagdá
Irán|Iran|Irã|>Teherán|Tehran|Teerã
Irlanda|Ireland|Irlanda|>Dublín|Dublin|Dublin
Islandia|Iceland|Islândia|>Reikiavik|Reykjavik|Reykjavik
Italia|Italy|Itália|>Roma|Rome|Roma
Jamaica|Jamaica|Jamaica|>Kingston||
Japón|Japan|Japão|>Tokio|Tokyo|Tóquio
Jordania|Jordan|Jordânia|>Amán|Amman|Amã
Kazajistán|Kazakhstan|Cazaquistão|>Astaná|Astana|Astana
Kenia|Kenya|Quênia|kenya>Nairobi||Nairóbi
Kirguistán|Kyrgyzstan|Quirguistão|>Biskek|Bishkek|Bishkek
Kiribati|Kiribati|Kiribati|>Tarawa Sur|South Tarawa|Tarawa do Sul
Kuwait|Kuwait|Kuwait|>Ciudad de Kuwait|Kuwait City|Cidade do Kuwait
Laos|Laos|Laos|>Vientián|Vientiane|Vientiane
Lesoto|Lesotho|Lesoto|>Maseru||
Letonia|Latvia|Letônia|>Riga||
Líbano|Lebanon|Líbano|>Beirut||Beirute
Liberia|Liberia|Libéria|>Monrovia||Monróvia
Libia|Libya|Líbia|>Trípoli|Tripoli|Trípoli
Liechtenstein|Liechtenstein|Liechtenstein|>Vaduz||
Lituania|Lithuania|Lituânia|>Vilna|Vilnius|Vilnius
Luxemburgo|Luxembourg|Luxemburgo|>Luxemburgo|Luxembourg|Luxemburgo
Macedonia del Norte|North Macedonia|Macedônia do Norte|macedonia>Skopie|Skopje|Skopje
Madagascar|Madagascar|Madagascar|>Antananarivo||
Malasia|Malaysia|Malásia|>Kuala Lumpur||
Malaui|Malawi|Malaui|malawi>Lilongüe|Lilongwe|Lilongwe
Maldivas|Maldives|Maldivas|>Malé||
Malí|Mali|Mali|>Bamako||
Malta|Malta|Malta|>La Valeta|Valletta|Valeta
Marruecos|Morocco|Marrocos|>Rabat||
Mauricio|Mauritius|Maurício|>Port Louis||
Mauritania|Mauritania|Mauritânia|>Nuakchot|Nouakchott|Nouakchott
México|Mexico|México|>Ciudad de México|Mexico City|Cidade do México
Micronesia|Micronesia|Micronésia|>Palikir||
Moldavia|Moldova|Moldávia|>Chisináu|Chișinău|Chisinau
Mónaco|Monaco|Mônaco|>Mónaco|Monaco|Mônaco
Mongolia|Mongolia|Mongólia|>Ulán Bator|Ulaanbaatar|Ulan Bator
Montenegro|Montenegro|Montenegro|>Podgorica||
Mozambique|Mozambique|Moçambique|>Maputo||
Namibia|Namibia|Namíbia|>Windhoek||
Nauru|Nauru|Nauru|>Yaren||
Nepal|Nepal|Nepal|>Katmandú|Kathmandu|Katmandu
Nicaragua|Nicaragua|Nicarágua|>Managua||Manágua
Níger|Niger|Níger|>Niamey||
Nigeria|Nigeria|Nigéria|>Abuya|Abuja|Abuja
Noruega|Norway|Noruega|>Oslo||
Nueva Zelanda|New Zealand|Nova Zelândia|nueva zelandia>Wellington||
Omán|Oman|Omã|>Mascate|Muscat|Mascate
Países Bajos|Netherlands|Países Baixos|holanda,holland,the netherlands>Ámsterdam (el gobierno está en La Haya)|Amsterdam (the government sits in The Hague)|Amsterdã (o governo fica em Haia)
Pakistán|Pakistan|Paquistão|>Islamabad||
Palaos|Palau|Palau|>Ngerulmud||
Panamá|Panama|Panamá|>Ciudad de Panamá|Panama City|Cidade do Panamá
Papúa Nueva Guinea|Papua New Guinea|Papua-Nova Guiné|>Puerto Moresby|Port Moresby|Port Moresby
Paraguay|Paraguay|Paraguai|>Asunción||Assunção
Perú|Peru|Peru|>Lima||
Polonia|Poland|Polônia|>Varsovia|Warsaw|Varsóvia
Portugal|Portugal|Portugal|>Lisboa|Lisbon|Lisboa
Puerto Rico|Puerto Rico|Porto Rico|>San Juan||
Reino Unido|United Kingdom|Reino Unido|uk,the united kingdom,inglaterra,england,gran bretana,great britain>Londres|London|Londres
República Centroafricana|Central African Republic|República Centro-Africana|>Bangui||
República Checa|Czech Republic|República Tcheca|chequia,czechia,tchequia>Praga|Prague|Praga
República del Congo|Republic of the Congo|República do Congo|congo>Brazzaville||
República Democrática del Congo|Democratic Republic of the Congo|República Democrática do Congo|drc>Kinsasa|Kinshasa|Kinshasa
República Dominicana|Dominican Republic|República Dominicana|dominicana,the dominican republic>Santo Domingo||
Ruanda|Rwanda|Ruanda|>Kigali||
Rumania|Romania|Romênia|>Bucarest|Bucharest|Bucareste
Rusia|Russia|Rússia|>Moscú|Moscow|Moscou
Samoa|Samoa|Samoa|>Apia||
San Cristóbal y Nieves|Saint Kitts and Nevis|São Cristóvão e Névis|>Basseterre||
San Marino|San Marino|San Marino|>San Marino||
San Vicente y las Granadinas|Saint Vincent and the Grenadines|São Vicente e Granadinas|>Kingstown||
Santa Lucía|Saint Lucia|Santa Lúcia|>Castries||
Santo Tomé y Príncipe|São Tomé and Príncipe|São Tomé e Príncipe|>Santo Tomé|São Tomé|São Tomé
Senegal|Senegal|Senegal|>Dakar||
Serbia|Serbia|Sérvia|>Belgrado|Belgrade|Belgrado
Seychelles|Seychelles|Seicheles|>Victoria||Vitória
Sierra Leona|Sierra Leone|Serra Leoa|>Freetown||
Singapur|Singapore|Singapura|>Singapur|Singapore|Singapura
Siria|Syria|Síria|>Damasco|Damascus|Damasco
Somalia|Somalia|Somália|>Mogadiscio|Mogadishu|Mogadíscio
Sri Lanka|Sri Lanka|Sri Lanka|>Sri Jayawardenapura Kotte (Colombo es la sede comercial)|Sri Jayawardenepura Kotte (Colombo is the commercial capital)|Sri Jayawardenapura Kotte (Colombo é a capital comercial)
Sudáfrica|South Africa|África do Sul|>Pretoria (gobierno), Ciudad del Cabo (parlamento) y Bloemfontein (justicia)|Pretoria (government), Cape Town (parliament) and Bloemfontein (courts)|Pretória (governo), Cidade do Cabo (parlamento) e Bloemfontein (justiça)
Sudán|Sudan|Sudão|>Jartum|Khartoum|Cartum
Sudán del Sur|South Sudan|Sudão do Sul|>Yuba|Juba|Juba
Suecia|Sweden|Suécia|>Estocolmo|Stockholm|Estocolmo
Suiza|Switzerland|Suíça|>Berna|Bern|Berna
Surinam|Suriname|Suriname|>Paramaribo||
Tailandia|Thailand|Tailândia|>Bangkok||Bangcoc
Taiwán|Taiwan|Taiwan|>Taipéi|Taipei|Taipei
Tanzania|Tanzania|Tanzânia|>Dodoma||
Tayikistán|Tajikistan|Tajiquistão|>Dusambé|Dushanbe|Duchambe
Timor Oriental|East Timor|Timor-Leste|timor leste>Dili||Díli
Togo|Togo|Togo|>Lomé||
Tonga|Tonga|Tonga|>Nukualofa|Nukuʻalofa|Nucualofa
Trinidad y Tobago|Trinidad and Tobago|Trinidad e Tobago|>Puerto España|Port of Spain|Porto de Espanha
Túnez|Tunisia|Tunísia|>Túnez|Tunis|Túnis
Turkmenistán|Turkmenistan|Turcomenistão|>Asjabad|Ashgabat|Asgabate
Turquía|Turkey|Turquia|turkiye>Ankara||Ancara
Tuvalu|Tuvalu|Tuvalu|>Funafuti||
Ucrania|Ukraine|Ucrânia|>Kiev|Kyiv|Kiev
Uganda|Uganda|Uganda|>Kampala||
Uruguay|Uruguay|Uruguai|>Montevideo||Montevidéu
Uzbekistán|Uzbekistan|Uzbequistão|>Taskent|Tashkent|Tashkent
Vanuatu|Vanuatu|Vanuatu|>Port Vila||
Venezuela|Venezuela|Venezuela|>Caracas||
Vietnam|Vietnam|Vietnã|>Hanói|Hanoi|Hanói
Yemen|Yemen|Iêmen|>Saná|Sana'a|Sanaa
Yibuti|Djibouti|Djibuti|djibouti>Yibuti|Djibouti|Djibuti
Zambia|Zambia|Zâmbia|>Lusaka||
Zimbabue|Zimbabwe|Zimbábue|zimbabwe>Harare||
`;

/** símbolo es|en|pt masa; el número atómico es el orden */
const ELEMENTS =
  "H hidrógeno|hydrogen|hidrogênio 1.008;He helio|helium|hélio 4.003;Li litio|lithium|lítio 6.94;Be berilio|beryllium|berílio 9.012;B boro|boron|boro 10.81;C carbono|carbon|carbono 12.011;N nitrógeno|nitrogen|nitrogênio 14.007;O oxígeno|oxygen|oxigênio 15.999;F flúor|fluorine|flúor 18.998;Ne neón|neon|neônio 20.180;Na sodio|sodium|sódio 22.990;Mg magnesio|magnesium|magnésio 24.305;Al aluminio|aluminum|alumínio 26.982;Si silicio|silicon|silício 28.085;P fósforo|phosphorus|fósforo 30.974;S azufre|sulfur|enxofre 32.06;Cl cloro|chlorine|cloro 35.45;Ar argón|argon|argônio 39.95;K potasio|potassium|potássio 39.098;Ca calcio|calcium|cálcio 40.078;Sc escandio|scandium|escândio 44.956;Ti titanio|titanium|titânio 47.867;V vanadio|vanadium|vanádio 50.942;Cr cromo|chromium|cromo 51.996;Mn manganeso|manganese|manganês 54.938;Fe hierro|iron|ferro 55.845;Co cobalto|cobalt|cobalto 58.933;Ni níquel|nickel|níquel 58.693;Cu cobre|copper|cobre 63.546;Zn zinc|zinc|zinco 65.38;Ga galio|gallium|gálio 69.723;Ge germanio|germanium|germânio 72.630;As arsénico|arsenic|arsênio 74.922;Se selenio|selenium|selênio 78.971;Br bromo|bromine|bromo 79.904;Kr kriptón|krypton|criptônio 83.798;Rb rubidio|rubidium|rubídio 85.468;Sr estroncio|strontium|estrôncio 87.62;Y itrio|yttrium|ítrio 88.906;Zr circonio|zirconium|zircônio 91.224;Nb niobio|niobium|nióbio 92.906;Mo molibdeno|molybdenum|molibdênio 95.95;Tc tecnecio|technetium|tecnécio 97;Ru rutenio|ruthenium|rutênio 101.07;Rh rodio|rhodium|ródio 102.906;Pd paladio|palladium|paládio 106.42;Ag plata|silver|prata 107.868;Cd cadmio|cadmium|cádmio 112.414;In indio|indium|índio 114.818;Sn estaño|tin|estanho 118.710;Sb antimonio|antimony|antimônio 121.760;Te telurio|tellurium|telúrio 127.60;I yodo|iodine|iodo 126.904;Xe xenón|xenon|xenônio 131.293;Cs cesio|cesium|césio 132.905;Ba bario|barium|bário 137.327;La lantano|lanthanum|lantânio 138.905;Ce cerio|cerium|cério 140.116;Pr praseodimio|praseodymium|praseodímio 140.908;Nd neodimio|neodymium|neodímio 144.242;Pm prometio|promethium|promécio 145;Sm samario|samarium|samário 150.36;Eu europio|europium|európio 151.964;Gd gadolinio|gadolinium|gadolínio 157.249;Tb terbio|terbium|térbio 158.925;Dy disprosio|dysprosium|disprósio 162.500;Ho holmio|holmium|hólmio 164.930;Er erbio|erbium|érbio 167.259;Tm tulio|thulium|túlio 168.934;Yb iterbio|ytterbium|itérbio 173.045;Lu lutecio|lutetium|lutécio 174.967;Hf hafnio|hafnium|háfnio 178.486;Ta tantalio|tantalum|tântalo 180.948;W wolframio|tungsten|tungstênio 183.84;Re renio|rhenium|rênio 186.207;Os osmio|osmium|ósmio 190.23;Ir iridio|iridium|irídio 192.217;Pt platino|platinum|platina 195.084;Au oro|gold|ouro 196.967;Hg mercurio|mercury|mercúrio 200.592;Tl talio|thallium|tálio 204.38;Pb plomo|lead|chumbo 207.2;Bi bismuto|bismuth|bismuto 208.980;Po polonio|polonium|polônio 209;At astato|astatine|astato 210;Rn radón|radon|radônio 222;Fr francio|francium|frâncio 223;Ra radio|radium|rádio 226;Ac actinio|actinium|actínio 227;Th torio|thorium|tório 232.038;Pa protactinio|protactinium|protactínio 231.036;U uranio|uranium|urânio 238.029;Np neptunio|neptunium|netúnio 237;Pu plutonio|plutonium|plutônio 244;Am americio|americium|amerício 243;Cm curio|curium|cúrio 247;Bk berkelio|berkelium|berquélio 247;Cf californio|californium|califórnio 251;Es einstenio|einsteinium|einstênio 252;Fm fermio|fermium|férmio 257;Md mendelevio|mendelevium|mendelévio 258;No nobelio|nobelium|nobélio 259;Lr lawrencio|lawrencium|laurêncio 262;Rf rutherfordio|rutherfordium|rutherfórdio 267;Db dubnio|dubnium|dúbnio 268;Sg seaborgio|seaborgium|seabórgio 269;Bh bohrio|bohrium|bóhrio 270;Hs hasio|hassium|hássio 269;Mt meitnerio|meitnerium|meitnério 278;Ds darmstatio|darmstadtium|darmstádtio 281;Rg roentgenio|roentgenium|roentgênio 282;Cn copernicio|copernicium|copernício 285;Nh nihonio|nihonium|nihônio 286;Fl flerovio|flerovium|fleróvio 289;Mc moscovio|moscovium|moscóvio 290;Lv livermorio|livermorium|livermório 293;Ts teneso|tennessine|tennesso 294;Og oganesón|oganesson|oganessônio 294";

interface Country {
  name: Record<Lang, string>;
  capital: Record<Lang, string>;
}
interface Element {
  n: number;
  symbol: string;
  name: Record<Lang, string>;
  mass: string;
}

let byCountry: Map<string, Country> | null = null;
let byCapital: Map<string, Country[]> | null = null;
let byElement: Map<string, Element> | null = null;
let bySymbol: Map<string, Element> | null = null;

const k = (s: string) => plain(s).replace(/[.,'-]/g, " ").replace(/\s+/g, " ").trim();
function countries(): Map<string, Country> {
  if (byCountry) return byCountry;
  byCountry = new Map();
  byCapital = new Map();
  for (const line of CAPITALS.trim().split("\n")) {
    const [left, right] = line.split(">");
    const [es, en, pt, more] = left.split("|");
    const [ces, cen, cpt] = right.split("|");
    const c: Country = { name: { es, en, pt }, capital: { es: ces, en: cen || ces, pt: cpt || ces } };
    for (const n of [es, en, pt, ...(more ? more.split(",") : [])]) if (n) byCountry.set(k(n), c);
    for (const n of new Set(Object.values(c.capital).map((x) => k(x.replace(/ ?\(.*$/, "").split(",")[0])))) byCapital.set(n, [...(byCapital.get(n) ?? []), c]);
  }
  return byCountry;
}
function elements(): Map<string, Element> {
  if (byElement) return byElement;
  byElement = new Map();
  bySymbol = new Map();
  ELEMENTS.split(";").forEach((row, i) => {
    const m = /^(\S+) (.+?) ([\d.]+)$/.exec(row)!;
    const [es, en, pt] = m[2].split("|");
    const e: Element = { n: i + 1, symbol: m[1], name: { es, en, pt }, mass: m[3] };
    for (const n of [es, en, pt]) byElement!.set(k(n), e);
    bySymbol!.set(m[1].toLowerCase(), e);
  });
  for (const [a, b] of [["tungsteno", "wolframio"], ["aluminium", "aluminum"], ["cinc", "zinc"], ["sulphur", "sulfur"], ["caesium", "cesium"], ["nitrogenio", "nitrogeno"]] as const) byElement.set(a, byElement.get(b)!);
  return byElement;
}

const CAP_OF: Record<Lang, RegExp> = {
  es: /^(?:cual es |dime |sabes |cual era )?(?:la )?capital (?:de |del )(?:la |el |los |las )?(.+)$/,
  en: /^(?:whats |what is |tell me |name )?(?:the )?capital(?: city)? of (?:the )?(.+)$|^(?:whats |what is )(.+?)s capital(?: city)?$/,
  pt: /^(?:qual (?:e )?|diga )?(?:a )?capital d[aeo]s? (.+)$/,
};
const CAP_IS: Record<Lang, RegExp> = {
  es: /^(?:de que pais es (?:la )?capital|(.+?) es (?:la )?capital de que pais|de donde es capital) ?(.*)$/,
  en: /^(.+?) is the capital of (?:what|which) country$|^what country(?:s capital is| has(?: the capital)?) (.+?)(?: as its capital)?$/,
  pt: /^(?:de que pais e a capital|(.+?) e (?:a )?capital de que pais) ?(.*)$/,
};
const EL_NAME: Record<Lang, RegExp> = {
  es: /^(?:(?:cual es (?:el )?|dime (?:el )?|que (?:es (?:el )?)?)?(?:tabla periodica )?(?:el )?(simbolo(?: quimico)?|numero atomico|peso atomico|masa atomica)(?: tiene)?(?: del?| de la)? (.+))$/,
  en: /^(?:(?:whats|what is) (?:the )?)?(?:chemical )?(symbol|atomic number|atomic weight|atomic mass) (?:of|for) (.+)$/,
  pt: /^(?:(?:qual (?:e )?(?:o |a )?))?(simbolo(?: quimico)?|numero atomico|peso atomico|massa atomica) d[aeo] (.+)$/,
};
const EL_SYM: Record<Lang, RegExp> = {
  es: /^(?:que elemento (?:quimico )?es|que (?:significa|es) en la tabla periodica|de que elemento es el simbolo)(?: el)? ([a-z]{1,2})$/,
  en: /^(?:what element is|which element is|what element has the symbol) ([a-z]{1,2})$/,
  pt: /^(?:que elemento(?: quimico)? e|de que elemento e o simbolo)(?: o)? ([a-z]{1,2})$/,
};

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const DE_LA = new Set(["India", "República Checa", "República Dominicana", "República Centroafricana", "República del Congo", "República Democrática del Congo"]);

export function atlasAnswer(p: string, l: Lang): { kind: string; text: string } | null {
  let m = CAP_OF[l].exec(p);
  if (m) {
    const c = countries().get(k(m[1] ?? m[2] ?? ""));
    if (!c) return null;
    const many = /\) ?|,/.test(c.capital[l]) && /Pretoria|Pret/.test(c.capital[l]);
    const of = l === "es" && DE_LA.has(c.name.es) ? `la ${c.name.es}` : c.name[l];
    if (many) return { kind: "capital", text: tr(l, `${of} tiene tres: ${c.capital.es}.`, `${c.name.en} has three: ${c.capital.en}.`, `${c.name.pt} tem três: ${c.capital.pt}.`) };
    return { kind: "capital", text: tr(l, `La capital de ${of} es ${c.capital.es}.`, `The capital of ${/^(?:United|Philippines|Netherlands|Czech|Central|Dominican|Democratic|Republic|Maldives)/.test(c.name.en) ? `the ${c.name.en}` : c.name.en.replace(/^The /, "the ")} is ${c.capital.en}.`, `${c.name.pt}: a capital é ${c.capital.pt}.`) };
  }
  m = CAP_IS[l].exec(p);
  if (m) {
    countries();
    const list = byCapital!.get(k(m[1] || m[2] || ""));
    if (list?.length) return { kind: "capital", text: tr(l, `${cap(list[0].capital.es.replace(/ ?\(.*$/, ""))} es la capital de ${list.map((c) => c.name.es).join(" y ")}.`, `${cap(list[0].capital.en.replace(/ ?\(.*$/, ""))} is the capital of ${list.map((c) => c.name.en).join(" and ")}.`, `${cap(list[0].capital.pt.replace(/ ?\(.*$/, ""))} é a capital de ${list.map((c) => c.name.pt).join(" e ")}.`) };
  }
  m = EL_NAME[l].exec(p);
  let e: Element | undefined;
  if (m) e = elements().get(k(m[2]));
  else {
    m = EL_SYM[l].exec(p);
    if (m) {
      elements();
      e = bySymbol!.get(m[1]);
    }
  }
  if (!e) return null;
  return {
    kind: "element",
    text: tr(l, `${cap(e.name.es)}: símbolo ${e.symbol}, número atómico ${e.n} y masa atómica ${e.mass}.`, `${cap(e.name.en)}: symbol ${e.symbol}, atomic number ${e.n}, atomic mass ${e.mass}.`, `${cap(e.name.pt)}: símbolo ${e.symbol}, número atômico ${e.n} e massa atômica ${e.mass}.`),
  };
}

/** Para las pruebas. */
export function atlasSizes(): { countries: number; elements: number } {
  countries();
  elements();
  return { countries: CAPITALS.trim().split("\n").length, elements: ELEMENTS.split(";").length };
}
