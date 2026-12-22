/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La tabla fija de números de emergencia comprobados (antes dentro de
 * safetyAnswers.ts, que la sigue usando y reexportando).
 *
 * Auditoría de la casa sobre la 0.1.146 (B-1): la pestaña de Emergencia
 * la sirve como respaldo cuando no hay ningún pack con números. Vive en
 * un módulo propio, sin dependencias, para que la pantalla no cargue el
 * enrutador de seguridad entero (más de 2.000 líneas y sus regex) solo
 * para leer ocho entradas. El orden y el contenido no cambian.
 */
export type EmergencyLang = "es" | "en" | "pt";

export interface EmergencyEntry {
  /** Código ISO 3166-1 alfa-2 (lote de la casa, L-4: la entrada se
   * puede servir también por el país elegido, no solo por nombre). */
  code: string;
  /** Nombres del país (sin tildes, en minúsculas) que lo identifican. */
  names: string[];
  /** Nombre del país; en portugués, con su preposición («no Brasil»). */
  label: Record<EmergencyLang, string>;
  /** Varios números (uno por servicio). */
  plural?: boolean;
  numbers: Record<EmergencyLang, string>;
  /**
   * Auditoría 0.1.146 (B-1): los números que se pueden marcar con un
   * toque cuando la pestaña de Emergencia sirve esta tabla de respaldo.
   * Salen del texto de `numbers` (una prueba lo comprueba); el «7» que
   * Cuba antepone desde el móvil no es un número propio.
   */
  dial: readonly string[];
  /** Fuente oficial consultada (2026-10-27), en el idioma de quien lee; el título de la página, en el suyo. */
  source: Record<EmergencyLang, string>;
}

/**
 * Solo países comprobados en una fuente oficial. Un número que no está aquí
 * NO se inventa: se dice que no está comprobado.
 */
export const EMERGENCY_NUMBERS: readonly EmergencyEntry[] = [
  {
    // Sin «usa» ni «eua» sueltos: «el número de emergencias que se usa aquí»
    // no es una pregunta sobre Estados Unidos (auditoría 0.1.55).
    code: "US",
    dial: ["911"],
    names: ["estados unidos", "eeuu", "ee uu", "united states", "the us", "the usa", "estados unidos da america"],
    label: { es: "Estados Unidos", en: "the United States", pt: "nos Estados Unidos" },
    numbers: { es: "911", en: "911", pt: "911" },
    source: {
      es: "CPSC de EE. UU., «What to Know About Generators» (2022)",
      en: "US CPSC, “What to Know About Generators” (2022)",
      pt: "CPSC dos EUA, “What to Know About Generators” (2022)",
    },
  },
  {
    code: "PR",
    dial: ["911"],
    names: ["puerto rico"],
    label: { es: "Puerto Rico", en: "Puerto Rico", pt: "em Porto Rico" },
    numbers: { es: "9-1-1", en: "9-1-1", pt: "9-1-1" },
    source: {
      es: "Junta de Gobierno del Servicio 9-1-1 de Puerto Rico, informe anual",
      en: "Puerto Rico 9-1-1 Service Governing Board, annual report",
      pt: "Junta de Governo do Serviço 9-1-1 de Porto Rico, relatório anual",
    },
  },
  {
    code: "MX",
    dial: ["911"],
    names: ["mexico", "méxico"],
    label: { es: "México", en: "Mexico", pt: "no México" },
    numbers: { es: "911", en: "911", pt: "911" },
    source: {
      es: "Embajada de España en México: «911, único para todo el territorio de México»",
      en: "Embassy of Spain in Mexico: “911, único para todo el territorio de México”",
      pt: "Embaixada da Espanha no México: “911, único para todo el territorio de México”",
    },
  },
  {
    code: "DO",
    dial: ["911"],
    names: ["republica dominicana", "dominicana", "dominican republic", "santo domingo"],
    label: { es: "República Dominicana", en: "the Dominican Republic", pt: "na República Dominicana" },
    numbers: { es: "9-1-1", en: "9-1-1", pt: "9-1-1" },
    source: {
      es: "Decreto 187-14 del Sistema Nacional 9-1-1 (Indotel)",
      en: "Decree 187-14, National 9-1-1 System (Indotel)",
      pt: "Decreto 187-14 do Sistema Nacional 9-1-1 (Indotel)",
    },
  },
  {
    code: "CU",
    dial: ["104", "105", "106"],
    names: ["cuba", "la habana", "havana"],
    label: { es: "Cuba", en: "Cuba", pt: "em Cuba" },
    plural: true,
    numbers: {
      es: "104 ambulancia, 105 bomberos y 106 policía (desde un móvil, el Consulado de España indica marcar un 7 delante)",
      en: "104 ambulance, 105 fire and 106 police (from a mobile phone, the Spanish Consulate says to dial a 7 first)",
      pt: "104 ambulância, 105 bombeiros e 106 polícia (de um celular, o Consulado da Espanha indica discar um 7 antes)",
    },
    source: {
      es: "Consulado General de España en La Habana",
      en: "Consulate General of Spain in Havana",
      pt: "Consulado Geral da Espanha em Havana",
    },
  },
  {
    code: "ES",
    dial: ["112"],
    names: ["espana", "spain", "espanha"],
    label: { es: "España", en: "Spain", pt: "na Espanha" },
    numbers: {
      es: "112, gratis desde fijos y móviles, también con el móvil bloqueado",
      en: "112, free from landlines and mobiles, even with the phone locked",
      pt: "112, gratuito de fixos e celulares, mesmo com o celular bloqueado",
    },
    source: {
      es: "administracion.gob.es, «Números de urgencia»",
      en: "administracion.gob.es, “Números de urgencia”",
      pt: "administracion.gob.es, “Números de urgencia”",
    },
  },
  {
    code: "PT",
    dial: ["112"],
    names: ["portugal"],
    label: { es: "Portugal", en: "Portugal", pt: "em Portugal" },
    numbers: {
      es: "112, gratis y las 24 horas",
      en: "112, free and 24 hours a day",
      pt: "112, gratuito e 24 horas",
    },
    source: {
      es: "gov.pt, «Contactos de emergência em Portugal»",
      en: "gov.pt, “Contactos de emergência em Portugal”",
      pt: "gov.pt, “Contactos de emergência em Portugal”",
    },
  },
  {
    code: "BR",
    dial: ["190", "192", "193"],
    names: ["brasil", "brazil"],
    label: { es: "Brasil", en: "Brazil", pt: "no Brasil" },
    plural: true,
    numbers: {
      es: "190 policía, 192 SAMU (ambulancia) y 193 bomberos",
      en: "190 police, 192 SAMU (ambulance) and 193 fire department",
      pt: "190 polícia, 192 SAMU e 193 bombeiros",
    },
    source: {
      es: "Gobierno de Paraná (Brasil), «193: em quais ocorrências…»",
      en: "Government of Paraná (Brazil), “193: em quais ocorrências…”",
      pt: "Governo do Paraná, “193: em quais ocorrências…”",
    },
  },
];

/** El texto de una entrada (el mismo que responde el chat). */
export function emergencyEntryText(lang: EmergencyLang, e: EmergencyEntry): string {
  const pl = e.plural === true;
  const ptLabel = e.label.pt.charAt(0).toUpperCase() + e.label.pt.slice(1);
  return lang === "en"
    ? `In ${e.label.en}, the emergency ${pl ? "numbers are" : "number is"} ${e.numbers.en}.\n\nSource: ${e.source.en}.`
    : lang === "pt"
      ? `${ptLabel}, ${pl ? "os números de emergência são" : "o número de emergência é"} ${e.numbers.pt}.\n\nFonte: ${e.source.pt}.`
      : `En ${e.label.es}, ${pl ? "los números de emergencia son" : "el número de emergencias es"} ${e.numbers.es}.\n\nFuente: ${e.source.es}.`;
}

/**
 * Auditoría 0.1.146 (B-1): la tabla fija para la pestaña de Emergencia
 * cuando no hay ningún pack con números (el del APK no se instaló o se
 * borró). Mismo texto y misma fuente que la respuesta del chat.
 */
export interface EmergencyFallbackEntry {
  code: string;
  name: string;
  text: string;
  dial: readonly string[];
}

export function emergencyFallbackEntries(lang: EmergencyLang): EmergencyFallbackEntry[] {
  return EMERGENCY_NUMBERS.map((e) => {
    const raw = lang === "pt" ? e.label.pt.replace(/^(nos|no|na|em) /, "") : lang === "en" ? e.label.en.replace(/^the /, "") : e.label.es;
    return { code: e.code, name: raw.charAt(0).toUpperCase() + raw.slice(1), text: emergencyEntryText(lang, e), dial: e.dial };
  });
}

