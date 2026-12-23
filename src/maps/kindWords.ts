/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cómo llama la gente a cada clase de lugar del mapa, en los tres idiomas:
 * «gasolinera», «gas station», «posto». Lo usan el chat («¿dónde hay una
 * farmacia?») y el buscador del mapa, para que los dos entiendan lo mismo.
 */
type Lang = "es" | "en" | "pt";

/** La clave es la de `mapScreen.poi`; las palabras llegan sin acentos ni mayúsculas. */
const KIND_WORDS: ReadonlyArray<{ kind: string } & Record<Lang, RegExp>> = [
  { kind: "hospital", es: /^(?:hospital(?:es)?|urgencias|sala de (?:urgencias|emergencias?))$/, en: /^(?:hospitals?|emergency rooms?|er)$/, pt: /^(?:hospita(?:l|is)|pronto socorro|emergencia)$/ },
  { kind: "clinic", es: /^(?:clinicas?|centros? de salud|consultorios?|ambulatorios?|doctor|medico)$/, en: /^(?:clinics?|health centers?|urgent care|doctors?)$/, pt: /^(?:clinicas?|postos? de saude|ubs|medico)$/ },
  { kind: "pharmacy", es: /^(?:farmacias?|boticas?)$/, en: /^(?:pharmac(?:y|ies)|drug ?stores?|chemists?)$/, pt: /^(?:farmacias?|drogarias?)$/ },
  { kind: "defibrillator", es: /^(?:desfibrilador(?:es)?|dea)$/, en: /^(?:defibrillators?|aeds?)$/, pt: /^(?:desfibrilador(?:es)?|dea)$/ },
  { kind: "police", es: /^(?:policia|comisarias?|estacion(?:es)? de policia|delegacion de policia)$/, en: /^(?:police(?: stations?)?)$/, pt: /^(?:policia|delegacias?(?: de policia)?)$/ },
  { kind: "fire_station", es: /^(?:bomberos|estacion(?:es)? de bomberos)$/, en: /^(?:fire ?(?:stations?|house|department))$/, pt: /^(?:bombeiros|corpo de bombeiros)$/ },
  { kind: "drinking_water", es: /^(?:agua(?: potable)?|fuentes?(?: de agua)?|bebederos?)$/, en: /^(?:(?:drinking )?water(?: fountains?)?|drinking fountains?)$/, pt: /^(?:agua(?: potavel)?|bebedouros?)$/ },
  { kind: "shelter", es: /^(?:refugios?|albergues?)$/, en: /^(?:shelters?)$/, pt: /^(?:abrigos?)$/ },
  { kind: "assembly_point", es: /^(?:puntos? de (?:encuentro|reunion))$/, en: /^(?:assembly points?|meeting points?)$/, pt: /^(?:pontos? de encontro)$/ },
  { kind: "toilets", es: /^(?:banos?(?: publicos?)?|sanitarios?|aseos?|servicios|wc)$/, en: /^(?:(?:public )?(?:toilets?|restrooms?|bathrooms?)|wc)$/, pt: /^(?:banheiros?(?: publicos?)?|sanitarios?|wc)$/ },
  { kind: "fuel", es: /^(?:gasolineras?|gasolina|gasolinerias?|estacion(?:es)? de (?:servicio|gasolina)|bencineras?|grifos?)$/, en: /^(?:gas(?: stations?)?|petrol(?: stations?)?|fuel)$/, pt: /^(?:postos?(?: de (?:gasolina|combustivel))?|gasolina)$/ },
  { kind: "supermarket", es: /^(?:supermercados?|super|tiendas? de (?:comida|abarrotes)|abarrotes)$/, en: /^(?:supermarkets?|grocery(?: stores?)?|groceries)$/, pt: /^(?:supermercados?|mercados?|mercearias?)$/ },
  { kind: "airport", es: /^(?:aeropuertos?)$/, en: /^(?:airports?)$/, pt: /^(?:aeroportos?)$/ },
  { kind: "station", es: /^(?:estacion(?:es)?(?: de (?:tren|autobus|metro|camion|bus))?|central de autobuses)$/, en: /^(?:(?:train|bus|metro|subway) stations?)$/, pt: /^(?:estacao(?: de (?:trem|metro|onibus))?|rodoviaria)$/ },
  { kind: "park", es: /^(?:parques?)$/, en: /^(?:parks?)$/, pt: /^(?:parques?)$/ },
  { kind: "beach", es: /^(?:playas?)$/, en: /^(?:beach(?:es)?)$/, pt: /^(?:praias?)$/ },
  { kind: "museum", es: /^(?:museos?)$/, en: /^(?:museums?)$/, pt: /^(?:museus?)$/ },
  { kind: "school", es: /^(?:escuelas?|universidad(?:es)?|colegios?)$/, en: /^(?:schools?|universit(?:y|ies)|colleges?)$/, pt: /^(?:escolas?|universidades?)$/ },
  { kind: "mall", es: /^(?:centros? comercial(?:es)?|mall|mercados?|plaza comercial)$/, en: /^(?:(?:shopping )?malls?|markets?)$/, pt: /^(?:shoppings?|centro comercial)$/ },
  { kind: "library", es: /^(?:bibliotecas?)$/, en: /^(?:librar(?:y|ies))$/, pt: /^(?:bibliotecas?)$/ },
  { kind: "hotel", es: /^(?:hotel(?:es)?|moteles?|hospedaje)$/, en: /^(?:hotels?|motels?)$/, pt: /^(?:hote(?:l|is)|pousadas?)$/ },
  { kind: "bank", es: /^(?:bancos?|cajeros?(?: automaticos?)?)$/, en: /^(?:banks?|atms?|cash machines?)$/, pt: /^(?:bancos?|caixas? eletronicos?)$/ },
  { kind: "worship", es: /^(?:iglesias?|templos?|mezquitas?|sinagogas?)$/, en: /^(?:church(?:es)?|temples?|mosques?|synagogues?)$/, pt: /^(?:igrejas?|templos?)$/ },
  { kind: "food", es: /^(?:restaurantes?|cafes?|cafeterias?|lugar(?:es)? para comer|comida)$/, en: /^(?:restaurants?|cafes?|coffee shops?|places? to eat|food)$/, pt: /^(?:restaurantes?|cafes?|lanchonetes?|lugar(?:es)? para comer)$/ },
  { kind: "charging", es: /^(?:cargador(?:es)?(?: de coches?| electricos?)?)$/, en: /^(?:(?:ev |car )?charg(?:ers?|ing stations?))$/, pt: /^(?:carregador(?:es)?(?: de carros?)?)$/ },
  { kind: "parking", es: /^(?:estacionamientos?|parqueos?|aparcamientos?|parking)$/, en: /^(?:parking(?: lots?| garages?)?|car parks?)$/, pt: /^(?:estacionamentos?)$/ },
];

/** La clase que se pide con esas palabras y nada más, en ese idioma o en cualquiera de los tres. */
export function kindAsked(words: string, lang?: Lang): string | null {
  const langs: readonly Lang[] = lang ? [lang] : ["es", "en", "pt"];
  for (const l of langs) {
    const found = KIND_WORDS.find((k) => k[l].test(words));
    if (found) return found.kind;
  }
  return null;
}
