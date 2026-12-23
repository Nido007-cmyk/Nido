/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La palabra sola de una urgencia abre su guía. Contestaba la enciclopedia con la
 * definición, y la guía quedaba nombrada al final (tablet emulada, 2026-12-23).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { guideForWord } from "./guideWords";
import { guideForStatement } from "./saidGuide";

/** Guía, y cómo la escribe la gente en español, inglés y portugués. */
const ROWS: Array<[string, string, string, string]> = [
  ["esencial-rcp-adultos", "RCP|paro cardíaco|reanimación", "CPR|cardiac arrest|chest compressions", "RCP|parada cardíaca|reanimação"],
  ["esencial-rcp-ninos-y-bebes", "RCP a un bebé|rcp en niños", "baby CPR|CPR for a baby", "RCP em bebês|rcp infantil"],
  ["esencial-desfibrilador-dea", "desfibrilador", "defibrillator|AED", "DEA"],
  ["esencial-atragantamiento", "atragantamiento|¡atragantado!|asfixia|maniobra de Heimlich", "choking|CHOKING!!|Heimlich maneuver", "engasgo|engasgado|manobra de Heimlich"],
  ["esencial-hemorragias-graves", "hemorragia|una hemorragia|torniquete", "bleeding|severe bleeding|tourniquet", "hemorragia|sangramento"],
  ["esencial-heridas-y-cortes", "herida|cortada|raspón", "wound|scrapes", "ferida|arranhões"],
  ["esencial-quemaduras", "quemadura|quemaduras|una quemadura", "burn|burns|a burn", "queimadura|queimaduras"],
  ["esencial-fracturas-y-esguinces", "fractura|esguince|hueso roto|brazo roto", "fracture|broken arm|sprained ankle", "fratura|entorse|osso quebrado"],
  ["esencial-golpe-en-la-cabeza-y-columna", "golpe en la cabeza|conmoción cerebral", "concussion|head injury", "pancada na cabeça|concussão"],
  ["esencial-shock-y-desmayos", "desmayo|desmayada", "fainting|passed out", "desmaio|desmaiado"],
  ["esencial-como-actuar-en-una-emergencia", "primeros auxilios|inconsciente", "first aid|unconscious", "primeiros socorros|desacordado"],
  ["esencial-alergia-grave-anafilaxia", "anafilaxia|reacción alérgica", "anaphylaxis|allergic reaction", "anafilaxia|reação alérgica"],
  ["esencial-asma-y-dificultad-para-respirar", "asma|ataque de asma|falta de aire", "asthma attack|shortness of breath", "crise de asma|falta de ar"],
  ["esencial-dolor-de-pecho-infarto", "infarto|¡Infarto!|ayuda infarto|infarto ayuda|dolor de pecho|ataque al corazón", "heart attack|help heart attack|chest pain", "infarto|dor no peito|ataque cardíaco"],
  ["esencial-ictus", "ictus|derrame cerebral|embolia|un derrame", "stroke|a stroke", "AVC|derrame"],
  ["esencial-convulsiones", "convulsión|convulsiones|ataque epiléptico", "seizure|seizures", "convulsão|convulsões|crise epilética"],
  ["esencial-bajada-de-azucar-diabetes", "hipoglucemia|azúcar baja|bajón de azúcar", "low blood sugar|hypoglycemia", "hipoglicemia|açúcar baixo"],
  ["esencial-golpe-de-calor", "golpe de calor|insolación", "heat stroke|heatstroke|sunstroke", "insolação"],
  ["esencial-hipotermia-y-congelacion", "hipotermia", "hypothermia|frostbite", "hipotermia"],
  ["esencial-ahogamiento", "ahogamiento|ahogado", "drowning", "afogamento|afogado"],
  ["esencial-intoxicaciones-y-monoxido", "intoxicación|envenenamiento|monóxido de carbono", "poisoning|carbon monoxide", "intoxicação|envenenamento"],
  ["esencial-mordeduras-y-picaduras", "picadura de alacrán|mordedura de serpiente|mordida de perro", "snake bite|snakebite|bee sting|dog bite", "picada de cobra|picada de escorpião|mordida de cachorro"],
  ["esencial-nariz-ojos-dientes-oidos", "sangrado de nariz", "nosebleed|bloody nose", "sangramento no nariz"],
  ["esencial-fiebre", "fiebre|calentura|fiebre alta", "fever|high fever", "febre|febre alta"],
  ["esencial-diarrea-vomitos-y-suero-oral", "diarrea|vómito|suero oral|deshidratación", "diarrhea|vomiting|dehydration", "diarreia|vômito|soro caseiro"],
  ["esencial-parto-de-emergencia", "parto|dar a luz", "childbirth|giving birth", "parto|trabalho de parto"],
  ["esencial-terremoto", "terremoto|sismo|temblor|un temblor ahora", "earthquake", "terremoto|sismo"],
  ["esencial-tsunami", "tsunami|maremoto", "tsunami", "tsunami"],
  ["esencial-inundaciones", "inundación", "flood|flooding", "enchente|inundação|alagamento"],
  ["esencial-huracanes", "huracán|ciclón", "hurricane", "furacão|ciclone"],
  ["esencial-tornados", "tornado", "tornado", "tornado"],
  ["esencial-rayos", "tormenta eléctrica", "lightning|thunderstorm", "tempestade elétrica"],
  ["esencial-incendio-casa", "incendio|un incendio en casa", "house fire", "incêndio|fogo em casa"],
  ["esencial-incendio-forestal", "incendio forestal", "wildfire|forest fire", "incêndio florestal"],
  ["esencial-erupcion-volcanica", "erupción volcánica", "volcanic eruption", "erupção vulcânica"],
  ["esencial-calor-y-frio-extremos", "ola de calor", "heat wave", "onda de calor"],
  ["esencial-deslizamientos-y-avalanchas", "deslave|derrumbe|avalancha", "landslide|avalanche", "deslizamento de terra"],
  ["esencial-apagon", "apagón|corte de luz", "power outage|blackout", "apagão|falta de luz"],
  ["esencial-accidente-de-trafico", "accidente de tráfico|accidente de carro|choque de autos", "car crash|car accident", "acidente de carro|acidente de trânsito"],
];

describe("la palabra sola", () => {
  it.each(ROWS.flatMap(([key, ...langs]) => langs.flatMap((l) => l.split("|").map((w) => [w, key] as const))))("«%s» abre %s", (w, key) => {
    expect(guideForWord(w)).toBe(key);
    expect(guideForStatement(w, true), "y va por delante de la búsqueda").toBe(key);
  });

  it.each([
    "¿qué es un infarto?", "qué es la hipotermia", "what is a stroke", "what's a hurricane", "o que é um terremoto", "cuántos terremotos hay al año", "la historia del terremoto de 1985", "define fiebre",
    "corte", "picada", "cut", "fire", "choque", "shock", "congelación", "burn calories", "stroke width in css", "fiebre del oro", "fiebre amarilla", "tornado de fuego en minecraft", "parto de la vaca", "asma en gatos",
    "ola", "calor", "frío", "agua", "casa", "sal", "", "   ", "ayuda", "emergencia", "help",
  ])("«%s» no", (q) => {
    expect(guideForWord(q)).toBeNull();
  });

  it("cada guía existe en los tres idiomas", () => {
    const ids = (lang: string) => new Set(readdirSync(`knowledge-packs/nido-esencial/${lang}`).map((f) => /^id: (\S+)/m.exec(readFileSync(`knowledge-packs/nido-esencial/${lang}/${f}`, "utf8"))?.[1]));
    expect(existsSync("knowledge-packs/nido-esencial")).toBe(true);
    for (const lang of ["es", "en", "pt"]) for (const [key] of ROWS) expect(ids(lang), `${key} ${lang}`).toContain(key);
  });
});
