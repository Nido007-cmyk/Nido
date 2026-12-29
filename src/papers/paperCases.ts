/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * paperCases.ts: papeles inventados, con la redacción que traen los de verdad,
 * para medir qué entiende NIDO de cada uno.
 *
 * `says`: lo que tiene que salir. `never`: lo que no puede salir porque el papel
 * no lo dice o dice lo contrario. `amount`: lo que hay que pagar, o null si no
 * piden dinero. Nombres, números y direcciones son de mentira.
 */
import type { ClauseId } from "./knownClauses";
import type { PaperKind, PaperLang } from "./readPaper";

export interface PaperCase {
  id: string;
  lang: PaperLang;
  kind: PaperKind;
  text: string;
  says: ClauseId[];
  never?: ClauseId[];
  amount: string | null;
}

export const PAPER_CASES: readonly PaperCase[] = [
  {
    id: "desalojo-en", lang: "en", kind: "eviction", amount: "$1,225.00",
    says: ["pay", "payOrLeave", "evictionCase"], never: ["refund", "shutoff", "arrest"],
    text: `FIVE DAY NOTICE TO PAY OR QUIT
Date: December 27, 2026
To: Tenant, 1420 E Example St, Apt 7, Tucson, AZ
You owe rent in the amount of $1,150.00 and late
charges of $75.00.
You must pay the total of $1,225.00 within 5 days of
the date of this notice or vacate the property.
If you do not pay or move out, the landlord may file an
eviction case in Justice Court.
Landlord: Example Property Management
Phone: (520) 555-0117`,
  },
  {
    id: "luz-en", lang: "en", kind: "bill", amount: "$142.75",
    says: ["pay", "lateFee"], never: ["shutoff", "evictionCase", "sued"],
    text: `Example Electric Company
Statement date 12/18/2026
Account number 000-1234
Previous balance $96.40
Current charges $46.35
AMOUNT DUE $142.75
Due date 01/18/2027
A late fee of $5.00 applies if payment is not
received by the due date.
Questions? Call 1-800-555-0142
Please return this portion with your payment.`,
  },
  {
    id: "corte-en", lang: "en", kind: "bill", amount: "$318.20",
    says: ["pay", "shutoff"], never: ["evictionCase", "policyEnds"],
    text: `City Water Department
FINAL DISCONNECT NOTICE
Notice date January 4, 2027
Your water bill is past due. Your service will be
disconnected on January 15, 2027 unless we receive
payment.
Total amount due: $318.20
To avoid disconnection, pay the full amount or call
(520) 555-0133 to ask about a payment plan.`,
  },
  {
    id: "no-corte-en", lang: "en", kind: "bill", amount: "$61.10",
    says: ["pay"], never: ["shutoff"],
    text: `Example Gas Company
Bill date January 2, 2027
Your gas service will not be disconnected during the
winter months.
Amount due: $61.10
Payment due date: January 30, 2027`,
  },
  {
    id: "demanda-en", lang: "en", kind: "court", amount: null,
    says: ["answerCourt", "withoutYou"], never: ["arrest", "refund"],
    text: `SUPERIOR COURT OF EXAMPLE COUNTY
SUMMONS
Plaintiff: Example Credit LLC
Defendant: Rosa Example
Case No. CV-2027-00001
A lawsuit has been filed against you.
You must file a written answer with the clerk of the
court within 20 days after you receive this summons.
If you do not answer, a default judgment may be entered
against you.`,
  },
  {
    id: "citacion-en", lang: "en", kind: "court", amount: null,
    says: ["goToCourt", "arrest"], never: ["evictionCase"],
    text: `EXAMPLE MUNICIPAL COURT
NOTICE TO APPEAR
Case Number TR-55012
You are ordered to appear on February 9, 2027 at 8:30 AM
in Courtroom 3 before the judge.
If you fail to appear, a warrant may be issued for your
arrest and your driver license may be suspended.`,
  },
  {
    id: "deuda-en", lang: "en", kind: "debt", amount: "$842.16",
    says: ["pay", "dispute"], never: ["shutoff", "refund", "evictionCase"],
    text: `Example Recovery Services
This is an attempt to collect a debt.
January 6, 2027
Creditor: Example Bank
Total amount of the debt now: $842.16
You owe $842.16 to Example Bank.
If you write to us by February 12, 2027 to dispute all or
part of the debt, we must stop collection until we send
you information that shows you owe the debt.`,
  },
  {
    id: "irs-en", lang: "en", kind: "tax", amount: "$1,087.44",
    says: ["pay", "lateFee"], never: ["refund", "arrest"],
    text: `Department of the Treasury
Internal Revenue Service
Notice CP14
Notice date January 11, 2027
You have unpaid taxes for 2025
Amount due: $1,087.44
Pay the amount due of $1,087.44 by February 1, 2027 to
avoid additional penalty and interest charges.`,
  },
  {
    id: "reembolso-en", lang: "en", kind: "tax", amount: null,
    says: ["refund"], never: ["pay", "lateFee"],
    text: `Department of the Treasury
Internal Revenue Service
Notice date February 8, 2027
We changed your 2025 tax return
Your refund is $312.00
If you agree with the changes, you do not need to
respond. You should receive your refund of $312.00
within 6 weeks.`,
  },
  {
    id: "inmigracion-en", lang: "en", kind: "immigration", amount: null,
    says: ["removal", "goToCourt", "removalWithoutYou"], never: ["pay"],
    text: `UNITED STATES DEPARTMENT OF JUSTICE
IMMIGRATION COURT
NOTICE OF HEARING IN REMOVAL PROCEEDINGS
Date: January 12, 2027
You are scheduled to appear for a hearing before the
Immigration Judge on March 3, 2027 at 9:00 AM.
If you fail to appear, you may be ordered removed in
your absence.`,
  },
  {
    id: "beneficios-en", lang: "en", kind: "benefits", amount: null,
    says: ["benefitsEnd", "sendPapers", "appeal"], never: ["pay"],
    text: `Department of Economic Security
SNAP Renewal Notice
January 5, 2027
Your SNAP benefits will end on February 28, 2027 unless
you complete your renewal.
Return the enclosed form and proof of income by
February 10, 2027.
If you disagree, you have the right to a fair hearing.
You must ask for it within 90 days.`,
  },
  {
    id: "seguro-en", lang: "en", kind: "insurance", amount: "$212.00",
    says: ["pay", "policyEnds"], never: ["shutoff", "benefitsEnd"],
    text: `Example Insurance Company
NOTICE OF CANCELLATION
January 8, 2027
Policy number AZ-778812
We have not received your premium due of $212.00.
Your auto insurance policy will be cancelled on
January 25, 2027 if you do not pay $212.00.`,
  },
  {
    id: "no-es-factura-en", lang: "en", kind: "insurance", amount: null,
    says: ["notBill"], never: ["pay"],
    text: `Example Health Plan
EXPLANATION OF BENEFITS
THIS IS NOT A BILL
Claim number 99120
Provider: Example Hospital
Amount billed $1,940.00
Plan paid $1,700.00
You may owe your provider $240.00`,
  },
  {
    id: "hospital-en", lang: "en", kind: "medical", amount: "$240.00",
    says: ["pay", "collections"], never: ["notBill"],
    text: `Example Hospital
Patient: Luis Example
Statement of account January 20, 2027
Total balance due: $240.00
Please pay by February 20, 2027. Unpaid accounts may be
sent to a collection agency.
Ask our billing office about financial assistance.`,
  },
  {
    id: "embargo-en", lang: "en", kind: "court", amount: null,
    says: ["wages"], never: ["refund"],
    text: `JUSTICE COURT, EXAMPLE COUNTY
WRIT OF GARNISHMENT
Case No. CV-2026-04410
Judgment creditor: Example Finance
Your employer has been ordered to garnish your wages
until the judgment is paid.`,
  },
  {
    id: "desalojo-es", lang: "es", kind: "eviction", amount: "$9,500.00",
    says: ["pay", "payOrLeave", "evictionCase"], never: ["refund"],
    text: `AVISO DE DESALOJO
Fecha: 4 de enero de 2027
Al inquilino del departamento 3
Usted adeuda la renta de dos meses.
Total a pagar: $9,500.00
Debe pagar el total de $9,500.00 o desocupar la
vivienda en un plazo de 10 días.
Si no paga ni desocupa, el arrendador iniciará un juicio
de desalojo.`,
  },
  {
    id: "corte-es", lang: "es", kind: "bill", amount: "$1,240.00",
    says: ["pay", "shutoff"],
    text: `Compañía de Electricidad Ejemplo
AVISO DE CORTE
Fecha: 8 de enero de 2027
Total a pagar: $1,240.00
Fecha límite de pago: 20 de enero de 2027
Si no paga antes de esa fecha, su servicio de luz será
suspendido.`,
  },
  {
    id: "cita-es", lang: "es", kind: "medical", amount: null,
    says: ["bring", "tellBefore"], never: ["pay", "goToCourt"],
    text: `CLÍNICA SANTA ROSA
Fecha: 28 de diciembre de 2026
Estimada paciente:
Su cita con la Dra. Molina es el 12 de enero a las
10:30 de la mañana.
Debe traer su identificación y su tarjeta del seguro.
Si no puede asistir, llame al (520) 555-0190 con 24 horas
de anticipación.`,
  },
  {
    id: "juzgado-es", lang: "es", kind: "court", amount: null,
    says: ["goToCourt", "withoutYou"], never: ["pay"],
    text: `JUZGADO TERCERO CIVIL
CITATORIO
Expediente 123/2027
Fecha: 11 de enero de 2027
Usted debe comparecer ante el juez el 2 de febrero de
2027 a las 11:00 horas.
Si no comparece, se dictará sentencia en rebeldía.`,
  },
  {
    id: "corte-pt", lang: "pt", kind: "bill", amount: "R$ 187,90",
    says: ["pay", "shutoff"],
    text: `Companhia de Energia Exemplo
AVISO DE DÉBITO
Data: 7 de janeiro de 2027
Total a pagar: R$ 187,90
Vencimento: 22 de janeiro de 2027
Se não pagar até a data, o fornecimento de energia será
suspenso.`,
  },
  {
    id: "despejo-pt", lang: "pt", kind: "eviction", amount: "R$ 3.200,00",
    says: ["pay", "payOrLeave", "evictionCase"],
    text: `NOTIFICAÇÃO DE DESPEJO
Data: 5 de janeiro de 2027
Ao locatário
Você deve o aluguel de dois meses.
Total a pagar: R$ 3.200,00
Você deve pagar o total de R$ 3.200,00 ou desocupar o
imóvel em 15 dias.
Se não pagar, o locador vai entrar com ação de despejo.`,
  },
];
