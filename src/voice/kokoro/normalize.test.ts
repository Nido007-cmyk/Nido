/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { MAX_WORD_LETTERS, normalizeForKokoro } from "./normalize";

describe("voz Kokoro: el texto se lee como se diría", () => {
  it("los números de emergencia se leen cifra a cifra", () => {
    expect(normalizeForKokoro("Llama al 911 ahora.", "es")).toBe("Llama al nueve uno uno ahora.");
    expect(normalizeForKokoro("Ligue 192 agora.", "pt")).toBe("Ligue um nove dois agora.");
    expect(normalizeForKokoro("Call 911.", "en")).toBe("Call nine one one.");
  });

  it("horas, dinero, porcentajes y unidades", () => {
    expect(normalizeForKokoro("Son las 14:30 y cuesta $25.50.", "es")).toBe(
      "Son las catorce y treinta y cuesta veinticinco pesos con cincuenta centavos.",
    );
    expect(normalizeForKokoro("El 3% de 1.500 km.", "es")).toBe("El tres por ciento de mil quinientos kilómetros.");
    expect(normalizeForKokoro("It costs $12.99 and weighs 5 kg.", "en")).toBe(
      "It costs twelve dollars and ninety-nine cents and weighs five kilograms.",
    );
    expect(normalizeForKokoro("Custa R$ 10,50.", "pt")).toBe("Custa dez reais e cinquenta centavos.");
    expect(normalizeForKokoro("são 20:15.", "pt")).toBe("são vinte e quinze.");
  });

  it("en inglés, «pm» se deletrea y los años van por pares", () => {
    expect(normalizeForKokoro("Call at 3:45 pm, please.", "en")).toBe("Call at three forty-five pee em, please.");
    expect(normalizeForKokoro("In 1999 the 2nd floor.", "en")).toBe("In nineteen ninety-nine the second floor.");
  });

  it("siglas, abreviaturas y rangos", () => {
    expect(normalizeForKokoro("La OMS y la ONU, el Dr. Pérez.", "es")).toBe("La o eme ese y la ONU, el doctor Pérez.");
    expect(normalizeForKokoro("Toma 2-3 pastillas.", "es")).toBe("Toma dos a tres pastillas.");
  });
});

describe("voz Kokoro: entradas raras", () => {
  it("una tira de letras imposible de pronunciar no se lee", () => {
    expect(normalizeForKokoro("hola " + "a".repeat(49) + " adiós", "es")).toBe("hola adiós");
    expect(normalizeForKokoro("pneumonoultramicroscopicsilicovolcanoconiosis", "en")).toBe(
      "pneumonoultramicroscopicsilicovolcanoconiosis",
    );
    expect(MAX_WORD_LETTERS).toBe(48);
  });

  it("cantidades pegadas quedan como palabras separadas", () => {
    expect(normalizeForKokoro("$1$2", "en")).toBe("one dollar two dollars");
    expect(normalizeForKokoro("5%10%", "es")).toBe("cinco por ciento diez por ciento");
  });

  it("una tira enorme de cifras se lee cifra a cifra, entera", () => {
    const out = normalizeForKokoro("7".repeat(4000), "es");
    expect(out.split(" ").length).toBe(4000);
    expect(new Set(out.split(" "))).toEqual(new Set(["siete"]));
  });

  it("leer una tira de cifras cuesta según su largo, no según su cuadrado", () => {
    // Cada paso que busque un número desde cada cifra tarda cuatro veces más con el
    // doble de cifras. Hermes, el motor del teléfono, no lo disimula: 160 ms con 4.000.
    const ms = (n: number) => {
      const t = performance.now();
      normalizeForKokoro("1".repeat(n), "es");
      return performance.now() - t;
    };
    ms(20_000);
    expect(Math.min(ms(80_000), ms(80_000), ms(80_000))).toBeLessThan(1_000);
  });

  it("los rangos se siguen leyendo igual al lado de otras cifras", () => {
    expect(normalizeForKokoro("de 1.500-2.000 km", "es")).toBe("de mil quinientos a dos mil kilómetros");
    expect(normalizeForKokoro("3,5-10 mg", "es")).toBe("tres coma cinco a diez miligramos");
    expect(normalizeForKokoro("(5-10)", "es")).toBe("(cinco a diez)");
    expect(normalizeForKokoro("A .5-10", "es")).toContain(" a diez");
  });
});

describe("voz Kokoro: clase B de PREP-VOZ (2026-12-19) — el decimal menor que 1 no se lee ×1000", () => {
  it("las dosis por debajo de la unidad se leen como decimales en los tres idiomas", () => {
    // La forma estándar de escribirlas (0,125 / 0,250 / 0,500) casaba
    // con la rama de miles: «0,500 mg» sonaba «quinientos
    // miligramos». Ningún número de miles empieza por 0.
    expect(normalizeForKokoro("0,500 mg", "es")).toBe("cero coma cinco miligramos");
    expect(normalizeForKokoro("0,250 mg", "es")).toBe("cero coma veinticinco miligramos");
    expect(normalizeForKokoro("0,125 mg", "es")).toBe("cero coma ciento veinticinco miligramos");
    // N-7 (VERIF-N-CLAUDE, enmienda declarada): la fracción en
    // inglés se lee SIEMPRE cifra a cifra, también en la clase B:
    // «0.500» es «five zero zero», no «five». Las tres líneas en
    // de este caso se reescriben con esa enmienda, como la del
    // «point fifty-six» → «point five six» de la clase A.
    expect(normalizeForKokoro("0.500 mg", "en")).toBe("zero point five zero zero milligrams");
    expect(normalizeForKokoro("0.125 mg", "en")).toBe("zero point one two five milligrams");
    expect(normalizeForKokoro("0,500 mg", "en")).toBe("zero point five zero zero milligrams");
    expect(normalizeForKokoro("0,500 mg", "pt")).toBe("zero vírgula quinhentos miligramas");
    expect(normalizeForKokoro("0,250 ml", "pt")).toBe("zero vírgula duzentos e cinquenta mililitros");
  });

  it("controles de la clase C: los miles de verdad no se tocan", () => {
    expect(normalizeForKokoro("1.000", "es")).toBe("mil");
    expect(normalizeForKokoro("3,500", "es")).toBe("tres mil quinientos");
    // VN-2 (auditoría del 23 dic, enmienda declarada): «1.200 mg» en
    // español se deletrea como «1,200 mg» (N-3): con la convención de
    // México es 1,2 mg, y leerlo «mil doscientos» multiplicaba la dosis.
    expect(normalizeForKokoro("1.200 mg", "es")).toBe("uno punto dos cero cero miligramos");
    expect(normalizeForKokoro("1.000", "pt")).toBe("mil");
    expect(normalizeForKokoro("1,000", "en")).toBe("one thousand");
    expect(normalizeForKokoro("0,5 mg", "es")).toBe("cero coma cinco miligramos");
    expect(normalizeForKokoro("0,25 mg", "es")).toBe("cero coma veinticinco miligramos");
  });
});

describe("voz Kokoro: V-2 (PREP-VOZ) — el corpus entero por clases", () => {
  const C = (lang: "es" | "en" | "pt", input: string, expected: string) =>
    expect(normalizeForKokoro(input, lang), `${lang} «${input}»`).toBe(expected);

  it("clase A: miles y decimales en la misma cifra", () => {
    C("es", "Tome 2.500,5 mg", "Tome dos mil quinientos coma cinco miligramos");
    C("es", "1.234,56", "mil doscientos treinta y cuatro coma cincuenta y seis");
    // N-7: la fracción en en va cifra a cifra («point five six»,
    // enmienda declarada sobre la lectura «fifty-six» del papel).
    C("en", "Take 1,234.56 mg", "Take one thousand two hundred thirty-four point five six milligrams");
    C("en", "2,500.5", "two thousand five hundred point five");
    C("pt", "Tome 1.250,75 kg", "Tome mil duzentos e cinquenta vírgula setenta e cinco quilos");
    C("es", "1.234.567,89", "un millón doscientos treinta y cuatro mil quinientos sesenta y siete coma ochenta y nueve");
    C("es", "$2.500,5", "dos mil quinientos coma cinco pesos");
    // Los céntimos del euro se llaman así (auditoría del 23 dic).
    C("es", "€1.234,56", "mil doscientos treinta y cuatro euros con cincuenta y seis céntimos");
    C("en", "US$ 1,234.56", "one thousand two hundred thirty-four dollars and fifty-six cents");
    C("pt", "R$ 1.234,56", "mil duzentos e trinta e quatro reais e cinquenta e seis centavos");
  });

  it("clase C: el techo sube a billones y los controles de miles no se mueven", () => {
    C("es", "1.000.000.000.000", "un billón");
    C("en", "1,000,000,000,000", "one trillion");
    C("es", "999.999.999.999", "novecientos noventa y nueve mil novecientos noventa y nueve millones novecientos noventa y nueve mil novecientos noventa y nueve");
    C("es", "12.500.000", "doce millones quinientos mil");
    C("es", "pesa 3,250 kg", "pesa tres mil doscientos cincuenta kilos");
    C("pt", "2,500", "dois vírgula quinhentos");
  });

  it("clase D: los rangos se leen con su palabra, también ante unidad", () => {
    C("es", "5-10 mg", "cinco a diez miligramos");
    C("es", "10-20 ml", "diez a veinte mililitros");
    C("es", "2,5-5 mg", "dos coma cinco a cinco miligramos");
    // VN-8 (auditoría del 23 dic, enmienda declarada): la cifra
    // concuerda con la unidad («un miligramo», no «uno miligramo»).
    C("es", "0,5-1 mg", "cero coma cinco a un miligramo");
    C("es", "10 - 20 mg", "diez a veinte miligramos");
    C("es", "dosis de 5 - 10 mg", "dosis de cinco a diez miligramos");
    C("en", "5-10 mg", "five to ten milligrams");
    C("pt", "5-10 mg", "cinco a dez miligramas");
    C("es", "5 - 10", "cinco a diez");
    C("es", "cada 4-6 horas", "cada cuatro a seis horas");
    // Frontera declarada: «1-0-1» (esquema de tomas) NO es un rango:
    // no gana la palabra «a» por ninguno de sus dos guiones.
    expect(normalizeForKokoro("1-0-1", "es")).not.toContain(" a ");
  });

  it("clase E: fracciones con nombre y la pareja de tensión arterial", () => {
    C("es", "1/2 comprimido", "medio comprimido");
    C("es", "1/4", "un cuarto");
    C("es", "3/4", "tres cuartos");
    C("pt", "1/2 comprimido", "meio comprimido");
    C("pt", "3/4", "três quartos");
    C("en", "1/2 tablet", "one half tablet");
    C("en", "3/4", "three quarters");
    C("es", "120/80", "ciento veinte, ochenta");
    C("pt", "120/80", "cento e vinte por oitenta");
    C("en", "120/80", "one hundred twenty over eighty");
    C("es", "120/80 mmHg", "ciento veinte, ochenta milímetros de mercurio");
  });

  it("clase F: las fechas se leen como fechas", () => {
    C("es", "10/5/2026", "diez de mayo de dos mil veintiséis");
    C("es", "10/05/2026", "diez de mayo de dos mil veintiséis");
    C("pt", "10/05/2026", "dez de maio de dois mil e vinte e seis");
    C("en", "05/10/2026", "May tenth, twenty twenty-six");
    C("es", "2026-05-10", "diez de mayo de dos mil veintiséis");
  });

  it("clase G: el signo menos sobrevive a la unidad", () => {
    C("es", "-5 °C", "menos cinco grados centígrados");
    C("pt", "-5 °C", "menos cinco graus Celsius");
    C("en", "-5 °C", "minus five degrees Celsius");
    C("en", "-10 °F", "minus ten degrees Fahrenheit");
    C("es", "-100 mg", "menos cien miligramos");
    C("es", "-10", "menos diez");
    C("es", "-0,5", "menos cero coma cinco");
  });

  it("clase H: la tabla de unidades ampliada y las compuestas", () => {
    C("es", "1 g", "un gramo");
    C("en", "1 g", "one gram");
    C("pt", "1 g", "um grama");
    C("es", "2 L", "dos litros");
    C("es", "1,5 L", "uno coma cinco litros");
    C("es", "mide 1,75 m", "mide uno coma setenta y cinco metros");
    C("es", "cada 8 h", "cada ocho horas");
    C("es", "500 mg cada 12 h", "quinientos miligramos cada doce horas");
    C("es", "10 UI", "diez unidades internacionales");
    // VN-2: «d.ddd» ante unidad de dosis se deletrea en español, como «d,ddd» (N-3).
    C("es", "2.500 UI", "dos punto cinco cero cero unidades internacionales");
    // VN-8: con una unidad femenina las centenas concuerdan.
    C("es", "500 UI", "quinientas unidades internacionales");
    C("en", "10 IU of insulin", "ten international units of insulin");
    C("pt", "10 UI", "dez unidades internacionais");
    C("es", "5 mcg", "cinco microgramos");
    C("es", "60 lpm", "sesenta latidos por minuto");
    C("es", "120 ppm", "ciento veinte partes por millón");
    C("es", "10 mg/kg", "diez miligramos por kilo");
    C("es", "5 mg/ml", "cinco miligramos por mililitro");
    C("es", "30 mg/24 h", "treinta miligramos al día");
    C("es", "30 min", "treinta minutos");
  });

  it("clase J: caída segura y tokens mixtos", () => {
    // Ninguna cifra produce cadena vacía: separadores mezclados
    // sin forma reconocible ⇒ cifra a cifra.
    C("es", "1.234,567", "uno dos tres cuatro cinco seis siete");
    C("en", "1,234.567", "one thousand two hundred thirty-four point five six seven");
    C("es", "SpO2 95%", "ese pe o dos noventa y cinco por ciento");
    C("es", "H2O", "hache dos o");
    C("es", "vitamina B12", "vitamina be doce");
  });

  it("N-3: la dosis «d,ddd» en español se deletrea ante unidad de dosis", () => {
    C("es", "Tome 1,250 mg", "Tome uno coma dos cinco cero miligramos");
    C("es", "Tome 2,500 ml", "Tome dos coma cinco cero cero mililitros");
    C("es", "Tome 1,250 g", "Tome uno coma dos cinco cero gramos");
    // VN-2 (enmienda declarada): con punto pasa lo mismo que con coma.
    // En México «1.250 mg» es 1,25 mg; deletreado suena igual en las dos
    // convenciones. Sin unidad de dosis la regla no toca nada.
    C("es", "Tome 1.250 mg", "Tome uno punto dos cinco cero miligramos");
    C("es", "1.200 mg", "uno punto dos cero cero miligramos");
    // VN-8: «personas» es femenino: «doscientas cincuenta».
    C("es", "hay 1,250 personas", "hay mil doscientas cincuenta personas");
    C("es", "pesa 3,250 kg", "pesa tres mil doscientos cincuenta kilos");
  });

  it("N-7: la fracción en inglés, siempre cifra a cifra; el dinero intacto", () => {
    C("en", "0.250 mg", "zero point two five zero milligrams");
    C("en", "0.56", "zero point five six");
    C("en", "$20.50", "twenty dollars and fifty cents");
    C("en", "US$ 1,234.56", "one thousand two hundred thirty-four dollars and fifty-six cents");
  });

  it("SP3-VOZ-N1: los cosméticos de la guarda de la clase B", () => {
    C("pt", "1,000", "um vírgula zero");
    C("es", "00,500 mg", "cero coma cinco miligramos");
    C("pt", "00,500 mg", "zero vírgula quinhentos miligramas");
  });

  it("clase I: los controles que no se deben tocar, y la hora 24:00", () => {
    C("es", "911", "nueve uno uno");
    C("pt", "192", "um nove dois");
    C("en", "2026", "twenty twenty-six");
    C("en", "3:45 pm", "three forty-five pee em");
    C("es", "555-123-4567", "cinco cinco cinco uno dos tres cuatro cinco seis siete");
    C("es", "OMS", "o eme ese");
    C("es", "FC 120", "efe ce ciento veinte");
    C("es", "24:00", "veinticuatro en punto");
  });
});
