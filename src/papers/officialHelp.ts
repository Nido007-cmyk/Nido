/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * officialHelp.ts: a quién preguntar, según el papel y el país, con su fuente.
 *
 * Cada ficha sale de la página oficial que se nombra, leída el día que dice
 * `read`. Viaja dentro de la app: no hace falta internet. NIDO no abre esas
 * páginas; enseña el nombre del sitio para quien quiera comprobarlo.
 *
 * Y dos cosas que se buscan en el propio papel: el código de una carta del IRS y
 * las señales de estafa que describe la FTC.
 */
import { paperSentences, type PaperKind, type PaperReading } from "./readPaper";

export type HelpId =
  | "scam" | "cp14" | "cp2000" | "hud" | "goToCourt" | "legalAid" | "debtRights" | "irs" | "taxAdvocate" | "eoir" | "moved"
  | "medicalBill" | "ssa" | "energy" | "line211" | "condusef" | "incibe";

export interface OfficialHelp {
  id: HelpId;
  phone?: string;
  /** La página de donde sale, para leerla: no se abre. */
  source: string;
  /** El día en que se leyó. */
  read: string;
}

interface Entry extends OfficialHelp {
  countries: readonly string[] | "all";
  kinds: readonly PaperKind[] | "all";
  /** Solo si el papel lo dice. */
  when?: RegExp;
}

const READ = "2026-12-29";
const US = ["US", "PR"] as const;

/**
 * Tarjetas de regalo, criptomonedas y oro: en un papel que se dice oficial,
 * con que los pida basta. La FTC avisa de que el gobierno nunca lo exige.
 */
const SCAM_STRONG =
  /\b(?:(?:gift|google play|itunes|steam|prepaid|reload\w*) ?cards?|tarjetas? (?:de regalo|google play|itunes|steam|prepago)|cart(?:ao|oes) (?:de )?presente|cart(?:ao|oes) pre-?pagos?|vales? presente|bitcoins?|crypto\w*|criptomonedas?|criptomoedas?|gold bars?|lingotes?)\b/;
/**
 * Estos los aceptan también oficinas de verdad (el IRS, PayPal y Venmo, con sus
 * procesadores: irs.gov, leída el 2026-12-29). Solo cuentan si el papel los
 * exige y no da ninguna forma corriente de pagar.
 */
const SCAM_WEAK =
  /\b(?:wire transfer|wire (?:the|your|this)|western union|money ?gram|zelle|cash ?app|venmo|apple pay|google pay|paypal|payment app|transferencias? (?:bancaria|electronica|inmediata|imediata)s?|aplicacion de pago|app de pagos?|aplicativo de pagamento)\b/;
const DEMANDS =
  /\b(?:must|only|exclusively|immediately|right away|at once|today|now|debe(?:ra)?n?|tiene que|solo|solamente|unicamente|exclusivamente|de inmediato|inmediatamente|hoy|ahora|deve(?:ra)?|tem que|somente|apenas|imediatamente|hoje|agora)\b/;
const ORDINARY =
  /\b(?:checks?|cheques?|money orders?|giro postal|(?:credit|debit|bank) cards?|tarjetas? de (?:credito|debito)|cart(?:ao|oes) de (?:credito|debito)|direct (?:debit|pay)|bank account|debito automatico|domiciliacion|cash(?! ?app)|efectivo|dinheiro|boleto|in person|en persona|en ventanilla|pessoalmente|by mail|por correo|payment plan|plan de pagos)\b/;
/** «Nunca pedimos…», «no aceptamos…», «cuidado con…»: avisa de la estafa, no la hace. */
const WARNS =
  /\b(?:never|nunca|jamas|jamais|(?:do|does|will|would|can)(?: not|n't|n.t) (?:\w+ ){0,2}(?:ask|accept|demand|request|require|take|call)|no (?:\w+ ){0,2}(?:pid|acept|exig|solicit)\w*|nao (?:\w+ ){0,2}(?:ped|aceit|exig|solicit)\w*|beware|scams?|scammers?|fraud|estafas?|fraudes?|golpes?|cuidado con|cuidado com)\b/;
const OFFICE = /\b(?:irs|internal revenue|social security|seguro social|uscis|immigration|inmigracion|court|sheriff|police|policia|juzgado|tribunal|government|gobierno|governo|medicare|treasury|hacienda|sat|receita federal|warrant)\b/;

const ENTRIES: readonly Entry[] = [
  { id: "cp14", countries: US, kinds: ["tax"], when: /\bcp ?14\b/, source: "taxpayeradvocate.irs.gov", read: READ },
  { id: "cp2000", countries: US, kinds: ["tax"], when: /\bcp ?2000\b/, source: "irs.gov/cp2000", read: READ },
  { id: "goToCourt", countries: US, kinds: ["eviction"], source: "consumerfinance.gov", read: READ },
  { id: "hud", countries: US, kinds: ["eviction"], phone: "1-800-569-4287", source: "consumerfinance.gov", read: READ },
  { id: "debtRights", countries: US, kinds: ["debt"], phone: "1-855-411-2372", source: "consumerfinance.gov", read: READ },
  { id: "irs", countries: US, kinds: ["tax"], phone: "1-800-829-1040", source: "irs.gov/notice", read: READ },
  { id: "taxAdvocate", countries: US, kinds: ["tax"], phone: "1-877-777-4778", source: "taxpayeradvocate.irs.gov", read: READ },
  { id: "eoir", countries: US, kinds: ["immigration"], when: /\b(?:immigration court|immigration judge|removal|notice to appear|i-?862|hearing)\b/, phone: "1-800-898-7180", source: "justice.gov/eoir", read: READ },
  { id: "moved", countries: US, kinds: ["immigration"], when: /\b(?:immigration court|immigration judge|removal|notice to appear|i-?862|hearing)\b/, source: "justice.gov/eoir", read: READ },
  { id: "medicalBill", countries: US, kinds: ["medical", "insurance"], when: /\$|\bbill\b|\bbalance\b/, phone: "1-800-985-3059", source: "cms.gov/medical-bill-rights", read: READ },
  { id: "ssa", countries: US, kinds: ["benefits"], when: /\bsocial security\b/, phone: "1-800-772-1213", source: "ssa.gov", read: READ },
  { id: "energy", countries: US, kinds: ["bill"], when: /\b(?:electric\w*|gas|power|heat\w*|energy)\b/, source: "usa.gov/help-with-energy-bills", read: READ },
  { id: "legalAid", countries: US, kinds: ["eviction", "court", "debt"], source: "lawhelp.org", read: READ },
  { id: "line211", countries: US, kinds: ["eviction", "bill", "benefits"], phone: "211", source: "211.org", read: READ },
  { id: "condusef", countries: ["MX"], kinds: ["debt", "bank", "insurance"], phone: "55 5340 0999", source: "condusef.gob.mx", read: READ },
  { id: "incibe", countries: ["ES"], kinds: ["bank", "tax", "debt", "other"], phone: "017", source: "lamoncloa.gob.es", read: READ },
];

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** ¿Un papel que se dice oficial pide pagar como piden los estafadores? La línea donde lo dice, o null. */
export function scamLine(r: PaperReading): number | null {
  const lines = r.lines.map(fold);
  if (!lines.some((l) => OFFICE.test(l))) return null;
  const ordinary = lines.some((l) => ORDINARY.test(l));
  for (const s of paperSentences(r.lines)) {
    const t = fold(s.text);
    if (WARNS.test(t)) continue;
    const re = SCAM_STRONG.test(t) ? SCAM_STRONG : !ordinary && SCAM_WEAK.test(t) && DEMANDS.test(t) ? SCAM_WEAK : null;
    if (!re) continue;
    // La frase puede ocupar varias líneas: se señala la que nombra el medio de pago.
    const at = lines.findIndex((l, i) => i >= s.line && re.test(l));
    return at < 0 ? s.line : at;
  }
  return null;
}

export function officialHelp(r: PaperReading, country: string | null): OfficialHelp[] {
  const text = fold(r.lines.join("\n"));
  return ENTRIES.filter(
    (e) => country !== null && (e.countries === "all" || e.countries.includes(country)) && (e.kinds === "all" || e.kinds.includes(r.kind)) && (!e.when || e.when.test(text)),
  ).map(({ id, phone, source, read }) => ({ id, ...(phone ? { phone } : {}), source, read }));
}
