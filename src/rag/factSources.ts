/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * De dónde sale un dato oficial y cuándo se comprobó, dicho en el idioma de NIDO.
 *
 * Los packs guardan un título por fuente, en español («Gobierno de Australia
 * (Smartraveller), consejos de viaje (EE. UU.)»), y la fecha como «2026-10-28».
 * Así salían en la pestaña de Emergencia con NIDO en inglés o en portugués. Los
 * packs van firmados y no se tocan: el título se traduce al enseñarlo. Lo que va
 * entre comillas es el título de la página oficial y se queda en su idioma. Un
 * título que no esté en estas listas sale tal como viene en el pack.
 */
import { shortDate } from "../agent/instant/calendar";

type FactLang = "es" | "en" | "pt";
interface Said {
  en: string;
  pt: string;
}

/** Fuentes que cubren muchos países: «<fuente> (<país>)». */
const BY_COUNTRY: Record<string, Said> = {
  "Gobierno de Australia (Smartraveller), consejos de viaje": {
    en: "Australian Government (Smartraveller), travel advice",
    pt: "Governo da Austrália (Smartraveller), conselhos de viagem",
  },
  "GOV.UK (FCDO), consejos de viaje": { en: "GOV.UK (FCDO), travel advice", pt: "GOV.UK (FCDO), conselhos de viagem" },
  "Secretaría de Relaciones Exteriores de México, Guía del viajero": {
    en: "Mexico's Ministry of Foreign Affairs, Traveler's Guide",
    pt: "Ministério das Relações Exteriores do México, Guia do Viajante",
  },
  "Departamento de Estado de EE. UU., información del país": {
    en: "U.S. Department of State, country information",
    pt: "Departamento de Estado dos EUA, informações do país",
  },
  "Departamento de Estado de EE. UU., consejos de viaje": {
    en: "U.S. Department of State, travel advice",
    pt: "Departamento de Estado dos EUA, conselhos de viagem",
  },
};

/** El resto, uno por uno: lo que va delante del título de la página. */
const ONE_BY_ONE: Record<string, Said> = {
  "Junta de Gobierno del Servicio 9-1-1 de Puerto Rico, informe anual": {
    en: "Puerto Rico 9-1-1 Service Governing Board, annual report",
    pt: "Junta de Governo do Serviço 9-1-1 de Porto Rico, relatório anual",
  },
  "Embajada de España en México,": { en: "Embassy of Spain in Mexico,", pt: "Embaixada da Espanha no México," },
  "Decreto 187-14 del Sistema Nacional 9-1-1 (Indotel)": {
    en: "Decree 187-14 of the National 9-1-1 System (Indotel)",
    pt: "Decreto 187-14 do Sistema Nacional 9-1-1 (Indotel)",
  },
  "Consulado General de España en La Habana": { en: "Consulate General of Spain in Havana", pt: "Consulado Geral da Espanha em Havana" },
  "El Peruano (diario oficial):": { en: "El Peruano (official gazette):", pt: "El Peruano (diário oficial):" },
  "Gobierno de la Ciudad de Buenos Aires (Study BA),": {
    en: "Buenos Aires City Government (Study BA),",
    pt: "Governo da Cidade de Buenos Aires (Study BA),",
  },
  "Sistema Nacional de Emergencias de Uruguay (gub.uy),": {
    en: "Uruguay's National Emergency System (gub.uy),",
    pt: "Sistema Nacional de Emergências do Uruguai (gub.uy),",
  },
  "Administración General del Estado (administracion.gob.es),": {
    en: "Spain's General State Administration (administracion.gob.es),",
    pt: "Administração Geral do Estado da Espanha (administracion.gob.es),",
  },
  "Governo do Paraná,": { en: "Government of Paraná,", pt: "Governo do Paraná," },
  "Consulado General de España en Andorra la Vella,": {
    en: "Consulate General of Spain in Andorra la Vella,",
    pt: "Consulado Geral da Espanha em Andorra-a-Velha,",
  },
  "Agencia de Información de Filipinas (PIA),": { en: "Philippine Information Agency (PIA),", pt: "Agência de Informação das Filipinas (PIA)," },
  "Ministerio del Interior de Francia,": { en: "French Ministry of the Interior,", pt: "Ministério do Interior da França," },
  "Ministerio del Interior de Italia,": { en: "Italian Ministry of the Interior,", pt: "Ministério do Interior da Itália," },
  "Sitio oficial de la ciudad de Stuttgart,": { en: "Official website of the city of Stuttgart,", pt: "Site oficial da cidade de Stuttgart," },
  "Gobierno de Australia, Departamento de Infraestructura,": {
    en: "Australian Government, Department of Infrastructure,",
    pt: "Governo da Austrália, Departamento de Infraestrutura,",
  },
  "Embajada de Australia en Japón, información consular": {
    en: "Australian Embassy in Japan, consular information",
    pt: "Embaixada da Austrália no Japão, informações consulares",
  },
  "Embajada de Australia en Corea del Sur, información consular": {
    en: "Australian Embassy in South Korea, consular information",
    pt: "Embaixada da Austrália na Coreia do Sul, informações consulares",
  },
  "The Hague International Centre (La Haya), emergencias y líneas de ayuda": {
    en: "The Hague International Centre, emergencies and helplines",
    pt: "The Hague International Centre (Haia), emergências e linhas de ajuda",
  },
  "OFCOM (admin.ch), quién recibe mi llamada de emergencia": {
    en: "OFCOM (admin.ch), who receives my emergency call",
    pt: "OFCOM (admin.ch), quem recebe minha chamada de emergência",
  },
  "Tox Info Suisse (toxinfo.ch), centro oficial de información toxicológica de Suiza": {
    en: "Tox Info Suisse (toxinfo.ch), Switzerland's official poison information center",
    pt: "Tox Info Suisse (toxinfo.ch), centro oficial de informação toxicológica da Suíça",
  },
  "Ciudad de Viena (wien.gv.at), contactos de emergencia": {
    en: "City of Vienna (wien.gv.at), emergency contacts",
    pt: "Cidade de Viena (wien.gv.at), contatos de emergência",
  },
  "Oficina Estatal de Seguridad Nuclear de Chequia (SÚJB), instrucciones en caso de emergencia": {
    en: "Czech State Office for Nuclear Safety (SÚJB), emergency instructions",
    pt: "Escritório Estatal de Segurança Nuclear da Tchéquia (SÚJB), instruções em caso de emergência",
  },
  "Policía de Nueva Zelanda, guía de seguridad para visitantes": {
    en: "New Zealand Police, safety guide for visitors",
    pt: "Polícia da Nova Zelândia, guia de segurança para visitantes",
  },
  // Líneas de crisis (NIDO Crisis).
  "Ministerio de Sanidad,": { en: "Spanish Ministry of Health,", pt: "Ministério da Saúde da Espanha," },
  "Gobierno de México (CONASAMA),": { en: "Government of Mexico (CONASAMA),", pt: "Governo do México (CONASAMA)," },
  "Ministerio de Salud de Chile,": { en: "Chilean Ministry of Health,", pt: "Ministério da Saúde do Chile," },
  "Ministerio de Salud de la Nación (Argentina.gob.ar),": {
    en: "Argentina's Ministry of Health (Argentina.gob.ar),",
    pt: "Ministério da Saúde da Argentina (Argentina.gob.ar),",
  },
  "Ministério da Saúde (gov.br),": { en: "Brazilian Ministry of Health (gov.br),", pt: "Ministério da Saúde (gov.br)," },
  "SPMS, Ministério da Saúde,": { en: "SPMS, Portuguese Ministry of Health,", pt: "SPMS, Ministério da Saúde de Portugal," },
  "TelefonSeelsorge Deutschland, página principal": { en: "TelefonSeelsorge Deutschland, home page", pt: "TelefonSeelsorge Deutschland, página inicial" },
};

/** El título de la fuente en `lang`. `country` es el nombre del país en ese idioma. */
export function factSourceTitle(raw: string, lang: FactLang, country: string): string {
  // Sin guion largo a la vista, como en las demás fuentes (src/ui/sourceTitle.ts).
  const title = raw.replace(/\s+—\s+/g, " · ");
  if (lang === "es") return title;
  const page = title.indexOf("«");
  const who = (page < 0 ? title : title.slice(0, page)).trim();
  // «<fuente> (<país>)»: el país, con el nombre que NIDO le da en ese idioma.
  const at = page < 0 && who.endsWith(")") ? who.lastIndexOf(" (") : -1;
  const family = at > 0 ? BY_COUNTRY[who.slice(0, at)] : undefined;
  if (family) return `${family[lang]} (${lang === "en" ? country.replace(/^the\s+/i, "") : country})`;
  const said = ONE_BY_ONE[who]?.[lang] ?? who;
  if (page < 0) return said;
  const quoted = title.slice(page);
  return `${said} ${lang === "en" ? quoted.replace(/«/g, "“").replace(/»/g, "”") : quoted}`;
}

/** «2026-10-28» → «28 de octubre de 2026». Lo que no sea una fecha se queda como está. */
export function dayInWords(iso: string, lang: FactLang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? shortDate(d, lang) : iso;
}
