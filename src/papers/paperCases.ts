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
  // Escritos después que las reglas, para medirlas: la primera vez salieron bien 4 de 10, y con las reglas corregidas, 9 de otros 10.
  {
    id: "desalojo-3dias-en", lang: "en", kind: "eviction", amount: "$2,310.00",
    says: ["pay", "payOrLeave", "evictionCase"], never: ["withoutYou"],
    text: `3-DAY NOTICE TO PAY RENT OR VACATE
TO: Maria Example and all other occupants
PLEASE TAKE NOTICE that the rent is now due and payable on the
above premises in the total sum of $2,310.00.
Within three days you are required to pay the rent in full or to
quit the premises and deliver up possession.
If you fail to do so, legal proceedings will be started against you
to recover possession and the rent owed.`,
  },
  {
    id: "luz-atrasada-en", lang: "en", kind: "bill", amount: "$204.77",
    says: ["pay", "shutoff"],
    text: `Your electric bill
Service address 88 Example Rd
Past due balance $131.02
Current charges $73.75
Total due $204.77
Your account is past due. To keep your lights on, please pay
$204.77 by 01/22/2027. We may turn off your power after that
date without further notice.`,
  },
  {
    id: "jurado-en", lang: "en", kind: "court", amount: null,
    says: ["goToCourt"],
    text: `UNITED STATES DISTRICT COURT
SUMMONS FOR JURY SERVICE
Juror number 100200300
You are hereby summoned to serve as a juror and must report to
the courthouse on February 16, 2027 at 8:00 a.m.
Failure to respond may result in a fine.`,
  },
  {
    id: "irs-cp504-en", lang: "en", kind: "tax", amount: "$3,402.11",
    says: ["pay", "seize"],
    text: `Department of the Treasury
Internal Revenue Service
Notice CP504
Notice of intent to levy
Amount due immediately: $3,402.11
As we notified you before, our records show you have unpaid
taxes. If you do not call us immediately or pay the amount due,
we may seize your property, including your state tax refund.`,
  },
  {
    id: "medicaid-negado-en", lang: "en", kind: "benefits", amount: null,
    says: ["benefitsEnd", "appeal"],
    text: `Arizona Health Care Cost Containment System (AHCCCS)
Notice of decision
Your medical assistance has been denied because your income is
over the limit.
You can ask for a hearing if you think this decision is wrong.
We must get your request by March 1, 2027.`,
  },
  {
    id: "deuda-abogados-en", lang: "en", kind: "debt", amount: "$1,980.00",
    says: ["pay", "sued"], never: ["withoutYou", "evictionCase"],
    text: `LAW OFFICES OF EXAMPLE & EXAMPLE
RE: Account ending 4432
Our client has placed this account with our office for collection.
We are debt collectors.
The balance is $1,980.00. Unless we receive payment in full, our
client may file a lawsuit against you.`,
  },
  {
    id: "excursion-en", lang: "en", kind: "school", amount: null,
    says: ["sendPapers"],
    text: `Example Elementary School
Dear parents,
Our second grade students will visit the science museum on
February 4. Please sign and return the permission form by
January 29. Students need to bring a lunch.`,
  },
  {
    id: "deuda-despacho-es", lang: "es", kind: "debt", amount: "$14,300.00",
    says: ["pay", "sued"], never: ["withoutYou", "evictionCase"],
    text: `DESPACHO JURÍDICO EJEMPLO
Asunto: cobro de deuda
Le informamos que presenta un adeudo vencido con Banco Ejemplo.
Saldo total: $14,300.00
Debe liquidar el saldo total en 72 horas. De lo contrario
procederemos legalmente en su contra.`,
  },
  {
    id: "cedula-es", lang: "es", kind: "court", amount: null,
    says: ["goToCourt"], never: ["lateFee"],
    text: `TRIBUNAL SUPERIOR DE JUSTICIA
CÉDULA DE NOTIFICACIÓN
Expediente 88/2027
Se le cita para que se presente en este juzgado el día 9 de
febrero de 2027 a las 10:00 horas, con identificación oficial.
En caso de no asistir se le impondrá una multa.`,
  },
  {
    id: "inss-pt", lang: "pt", kind: "benefits", amount: null,
    says: ["benefitsEnd", "sendPapers"],
    text: `INSS - Instituto Nacional do Seguro Social
Comunicado
O seu benefício será suspenso se você não fizer a prova de vida.
Apresente um documento com foto até 28 de fevereiro de 2027.`,
  },
  {
    id: "agua-en", lang: "en", kind: "bill", amount: "$86.40",
    says: ["pay", "shutoff", "lateFee"],
    text: `CITY OF EXAMPLE WATER DEPARTMENT
WATER BILL
Service period 12/01 - 12/31
Total amount due $86.40
Due by 01/25/2027
A 10% penalty will be added after the due date. Service will be
turned off if the bill is not paid within 30 days.`,
  },
  {
    id: "demanda-citation-en", lang: "en", kind: "court", amount: null,
    says: ["answerCourt", "withoutYou"],
    text: `IN THE JUSTICE COURT, PRECINCT 4
CITATION
Plaintiff: Example Finance LLC   Defendant: John Example
You have been sued. You may employ an attorney.
If you or your attorney do not file a written answer with the
clerk by 10:00 a.m. on the Monday after 14 days, a default
judgment may be taken against you.`,
  },
  {
    id: "dentista-en", lang: "en", kind: "medical", amount: null,
    says: ["tellBefore", "bring"],
    text: `Example Family Dental
Appointment reminder
Patient: Ana Example
Your cleaning is on January 28, 2027 at 3:15 PM.
Please bring your insurance card and arrive 10 minutes early.
If you need to cancel, call us 24 hours before.`,
  },
  {
    id: "seguro-cancelado-en", lang: "en", kind: "insurance", amount: "$148.00",
    says: ["pay", "policyEnds"],
    text: `EXAMPLE MUTUAL AUTO INSURANCE COMPANY
NOTICE OF CANCELLATION FOR NONPAYMENT
Policy number 55-1020
Premium due: $148.00
Your policy will be cancelled on February 2, 2027 unless we
receive your payment before that date.`,
  },
  {
    id: "expulsion-audiencia-en", lang: "en", kind: "immigration", amount: null,
    says: ["removal", "removalWithoutYou"],
    text: `EXECUTIVE OFFICE FOR IMMIGRATION REVIEW
NOTICE OF HEARING IN REMOVAL PROCEEDINGS
Your case has been scheduled for a master hearing before the
immigration court on March 3, 2027 at 9:00 AM.
If you fail to appear at your hearing, you may be ordered
removed from the United States in your absence.`,
  },
  {
    id: "luz-es", lang: "es", kind: "bill", amount: "$1,204.00",
    says: ["pay", "shutoff"],
    text: `COMPAÑÍA DE ELECTRICIDAD EJEMPLO
Recibo de luz
Total a pagar: $1,204.00
Fecha límite de pago: 18 ENE 2027
Corte a partir: 19 ENE 2027
Evite el corte de su servicio pagando a tiempo.`,
  },
  {
    id: "desocupar-es", lang: "es", kind: "eviction", amount: "$18,600.00",
    says: ["pay", "leave"],
    text: `NOTIFICACIÓN AL INQUILINO
Por medio de la presente, el arrendador le informa que debe
tres meses de renta, por un total de $18,600.00.
Deberá desocupar el inmueble a más tardar el 31 de enero de
2027 si no cubre la cantidad.`,
  },
  {
    id: "devolucion-es", lang: "es", kind: "tax", amount: null,
    says: ["refund"], never: ["pay"],
    text: `Agencia Tributaria
Notificación
Su declaración de la renta ha sido revisada.
Le devolveremos 312,40 € en su cuenta bancaria antes del
15 de febrero de 2027. No tiene que hacer nada.`,
  },
  {
    id: "intimacao-pt", lang: "pt", kind: "court", amount: null,
    says: ["goToCourt"],
    text: `PODER JUDICIÁRIO
2ª VARA CÍVEL
MANDADO DE INTIMAÇÃO
Fica Vossa Senhoria intimada a comparecer à audiência de
conciliação no dia 10 de fevereiro de 2027, às 14h.`,
  },
  {
    id: "luz-pt", lang: "pt", kind: "bill", amount: "R$ 187,35",
    says: ["pay", "shutoff"],
    text: `COMPANHIA DE ENERGIA EXEMPLO
Conta de luz - referência 12/2026
Total a pagar R$ 187,35
Vencimento 20/01/2027
O não pagamento poderá causar a suspensão do fornecimento.`,
  },
];
