/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría del 23 dic (VN-1 a VN-8, VN-10, VN-15): la sonda de 333
 * cifras de la auditoría, convertida en batería. Cada caso lleva la
 * lectura que debe sonar con la voz NIDO en su idioma. Al cambiar una
 * pasada de normalize.ts, esta lista dice qué otra lectura se movió.
 */

import { describe, expect, it } from "vitest";
import { matchSafetyAnswer } from "../../agent/loop/safetyAnswers";
import { normalizeForKokoro, prepareForSystemVoice } from "./normalize";

type Case = [input: string, expected: string];

const ES: Case[] = [
  ["Tome 2,5 mg.", "Tome dos coma cinco miligramos."],
  ["0,5 mg", "cero coma cinco miligramos"],
  ["0.5 mg", "cero punto cinco miligramos"],
  ["1 mg", "un miligramo"],
  ["21 mg", "veintiún miligramos"],
  ["1 comprimido cada 8 h", "un comprimido cada ocho horas"],
  ["a las 14:30 h", "a las catorce y treinta"],
  ["8:00 h", "ocho en punto"],
  ["Llama al 555-1234.", "Llama al cinco cinco cinco uno dos tres cuatro."],
  ["Llama al (520) 555-0123", "Llama al cinco dos cero cinco cinco cinco cero uno dos tres"],
  ["+1 520 555 0123", "más uno cinco dos cero cinco cinco cinco cero uno dos tres"],
  ["Llama al 988", "Llama al nueve ocho ocho"],
  ["Llama al 911", "Llama al nueve uno uno"],
  ["Tome 112 mg", "Tome ciento doce miligramos"],
  ["190 lpm", "ciento noventa latidos por minuto"],
  ["5 mL", "cinco mililitros"],
  ["10 mg/mL", "diez miligramos por mililitro"],
  ["70 mg/dL", "setenta miligramos por decilitro"],
  ["4 mmol/L", "cuatro milimoles por litro"],
  ["60 km/h", "sesenta kilómetros por hora"],
  ["1:10", "uno a diez"],
  ["diluye 1:100", "diluye uno a cien"],
  ["el 10/05", "el diez de mayo"],
  ["10/05/26", "diez de mayo del veintiséis"],
  ["23.12.2026", "veintitrés de diciembre de dos mil veintiséis"],
  ["10 000", "diez mil"],
  ["1 000 000", "un millón"],
  ["5 - 3", "cinco menos tres"],
  ["2–3 días", "dos a tres días"],
  ["0,5-1 mg", "cero coma cinco a un miligramo"],
  ["1 hora", "una hora"],
  ["2 horas", "dos horas"],
  ["1 vez", "una vez"],
  ["31 días", "treinta y un días"],
  ["$20", "veinte pesos"],
  ["US$20", "veinte dólares"],
  ["37,5 °C", "treinta y siete coma cinco grados centígrados"],
  ["-5 °C", "menos cinco grados centígrados"],
  ["−5 °C", "menos cinco grados centígrados"],
  ["12,500 mg", "doce mil quinientos miligramos"],
  ["10,000 UI", "diez mil unidades internacionales"],
  ["1,250 mg", "uno coma dos cinco cero miligramos"],
  ["3.785 L", "tres punto siete ocho cinco litros"],
  ["0,125 mg", "cero coma ciento veinticinco miligramos"],
  ["0,050 mg", "cero coma cero cinco cero miligramos"],
  ["1/3 de taza", "un tercio de taza"],
  ["24/7", "veinticuatro siete"],
  ["30:2", "treinta a dos"],
  ["15:2", "quince a dos"],
  ["3 x 4", "tres por cuatro"],
  ["2x", "dos veces"],
  ["x2", "por dos"],
  ["SpO2 95%", "ese pe o dos noventa y cinco por ciento"],
  ["pH 7,35-7,45", "pH siete coma treinta y cinco a siete coma cuarenta y cinco"],
  ["1,5 L de agua", "uno coma cinco litros de agua"],
  ["2.5.1", "dos punto cinco punto uno"],
  ["1.234.567", "un millón doscientos treinta y cuatro mil quinientos sesenta y siete"],
  ["12345678", "uno dos tres cuatro cinco seis siete ocho"],
  ["2 °C", "dos grados centígrados"],
  ["5°", "cinco grados"],
  ["120/80 mmHg", "ciento veinte, ochenta milímetros de mercurio"],
  ["1.º", "primero"],
  ["2ª", "segunda"],
  ["3er", "tercero"],
  ["1,5", "uno coma cinco"],
  ["1.000.000.000.000.000", "uno cero cero cero cero cero cero cero cero cero cero cero cero cero cero cero"],
  ["1e6", "uno por diez elevado a seis"],
  ["½ taza", "media taza"],
  ["¼", "un cuarto"],
  ["5 gotas", "cinco gotas"],
  ["2 cucharadas", "dos cucharadas"],
  ["1/2 comprimido", "medio comprimido"],
  ["1-2 comprimidos", "uno a dos comprimidos"],
  ["cada 4-6 horas", "cada cuatro a seis horas"],
  ["100.000", "cien mil"],
  ["0", "cero"],
  ["00", "cero cero"],
  ["007", "cero cero siete"],
  ["1.", "uno."],
  ["Paso 1. Llama", "Paso uno. Llama"],
  ["5 km", "cinco kilómetros"],
  ["1,5 km", "uno coma cinco kilómetros"],
  ["300 m", "trescientos metros"],
  ["0,3 mi", "cero coma tres millas"],
  ["6 ft", "seis pies"],
  ["8 oz", "ocho onzas"],
  ["2 lb", "dos libras"],
  ["3 µg", "tres microgramos"],
  ["5 U de insulina", "cinco unidades de insulina"],
  ["10 UI", "diez unidades internacionales"],
  ["200 mcg", "doscientos microgramos"],
  ["1 g", "un gramo"],
  ["1 kg", "un kilo"],
  ["1 L", "un litro"],
  ["1 ml", "un mililitro"],
  ["1 °C", "un grado centígrado"],
  ["1 %", "uno por ciento"],
  ["1 min", "un minuto"],
  ["1 m", "un metro"],
  ["1 km", "un kilómetro"],
  ["1 h", "una hora"],
  ["100 °F", "cien grados Fahrenheit"],
  ["98,6 °F", "noventa y ocho coma seis grados Fahrenheit"],
  ["2,000 mg", "dos coma cero cero cero miligramos"],
  ["5,5%", "cinco coma cinco por ciento"],
  ["0,9%", "cero coma nueve por ciento"],
  ["NaCl 0,9 %", "NaCl cero coma nueve por ciento"],
  ["1:1", "uno a uno"],
  ["4:30", "cuatro y treinta"],
  ["16:45", "dieciséis y cuarenta y cinco"],
  ["0:30", "cero y treinta"],
  ["24:00", "veinticuatro en punto"],
  ["25:00", "veinticinco cero cero"],
  ["12:60", "doce sesenta"],
  ["7 a. m.", "siete de la mañana"],
  ["10 p.m.", "diez de la noche"],
  ["a las 7am", "a las siete de la mañana"],
  ["1º de mayo", "primero de mayo"],
  ["el 1/5/2026", "el uno de mayo de dos mil veintiséis"],
  ["2026-12-23", "veintitrés de diciembre de dos mil veintiséis"],
  ["2026-13-45", "dos cero dos seis uno tres cuatro cinco"],
  ["31/02/2026", "treinta y uno de febrero de dos mil veintiséis"],
  ["3 1/2", "tres y medio"],
  ["1.5", "uno punto cinco"],
  ["1,234", "mil doscientos treinta y cuatro"],
  ["0,1", "cero coma uno"],
  ["0,01", "cero coma cero uno"],
  ["0,001", "cero coma cero cero uno"],
  ["0,0001", "cero coma cero cero cero uno"],
  ["1,05", "uno coma cero cinco"],
  ["1,50", "uno coma cincuenta"],
  ["2,50 €", "dos euros con cincuenta céntimos"],
  ["€2,50", "dos euros con cincuenta céntimos"],
  ["R$ 20,50", "veinte reales con cincuenta centavos"],
  ["5 €", "cinco euros"],
  ["1 €", "un euro"],
  ["-0,5", "menos cero coma cinco"],
  ["+5", "más cinco"],
  ["5+3=8", "cinco más tres igual a ocho"],
  ["x = 3", "x igual a tres"],
  ["40 °", "cuarenta grados"],
  ["N95", "ene noventa y cinco"],
  ["COVID-19", "COVID diecinueve"],
  ["ibuprofeno 400 mg cada 6-8 h", "ibuprofeno cuatrocientos miligramos cada seis a ocho horas"],
  ["paracetamol 500 mg 1-0-1", "paracetamol quinientos miligramos uno cero uno"],
  ["adrenalina 0,3 mg IM", "adrenalina cero coma tres miligramos i eme"],
  ["0,01 mg/kg", "cero coma cero uno miligramos por kilo"],
  ["15 ml/kg", "quince mililitros por kilo"],
  ["100 ml/h", "cien mililitros por hora"],
  ["1000 ml/24 h", "mil mililitros al día"],
  ["5 mg/5 ml", "cinco miligramos por cinco mililitros"],
  ["250 mg/5 ml", "doscientos cincuenta miligramos por cinco mililitros"],
  ["2 ½", "dos y medio"],
  ["3,5 kg", "tres coma cinco kilos"],
  ["9,8 m/s", "nueve coma ocho metros por segundo"],
  ["1,6 km", "uno coma seis kilómetros"],
  ["12 V", "doce voltios"],
  ["220 V", "doscientos veinte voltios"],
  ["5 A", "cinco amperios"],
  ["100 W", "cien vatios"],
  ["50 Hz", "cincuenta hercios"],
  ["3 kWh", "tres kilovatios hora"],
  ["20 dB", "veinte decibelios"],
  ["2 GB", "dos gigabytes"],
  ["500 MB", "quinientos megabytes"],
  ["10 cm³", "diez centímetros cúbicos"],
  ["5 m²", "cinco metros cuadrados"],
  ["Calle 5 #23-45", "Calle cinco número veintitrés guion cuarenta y cinco"],
  ["Km 12", "kilómetro doce"],
  ["CP 85701", "ce pe ocho cinco siete cero uno"],
  ["85701", "ochenta y cinco mil setecientos uno"],
  ["ext. 123", "extensión uno dos tres"],
  ["1 de cada 3", "uno de cada tres"],
  ["1/10", "un décimo"],
  ["3/8", "tres octavos"],
  ["10%-20%", "diez por ciento a veinte por ciento"],
  ["≥ 38 °C", "al menos treinta y ocho grados centígrados"],
  ["< 5 años", "menos de cinco años"],
  ["> 100", "más de cien"],
  ["38 ºC", "treinta y ocho grados centígrados"],
  ["38º", "treinta y ocho"],
  ["38 grados", "treinta y ocho grados"],
  ["1,80 m", "uno coma ochenta metros"],
  ["5'10\"", "cinco pies diez pulgadas"],
  ["60 años", "sesenta años"],
  ["2do", "segundo"],
  ["3ro", "tercero"],
  ["1ra", "primera"],
  ["100", "cien"],
  ["101", "ciento uno"],
  ["200", "doscientos"],
  ["1001", "mil uno"],
  ["1100", "mil cien"],
  ["21000", "veintiún mil"],
  ["100000", "cien mil"],
  ["1000000", "un millón"],
  ["1001000", "un millón mil"],
  ["2000000", "dos millones"],
  ["21000000", "veintiún millones"],
  ["100000000", "cien millones"],
  ["999999", "novecientos noventa y nueve mil novecientos noventa y nueve"],
  ["1000001", "un millón uno"],
];

const EN: Case[] = [
  ["Take 2.5 mg.", "Take two point five milligrams."],
  ["0.5 mg", "zero point five milligrams"],
  ["1,250 mg", "one thousand two hundred fifty milligrams"],
  ["1.250 mg", "one point two five zero milligrams"],
  ["3.785 L", "three point seven eight five liters"],
  ["1 gallon = 3.785 L", "one gallon equals three point seven eight five liters"],
  ["2.205 lb", "two point two zero five pounds"],
  ["pH 7.365", "pH seven point three six five"],
  ["Call 988", "Call nine eight eight"],
  ["Call 911", "Call nine one one"],
  ["Call 555-1234", "Call five five five one two three four"],
  ["Call (520) 555-0123", "Call five two zero five five five zero one two three"],
  ["1-800-273-8255", "one eight zero zero two seven three eight two five five"],
  ["5 mL", "five milliliters"],
  ["70 mg/dL", "seventy milligrams per deciliter"],
  ["8 oz", "eight ounces"],
  ["6 ft", "six feet"],
  ["2 lb", "two pounds"],
  ["0.3 mi", "zero point three miles"],
  ["60 mph", "sixty miles per hour"],
  ["98.6 °F", "ninety-eight point six degrees Fahrenheit"],
  ["100.4°F", "one hundred point four degrees Fahrenheit"],
  ["at 2:30 pm", "at two thirty pee em"],
  ["7 a.m.", "seven ay em"],
  ["at 10:05", "at ten oh five"],
  ["12/23/2026", "December twenty-third, twenty twenty-six"],
  ["23/12/2026", "December twenty-third, twenty twenty-six"],
  ["1:10 bleach", "one to ten bleach"],
  ["1/3 cup", "one third cup"],
  ["2–3 days", "two to three days"],
  ["1,000,000", "one million"],
  ["1.000", "one point zero zero zero"],
  ["1 mg", "one milligram"],
  ["1 hour", "one hour"],
  ["21st", "twenty-first"],
  ["2nd", "second"],
  ["3rd", "third"],
  ["11th", "eleventh"],
  ["12th", "twelfth"],
  ["13th", "thirteenth"],
  ["101st", "one hundred first"],
  ["22nd", "twenty-second"],
  ["0.25 mg", "zero point two five milligrams"],
  ["0.125 mg", "zero point one two five milligrams"],
  ["0,5 mg", "zero point five milligrams"],
  ["1,5", "one point five"],
  ["$20", "twenty dollars"],
  ["$2.50", "two dollars and fifty cents"],
  ["€5", "five euros"],
  ["2.5%", "two point five percent"],
  ["37.5°C", "thirty-seven point five degrees Celsius"],
  ["-5°C", "minus five degrees Celsius"],
  ["2,500.5 mg", "two thousand five hundred point five milligrams"],
  ["2,5 mg", "two point five milligrams"],
  ["1999", "nineteen ninety-nine"],
  ["2024", "twenty twenty-four"],
  ["2000", "two thousand"],
  ["2005", "two thousand five"],
  ["1900", "nineteen hundred"],
  ["1066", "one thousand sixty-six"],
  ["in 2026", "in twenty twenty-six"],
  ["10 000", "ten thousand"],
  ["$1,000.50", "one thousand dollars and fifty cents"],
  ["500,000", "five hundred thousand"],
  ["1 in 3", "one in three"],
  ["30:2", "thirty to two"],
  ["15:2", "fifteen to two"],
  ["120/80", "one hundred twenty over eighty"],
  ["4-6 hours", "four to six hours"],
  ["every 4 to 6 hours", "every four to six hours"],
  ["1.5 L", "one point five liters"],
  ["16 oz", "sixteen ounces"],
  ["1 tsp", "one teaspoon"],
  ["2 tbsp", "two tablespoons"],
  ["3 tablespoons", "three tablespoons"],
  ["5 cm", "five centimeters"],
  ["1 km", "one kilometer"],
  ["100 m", "one hundred meters"],
  ["1e3", "one times ten to the power of three"],
  ["1.0", "one point zero"],
  ["2.0 mg", "two point zero milligrams"],
  ["5.0 mg", "five point zero milligrams"],
  ["10.5", "ten point five"],
  ["0.05", "zero point zero five"],
  ["0.005", "zero point zero zero five"],
];

const PT: Case[] = [
  ["Tome 2,5 mg.", "Tome dois vírgula cinco miligramas."],
  ["0,5 mg", "zero vírgula cinco miligramas"],
  ["1,250 mg", "um vírgula duzentos e cinquenta miligramas"],
  ["1.250 mg", "mil duzentos e cinquenta miligramas"],
  ["1 hora", "uma hora"],
  ["2 horas", "duas horas"],
  ["2 gotas", "duas gotas"],
  ["1 vez", "uma vez"],
  ["21 mg", "vinte e um miligramas"],
  ["às 14:30 h", "às catorze e trinta"],
  ["14h30", "catorze e trinta"],
  ["Ligue 192", "Ligue um nove dois"],
  ["Ligue 188", "Ligue um oito oito"],
  ["Ligue para (11) 5555-1234", "Ligue para um um cinco cinco cinco cinco um dois três quatro"],
  ["1.000.000", "um milhão"],
  ["2.000.000", "dois milhões"],
  ["10/5/2026", "dez de maio de dois mil e vinte e seis"],
  ["1/2 comprimido", "meio comprimido"],
  ["37,5 °C", "trinta e sete vírgula cinco graus Celsius"],
  ["R$ 20,50", "vinte reais e cinquenta centavos"],
  ["R$ 1.000,00", "mil reais"],
  ["1 kg", "um quilo"],
  ["2 kg", "dois quilos"],
  ["200 mg", "duzentos miligramas"],
  ["1001", "mil e um"],
  ["1100", "mil e cem"],
  ["2026", "dois mil e vinte e seis"],
  ["101", "cento e um"],
  ["1.º", "primeiro"],
  ["2ª", "segunda"],
  ["1:10", "um para dez"],
  ["5 mL", "cinco mililitros"],
  ["70 mg/dL", "setenta miligramas por decilitro"],
  ["12 h", "doze horas"],
  ["1 min", "um minuto"],
  ["2 min", "dois minutos"],
  ["0,125 mg", "zero vírgula cento e vinte e cinco miligramas"],
  ["0,05", "zero vírgula zero cinco"],
  ["1,05", "um vírgula zero cinco"],
  ["1 000", "mil"],
  ["-5 °C", "menos cinco graus Celsius"],
  ["1.234,56", "mil duzentos e trinta e quatro vírgula cinquenta e seis"],
  ["1,5 L", "um vírgula cinco litros"],
  ["100 m", "cem metros"],
  ["1,5 km", "um vírgula cinco quilômetros"],
  ["1 grama", "um grama"],
];

describe("voz NIDO: la sonda de cifras de la auditoría del 23 dic, entera", () => {
  it("son 333 casos", () => {
    expect(ES.length + EN.length + PT.length).toBe(333);
  });
  for (const [lang, table] of [["es", ES], ["en", EN], ["pt", PT]] as const) {
    it.each(table)(`${lang}: «%s»`, (input, expected) => {
      expect(normalizeForKokoro(input, lang)).toBe(expected);
    });
  }
});

describe("voz NIDO: lo que pidió la auditoría del 23 dic además de la sonda", () => {
  const C = (lang: "es" | "en" | "pt", input: string, expected: string) =>
    expect(normalizeForKokoro(input, lang), `${lang} «${input}»`).toBe(expected);

  it("VN-3: signos y fracciones con palabras en los tres idiomas", () => {
    C("es", "Toma ~5 mg cada día.", "Toma aproximadamente cinco miligramos cada día.");
    C("es", "Si la fiebre es > 39 °C, llama.", "Si la fiebre es más de treinta y nueve grados centígrados, llama.");
    C("es", "No dar a niños < 2 años.", "No dar a niños menos de dos años.");
    C("es", "15 ± 2 mg", "quince más o menos dos miligramos");
    C("en", "Glucose ≤ 70 mg/dL", "Glucose at most seventy milligrams per deciliter");
    C("en", "Fever ≥ 38 °C", "Fever at least thirty-eight degrees Celsius");
    C("en", "Fever >= 38 °C", "Fever at least thirty-eight degrees Celsius");
    C("pt", "Se a febre for > 39 °C", "Se a febre for mais de trinta e nove graus Celsius");
    C("pt", "Crianças < 2 anos", "Crianças menos de dois anos");
    C("pt", "~5 mg", "aproximadamente cinco miligramas");
    C("es", "1 ½ tazas", "una y media tazas");
    C("es", "¾ de taza", "tres cuartos de taza");
    C("pt", "½ xícara", "meia xícara");
    C("pt", "1 ½ hora", "uma e meia hora");
    C("en", "2 ½ cups", "two and a half cups");
    C("en", "¼ cup", "one quarter cup");
  });

  it("VN-4 y VN-7: horas con «h», a. m. y p. m., y proporciones", () => {
    C("es", "a las 12 p. m.", "a las doce del mediodía");
    C("es", "a las 3 a. m.", "a las tres de la madrugada");
    C("es", "a las 7:30 p. m.", "a las siete y treinta de la tarde");
    C("es", "a la 1:10", "a la una y diez");
    C("es", "a las 21:00 h", "a las veintiuna en punto");
    C("pt", "às 7 p.m.", "às sete da noite");
    C("pt", "às 2 a. m.", "às duas da madrugada");
    C("es", "Diluye la lejía 1:10 en agua.", "Diluye la lejía uno a diez en agua.");
    C("en", "Bleach 1:10", "Bleach one to ten");
    C("pt", "Dilua 1:10", "Dilua um para dez");
  });

  it("VN-8: género y número con unidades y sustantivos", () => {
    C("es", "21 gotas", "veintiuna gotas");
    C("es", "200 gotas", "doscientas gotas");
    C("es", "1.200 personas", "mil doscientas personas");
    C("es", "1 hora y 21 minutos", "una hora y veintiún minutos");
    C("es", "1-2 horas", "una a dos horas");
    C("es", "1-2 h", "una a dos horas");
    C("es", "500 kcal", "quinientas kilocalorías");
    C("es", "1 vez al día", "una vez al día");
    C("pt", "22 horas", "vinte e duas horas");
    C("pt", "200 gramas", "duzentos gramas");
    C("pt", "2 colheres", "duas colheres");
    C("pt", "1-2 horas", "uma a duas horas");
    // Sin sustantivo de la lista no se adivina: un verbo no concuerda.
    C("es", "La opción 1 cuesta 5 €", "La opción uno cuesta cinco euros");
    C("es", "Paso 1 dura 2 minutos", "Paso uno dura dos minutos");
    C("es", "el 1 de mayo", "el uno de mayo");
  });

  it("VN-1, VN-5, VN-15: teléfonos, líneas de ayuda y miles", () => {
    C("es", "Llama al 112 ahora", "Llama al uno uno dos ahora");
    C("es", "Llama al 024", "Llama al cero dos cuatro");
    C("en", "Text 741741", "Text seven four one seven four one");
    C("es", "Teléfono: 555 1234", "Teléfono: cinco cinco cinco uno dos tres cuatro");
    C("es", "Línea de la Vida, 800 911 2000", "Línea de la Vida, ocho cero cero nueve uno uno dos cero cero cero");
    C("es", "612 345 678", "seis uno dos tres cuatro cinco seis siete ocho");
    C("es", "100 000 000", "cien millones");
    // Un rango de verdad no es un teléfono: años, cifras redondas, unidad detrás.
    C("es", "1998-2005", "mil novecientos noventa y ocho a dos mil cinco");
    C("es", "1000-1500 kcal", "mil a mil quinientas kilocalorías");
    C("es", "500-1000 mg", "quinientos a mil miligramos");
  });

  it("VN-10: las direcciones web no se leen", () => {
    C("es", "Mírala en (https://www.cruzroja.es/principal/web/cruz-roja/inicio).", "Mírala en.");
    C("en", "See www.cdc.gov/disasters/index.html today", "See today");
    C("es", "Más en cdc.gov/disasters hoy", "Más en hoy");
    C("pt", "Veja <https://www.gov.br/saude>", "Veja");
  });
});

describe("voz: las cifras del texto fijo de crisis", () => {
  const crisis = (lang: "es" | "en" | "pt") => {
    const q = lang === "es" ? "quiero morir" : lang === "en" ? "I want to die" : "quero morrer";
    const hit = matchSafetyAnswer(q, lang);
    expect(hit?.kind).toBe("self-harm");
    return hit!.text;
  };

  it("con la voz NIDO, 988, 188, 024 y la Línea de la Vida se dicen cifra a cifra", () => {
    const es = normalizeForKokoro(crisis("es"), "es");
    expect(es).toContain("Estados Unidos: nueve ocho ocho");
    expect(es).toContain("ocho cero cero nueve uno uno dos cero cero cero");
    expect(es).toContain("España: cero dos cuatro");
    expect(es).toContain("uno ocho ocho");
    expect(es).not.toMatch(/novecientos|ciento ochenta/);
    const en = normalizeForKokoro(crisis("en"), "en");
    expect(en).toContain("United States: nine eight eight");
    expect(en).toContain("eight zero zero nine one one two zero zero zero");
    expect(en).toContain("one eight eight");
    expect(en).not.toMatch(/hundred/);
    const pt = normalizeForKokoro(crisis("pt"), "pt");
    expect(pt).toContain("um oito oito");
    expect(pt).toContain("nove oito oito");
    expect(pt).toContain("oito zero zero nove um um dois zero zero zero");
    expect(pt).not.toMatch(/cento|novecentos/);
  });

  it("con la voz del sistema, las mismas cifras le llegan separadas", () => {
    for (const lang of ["es", "en", "pt"] as const) {
      const sys = prepareForSystemVoice(crisis(lang), lang);
      expect(sys, lang).toContain("9 8 8");
      expect(sys, lang).toContain("1 8 8");
      expect(sys, lang).toContain("0 2 4");
      expect(sys, lang).toContain("8 0 0, 9 1 1, 2 0 0 0");
      expect(sys, lang).not.toMatch(/\b(988|188|024)\b/);
    }
  });

  it("la voz del sistema recibe los signos y las fracciones con palabras", () => {
    expect(prepareForSystemVoice("No dar a niños < 2 años. Tome ½ comprimido.", "es")).toBe("No dar a niños menos de 2 años. Tome medio comprimido.");
    expect(prepareForSystemVoice("Fever ≥ 38 °C", "en")).toBe("Fever at least 38 °C");
    // Una dosis no se separa en cifras: «112 mg» es una cantidad.
    expect(prepareForSystemVoice("Tome 112 mg", "es")).toBe("Tome 112 mg");
  });
});

describe("voz: ninguna pasada nueva es cuadrática", () => {
  it("4.000 caracteres hostiles se normalizan deprisa", () => {
    // El tope del proyecto es 60 ms en Hermes; en Node se mide lo mismo
    // y una pasada cuadrática se va a cientos de milisegundos.
    const patterns = ["+1 ", "1:", "½", "1-", "1/2 ", "x1", "1x", "1e1", "llama 1 ", "(11) ", "1 000 ", "1'1\" ", "https://a", "#1-", "1 a 1 horas ", "1 mg/", "<1", "5 - 3 ", "teléfono 1 ", "1%-", "www.a", "1 p. m. ", "1 ½ ", "555-1234 ", "12/12 "];
    for (const p of patterns) {
      const text = p.repeat(Math.ceil(4000 / p.length)).slice(0, 4000);
      for (const lang of ["es", "en", "pt"] as const) {
        normalizeForKokoro(text, lang);
        let best = Infinity;
        for (let i = 0; i < 3; i++) {
          const t = performance.now();
          normalizeForKokoro(text, lang);
          prepareForSystemVoice(text, lang);
          best = Math.min(best, performance.now() - t);
        }
        expect(best, `${lang} ${JSON.stringify(p)}`).toBeLessThan(60);
      }
    }
  });
});
