/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * knownClauses.ts: lo importante de un papel conocido, sin modelo.
 *
 * El modelo escribió de un aviso de desalojo que «el dueño quiere que te pagues»
 * y se dejó que podía acabar en el juzgado (Aldo, 2026-12-29). Quién paga, a
 * quién y qué pasa si no se cumple no puede depender de un modelo pequeño: aquí
 * se reconocen las frases que traen estos papeles y cada una sale con un texto
 * fijo y revisado (paper.means.* en los tres idiomas), con su línea al lado.
 *
 * Una frase que lo niega («no se le cortará el servicio») no cuenta. Lo que no
 * se reconoce no se adivina: se queda en las frases copiadas del papel.
 */
import { mainAmount, paperSentences, type PaperKind, type PaperReading } from "./readPaper";

export type ClauseId =
  | "refund"
  | "notBill"
  | "pay"
  | "payOrLeave"
  | "leave"
  | "evictionCase"
  | "goToCourt"
  | "answerCourt"
  | "sued"
  | "withoutYou"
  | "arrest"
  | "fine"
  | "removal"
  | "removalWithoutYou"
  | "shutoff"
  | "lateFee"
  | "collections"
  | "credit"
  | "wages"
  | "seize"
  | "lien"
  | "license"
  | "policyEnds"
  | "benefitsEnd"
  | "appeal"
  | "dispute"
  | "sendPapers"
  | "bring"
  | "tellBefore";

/** Las que pueden costar la casa, la libertad, el sueldo o un servicio. Van señaladas. */
const GRAVE: ReadonlySet<ClauseId> = new Set<ClauseId>([
  "payOrLeave", "leave", "evictionCase", "goToCourt", "answerCourt", "sued", "withoutYou", "arrest", "fine", "removal", "removalWithoutYou",
  "shutoff", "wages", "seize", "lien", "license", "policyEnds", "benefitsEnd",
]);

/** A quién se paga, según el papel. */
export type Payee = "landlord" | "company" | "taxes" | "collector" | "court" | "clinic" | "insurer" | "office" | "sender";
const PAYEE: Partial<Record<PaperKind, Payee>> = {
  eviction: "landlord", bill: "company", tax: "taxes", debt: "collector", court: "court", medical: "clinic", insurance: "insurer", benefits: "office", immigration: "office",
};

export interface Clause {
  id: ClauseId;
  /** La línea del papel donde empieza la frase. */
  line: number;
  grave: boolean;
  /** Tal como está en el papel. */
  amount?: string;
  payee?: Payee;
}

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’]/g, "'");

/** Lo que va detrás de «si no…» es una condición, no una negación de lo que pasa. */
const CONDITION = /\b(?:if you (?:do not|don't|fail to|are not|cannot|can't)|(?:your )?failure to|failing to|unless|si (?:usted )?no|de no|se (?:voce )?nao|caso (?:voce )?nao|em caso de nao)\b/g;
const NO = "(?:not|never|no longer|cannot|can't|won't|no|nao|nunca)";
const MONEY = /(?:us\$|r\$|\$|€)\s?\d[\d.,]*|\b\d[\d.,]*\s?(?:dollars|dolares|euros|reais|pesos)\b/;

interface Rule {
  id: ClauseId;
  is: RegExp;
  /** Solo en estos papeles. */
  only?: readonly PaperKind[];
  /** Si la frase dice también esto, no es. */
  unless?: RegExp;
}

const SERVICE = "(?:service|services|electricity|electric|power|water|gas|utilit\\w+|internet|line|account|servicio|servicios|suministro|luz|energia|agua|linea|servico|servicos|fornecimento|abastecimento)";
const COURTY: readonly PaperKind[] = ["court", "eviction", "debt", "immigration", "other"];

const RULES: readonly Rule[] = [
  { id: "notBill", is: /\bthis is not a bill\b|\besto no es una factura\b|\bno es una factura\b|\bisto nao e uma (?:fatura|conta|cobranca)\b|\bnao e uma (?:fatura|cobranca)\b/ },
  {
    id: "refund",
    is: /\b(?:you (?:are|will be) (?:due|receive|getting|entitled to) (?:a |your )?refund|your refund (?:of|is|will)|refund (?:check|of|amount)|we (?:owe|will (?:send|refund)) you|credit balance|(?:le|te) (?:devolveremos|reembolsaremos|debemos)|(?:su|tu) reembolso|saldo a (?:su|tu) favor|(?:seu|sua) (?:reembolso|restituicao)|restituicao (?:de|no valor)|saldo a seu favor)\b/,
  },
  {
    id: "payOrLeave",
    is: /\b(?:pay|cure)\b.*\b(?:or|and)\b.*\b(?:quit|vacate|move out|leave|surrender)\b|\b(?:pague|pagar)\b.*\bo\b.*\b(?:desocup\w+|desaloj\w+|abandon\w+|entreg\w+ (?:la vivienda|el inmueble|las llaves))\b|\b(?:pague|pagar)\b.*\bou\b.*\b(?:desocup\w+|deix\w+ o imovel|sai\w* do imovel)\b/,
    unless: /\b(?:if you do not|si no|se nao)\b/,
  },
  {
    id: "leave",
    is: /\b(?:you must|you are (?:hereby )?(?:required|ordered|notified) to|must) (?:immediately )?(?:vacate|move out|leave the (?:premises|property|unit)|surrender (?:the )?(?:premises|possession))|\bnotice to (?:quit|vacate)\b|\b(?:debe|debera|tiene que) (?:desocupar|desalojar|abandonar|entregar) |\b(?:deve|devera|tem que) (?:desocupar|sair d|deixar o imovel)/,
    only: ["eviction", "court", "other"],
  },
  {
    id: "evictionCase",
    is: /\b(?:evict\w*|unlawful detainer|forcible detainer|dispossess\w*|desalojo|despejo)\b.*\b(?:case|action|lawsuit|suit|complaint|court|proceedings?|file[ds]?|demanda|juicio|juzgado|tribunal|corte|acao|justica|juiz)\b|\b(?:file|filed|begin|start|commence|bring|presentar\w*|iniciar\w*|entrar com|ajuizar\w*)\b.*\b(?:evict\w*|unlawful detainer|desalojo|despejo)\b|\b(?:legal|court) (?:action|proceedings)\b.*\b(?:possession|evict\w*)\b/,
  },
  {
    id: "removalWithoutYou",
    is: /\b(?:ordered|order) (?:of )?(?:removed|removal|deported)\b.*\b(?:absen\w+|not appear|fail to appear)|\b(?:absen\w+|fail(?:ure)? to appear|do not appear)\b.*\b(?:removal|removed|deport\w+)\b|\bno (?:asiste|comparece|se presenta)\b.*\b(?:deportacion|expulsion|remocion)\b/,
  },
  { id: "removal", is: /\b(?:removal proceedings|removable from|removed from the united states|deportation proceedings|proceso de (?:deportacion|remocion|expulsion)|processo de (?:deportacao|remocao))\b/, only: ["immigration", "court", "other"] },
  { id: "arrest", is: /\b(?:warrant|arrest(?:ed)?|orden de (?:arresto|detencion|aprehension)|sera (?:arrestad\w|detenid\w)|mandado de prisao|sera preso)\b/, only: ["court", "immigration", "other"] },
  {
    id: "withoutYou",
    is: /\b(?:default judgment|judgment by default|judgment (?:may|will|can) be (?:entered|taken)|(?:decide|proceed|enter\w*)\b.*\bwithout you|in your absence|(?:judgment|decision|order|ruling|rule|decide[ds]?|decid\w+)\b.*\bagainst you|sentencia en rebeldia|en (?:su|tu) ausencia|(?:sentencia|fallo|decision|orden|resolver\w*|resolucion|decidir\w*|dictar\w*)\b.*\ben (?:su|tu) contra|sin (?:su|tu) presencia|a revelia|(?:decisao|sentenca|decidir)\b.*\bcontra voce|sem a sua presenca)\b/,
    only: COURTY,
  },
  {
    id: "fine",
    is: /\b(?:fail\w*|not|absen\w+|ignor\w+|no (?:asist\w+|comparec\w+|acud\w+|presentarse|se presenta)|nao comparec\w+)\b.*\b(?:fines?|fined|multad?[oa]?)\b|\b(?:fines?|fined|multad?[oa]?)\b.*\b(?:if you (?:do not|don't|fail)|no (?:asist\w+|comparec\w+|acud\w+)|nao comparec\w+)\b/,
    only: ["court", "immigration", "other"],
  },
  {
    id: "answerCourt",
    is: /\b(?:file|submit|serve)\b.*\b(?:written )?(?:answer|response)\b|\b(?:must|have to|required to) (?:answer|respond)\b|\bcontest\w+ (?:la demanda|por escrito)\b|\b(?:presentar|presente) (?:una |su )?(?:contestacion|respuesta)\b|\bapresentar (?:a sua |sua )?(?:contestacao|defesa)\b/,
    only: ["court", "eviction"],
  },
  {
    id: "goToCourt",
    is: /\b(?:summoned|ordered|required|commanded|must|have|scheduled) (?:to )?(?:personally )?appear\b|\bmust (?:come|report|go) to (?:court|the court\w*)\b|\b(?:debe|debera|tiene que|esta citad\w a) (?:comparecer|presentarse|acudir)\b|\bse (?:le|te) cita\b|\bqueda citad\w\b|\b(?:deve|devera|esta intimad\w a) comparecer\b|\bintimad\w a comparecer\b/,
    only: COURTY,
  },
  { id: "sued", is: /\b(?:you (?:are being|have been|may be) sued|lawsuit (?:has been |was )?(?:filed )?against you|we (?:may|will) (?:sue|take (?:legal|court) action)|(?:legal|court) action (?:may|will|against)|(?:file|bring|start|begin) a lawsuit|legal proceedings (?:will|may)|proceder\w* (?:legal|judicial)mente|proceder\w* (?:por la )?via (?:legal|judicial)|(?:lo|le|te) (?:han demandado|demandaremos)|accion(?:es)? legal(?:es)?|demanda (?:en su contra|contra usted)|acao judicial|medidas judiciais|sera processad\w)\b/, unless: /\bevict|desalojo|despejo/ },
  {
    id: "shutoff",
    is: new RegExp(`\\b(?:disconnect\\w*|shut ?-?off|turn(?:ed)? off|interrupt\\w*|suspend\\w*|terminat\\w*|cort\\w+|suspens\\w+|interrup\\w+|deslig\\w+)\\b.*\\b${SERVICE}\\b|\\b${SERVICE}\\b.*\\b(?:disconnect\\w*|shut ?-?off|turned off|interrupted|suspended|terminated|cort\\w+|suspend\\w*|suspens\\w+|deslig\\w+|interromp\\w+)\\b|\\bdisconnect\\w* (?:notice|on|date)\\b|\\baviso de corte\\b`),
    only: ["bill", "debt", "other"],
  },
  { id: "license", is: /\b(?:licen[sc]e|registration|licencia|registro del vehiculo|carteira de motorista|cnh)\b.*\b(?:suspen\w+|revok\w+|revoc\w+|cass\w+)\b|\b(?:suspen\w+|revok\w+)\b.*\b(?:licen[sc]e|registration|licencia|cnh)\b/ },
  { id: "policyEnds", is: /\b(?:policy|insurance|coverage|poliza|seguro|apolice|cobertura)\b.*\b(?:cancel\w*|laps\w+|terminat\w*|venc\w+|rescind\w+)\b|\b(?:cancel\w*|terminat\w*)\b.*\b(?:policy|insurance|coverage|poliza|seguro|apolice)\b/, only: ["insurance"] },
  {
    id: "benefitsEnd",
    is: /\b(?:benefits?|assistance|coverage|case|eligib\w+|beneficios?|ayuda|cobertura|caso|auxilio)\b.*\b(?:end(?:s|ed|ing)?|stop(?:s|ped)?|terminat\w*|clos(?:e|ed)|denied|reduc\w+|discontinu\w+|terminar\w*|cerrar\w*|cerrad\w|negad\w|suspend\w*|suspens\w+|bloque\w+|encerrad\w|cancelad\w|cortad\w)\b/,
    only: ["benefits"],
  },
  { id: "wages", is: /\b(?:garnish\w*|wage (?:assignment|attachment)|embarg\w+ (?:de |su |el )?(?:salario|sueldo)|penhora (?:de|do) salario|desconto em folha)\b/ },
  { id: "seize", is: /\b(?:levy|levied|seiz\w+|repossess\w*|foreclos\w+|embarg\w+|decomis\w+|penhora\w*|apreensao)\b/, unless: /\b(?:garnish|salario|sueldo)/ },
  { id: "lien", is: /\b(?:lien|gravamen)\b/ },
  { id: "collections", is: /\b(?:sent|send|refer\w*|turn(?:ed)? over|assign\w*|forward\w*)\b.*\bcollections?\b|\bcollection agency\b|\b(?:agencia|empresa|despacho) de cobran(?:za|ca)s?\b/, only: ["bill", "medical", "bank", "school", "other"] },
  { id: "credit", is: /\b(?:credit (?:bureaus?|reporting|report)|consumer reporting|buro de credito|historial crediticio|agencias de credito|serasa|spc|orgaos de protecao ao credito)\b/ },
  { id: "lateFee", is: /\b(?:late (?:fee|charge|payment)s?|penalt(?:y|ies)|(?:additional )?interest (?:will|may|charges?|continues)|recargos?|intereses|mora|multa|juros)\b/, unless: /\b(?:asist\w+|comparec\w+|presentarse|respond|appear)\b/ },
  { id: "dispute", is: /\b(?:dispute|contest)\b.*\b(?:debt|validity|amount|charge)\b|\b(?:disputar|impugnar|objetar)\b.*\b(?:deuda|cargo|monto)\b|\bcontestar\b.*\b(?:divida|valor|cobranca)\b/, only: ["debt", "bank", "medical", "tax", "bill"] },
  {
    id: "appeal",
    is: /\b(?:right to (?:an? )?(?:appeal|fair hearing|hearing|reconsideration)|(?:request|ask for) (?:an? )?hearing|(?:may|can|request|ask for|file) (?:an? )?(?:appeal|fair hearing|reconsideration)|(?:derecho a|puede|presentar) (?:una )?apela\w*|(?:solicitar|pedir) una audiencia|direito a? ?recurso|pode recorrer|entrar com recurso)\b/,
  },
  {
    id: "sendPapers",
    is: /\b(?:complete|fill out|return|submit|send|provide|mail)\b.*\b(?:forms?|documents?|proof|verification|renewal|application|paperwork|copies)\b|\b(?:complete|llene|devuelva|envie|mande|presente|entregue)\b.*\b(?:formularios?|documentos?|comprobantes?|solicitud|papeles)\b|\b(?:debe|debera|tiene que|necesita|favor de) (?:enviar|entregar|presentar|mandar|completar|llenar|devolver)\b.*\b(?:formularios?|documentos?|comprobantes?|solicitud|papeles)\b|\b(?:preencha|devolva|envie|apresente|entregue)\b.*\b(?:formularios?|documentos?|comprovantes?)\b/,
  },
  { id: "bring", is: /\b(?:bring|traer|traiga|lleve|trazer|traga|leve)\b/ },
  {
    id: "tellBefore",
    is: /\b(?:cancel|reschedule|cannot (?:keep|attend|make)|unable to (?:keep|attend))\b.*\b(?:call|hours|notice|contact)\b|\b(?:call|contact)\b.*\b(?:reschedule|cancel)\b|\bno puede (?:asistir|venir|acudir)\b|\bcambiar (?:su|la) cita\b|\bnao puder (?:comparecer|vir)\b|\bremarcar\b/,
    only: ["medical", "benefits", "immigration", "school", "other"],
  },
];

/** ¿La frase niega justo lo reconocido? «Su servicio no será cortado» sí; «si no paga, se cortará» no. */
function denied(sentence: string, is: RegExp): boolean {
  const s = sentence.replace(CONDITION, "@");
  const m = is.exec(s);
  if (!m) return !is.test(sentence);
  const until = s.slice(0, m.index + m[0].length);
  return new RegExp(`\\b${NO}\\b(?:\\s+\\S+){0,4}\\s+(?:be |sera |ser |sido )?(?:disconnect|shut|cort|terminat|cancel|suspend|evict|desaloj|arrest|garnish|levy|affect|afect|clos|end|stop)`).test(until);
}

const PAY = /\b(?:pay|paid|payment (?:is )?due|remit|amount due|balance due|total due|you owe|payment in full|(?:receive|send|make) (?:your )?payment|the balance is|pague|pagar|debe|adeuda|total a pagar|importe a pagar|monto a pagar|deve|valor a pagar|pagamento)\b/;

/** Lo que dice el papel, en el orden en que conviene leerlo: qué piden, qué pasa si no, qué se puede hacer. */
export function knownClauses(r: PaperReading): Clause[] {
  const sentences = paperSentences(r.lines).map((s) => ({ ...s, f: fold(s.text) }));
  const found = new Map<ClauseId, Clause>();
  for (const rule of RULES) {
    if (rule.only && !rule.only.includes(r.kind)) continue;
    const s = sentences.find((x) => rule.is.test(x.f) && !rule.unless?.test(x.f) && !denied(x.f, rule.is));
    if (s) found.set(rule.id, { id: rule.id, line: s.line, grave: GRAVE.has(rule.id) });
  }
  // Lo general sobra cuando está lo concreto.
  if (found.has("payOrLeave")) found.delete("leave");
  if (found.has("evictionCase")) found.delete("sued");
  if (found.has("removalWithoutYou")) found.delete("withoutYou");

  // Un recargo solo lleva su importe si el papel lo pone en la misma frase.
  const late = found.get("lateFee");
  const fee = late && r.amounts.find((a) => a.role === "fee" && Math.abs(a.line - late.line) <= 1);
  if (late && fee) late.amount = fee.text;

  // Quién paga a quién: solo si el papel lo pide y el dinero no es para la persona.
  const total = mainAmount(r);
  const wants = sentences.some((s) => PAY.test(s.f)) || (total !== null && PAY.test(fold(r.lines[total.line] ?? "")));
  if (total && wants && !found.has("refund") && !found.has("notBill") && r.kind !== "school") {
    found.set("pay", { id: "pay", line: total.line, grave: false, amount: total.text, payee: PAYEE[r.kind] ?? "sender" });
  }
  return ORDER.flatMap((id) => found.get(id) ?? []);
}

const ORDER: readonly ClauseId[] = [
  "notBill", "refund", "removal", "sued", "pay", "payOrLeave", "leave", "goToCourt", "answerCourt", "benefitsEnd",
  "evictionCase", "removalWithoutYou", "arrest", "withoutYou", "fine", "shutoff", "policyEnds", "license", "wages", "seize", "lien",
  "lateFee", "collections", "credit", "dispute", "appeal", "sendPapers", "bring", "tellBefore",
];

/** Un importe suelto en una frase ya copiada (para las pruebas y la revisión del modelo). */
export const hasMoney = (s: string): boolean => MONEY.test(fold(s));
