/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * glossary.ts: palabras que no se pueden dejar a la suerte del modelo.
 *
 * Son las que cambian de sentido entre lenguas («cita» no es «quote», «receta»
 * no es «recipe» en la farmacia, «oficina» es un taller en portugués) o las que
 * en salud, urgencias, trámites y dinero tienen una sola traducción segura. Con
 * lo dicho van al modelo solo las que aparecen, como pide la ficha del modelo de
 * traducir. Cada lengua lleva primero la palabra que se quiere ver escrita y
 * después las otras formas en que alguien puede decirla. Se quedan fuera las que
 * en una charla corriente dicen otra cosa: una pista mala es peor que ninguna.
 */
import type { TalkLang } from "./translate";

export interface Term {
  es: readonly string[];
  en: readonly string[];
  pt: readonly string[];
  /** Solo cuenta si en la frase hay algo de esto. */
  near?: RegExp;
}

/** «=» delante: se puede escribir al traducir, pero no se reconoce al oírla, porque también dice otra cosa («tip», «cold»). */
const term = (es: string, en: string, pt: string, near?: RegExp): Term => ({ es: es.split("|"), en: en.split("|"), pt: pt.split("|"), ...(near ? { near } : {}) });

/** «Venció» es ganar o caducar: caduca lo que tiene fecha. */
const LAPSES = /medic|remedi|pastill|comprimid|pill|jarabe|xarope|vacun|vacin|permis|licen|carteira|visa|visto|pasaport|passaport|passport|document|contrat|lease|segur|insurance|tarjet|cartao|card|leche|leite|milk|comida|food|lata|plazo|prazo|pago|pagamento|payment|factura|fatura|bill|renta|aluguel/;

export const GLOSSARY: readonly Term[] = [
  // Salud y urgencias
  term("cita médica|cita con el médico|cita con el doctor", "doctor's appointment|medical appointment", "consulta médica"),
  term("cita|citas", "appointment|appointments", "consulta|hora marcada"),
  term("receta médica|receta", "prescription|prescriptions", "receita médica|receita"),
  term("sala de urgencias|urgencias|sala de emergencias", "emergency room", "pronto-socorro|pronto socorro"),
  term("presión alta|presión arterial alta", "high blood pressure", "pressão alta"),
  term("presión baja", "low blood pressure", "pressão baixa"),
  term("derrame cerebral", "stroke", "AVC|derrame cerebral"),
  term("ataque al corazón|infarto", "heart attack", "ataque cardíaco|infarto"),
  term("convulsión|convulsiones", "seizure|seizures", "convulsão|convulsões"),
  term("mareado|mareada|mareo", "dizzy|dizziness", "tonto|tonta|tontura"),
  term("embarazada", "pregnant", "grávida"),
  term("estreñido|estreñida", "constipated", "com prisão de ventre"),
  term("resfriado|resfrío|gripa", "=cold|a cold", "resfriado"),
  term("marcapasos", "pacemaker", "marca-passo"),
  term("anticoagulante|anticoagulantes", "blood thinner|blood thinners", "anticoagulante|anticoagulantes"),
  term("jarabe", "syrup", "xarope"),
  term("inhalador", "inhaler", "bombinha|inalador"),
  term("puntos de sutura", "stitches", "=pontos|levar pontos|pontos da cirurgia"),
  term("coágulo", "blood clot", "coágulo"),
  term("hinchado|hinchada", "swollen", "inchado|inchada"),
  term("sarpullido|ronchas", "rash", "erupção na pele"),
  term("se está ahogando con comida|atragantado|atragantada", "choking", "engasgado|engasgada"),
  term("intoxicación alimentaria", "food poisoning", "intoxicação alimentar"),
  term("sobredosis", "overdose", "overdose"),
  term("en ayunas", "on an empty stomach|fasting", "em jejum"),
  term("vencido|vencida|caducado|caducada", "expired", "vencido|vencida"),
  term("venció|caducó", "=expired", "venceu", LAPSES),
  term("vence|caduca", "expires", "vence", LAPSES),
  term("pila de botón|batería de botón", "button battery", "pilha botão|bateria botão|pilha tipo botão"),
  term("gotas para el oído|gotas para los oídos|gotas óticas", "ear drops", "gotas para o ouvido|gotas de ouvido"),
  term("gotas para los ojos|colirio", "eye drops", "colírio|gotas para os olhos"),
  term("está convulsionando|convulsionando", "having a seizure", "tendo uma convulsão|convulsionando"),
  term("pastilla|comprimido", "pill", "comprimido"),
  term("pastillas|comprimidos", "pills", "comprimidos"),
  term("cucharadita|cucharaditas", "teaspoon|teaspoons", "colher de chá|colheres de chá"),
  term("cucharada|cucharadas", "tablespoon|tablespoons", "colher de sopa|colheres de sopa"),
  term("cada tercer día|un día sí y otro no", "every other day", "dia sim, dia não|em dias alternados"),
  term("pomada|ungüento", "ointment", "pomada"),
  term("supositorio", "suppository", "supositório"),
  term("vacuna|vacunas", "vaccine|vaccines", "vacina|vacinas"),
  term("inyección", "injection", "injeção"),
  term("suero", "IV fluids|IV", "soro"),
  term("suero oral|suero vida oral", "oral rehydration solution", "soro caseiro|soro oral"),
  term("azúcar en la sangre", "blood sugar", "açúcar no sangue|glicose"),
  term("se le rompió la fuente|se me rompió la fuente|rompí fuente", "my water broke|her water broke", "a bolsa estourou|minha bolsa estourou"),
  term("aborto espontáneo", "miscarriage", "aborto espontâneo"),
  term("dolor de muelas", "toothache", "dor de dente"),
  term("riñón|riñones", "kidney|kidneys", "rim|rins"),
  term("hígado", "liver", "fígado"),
  term("vejiga", "bladder", "bexiga"),
  term("vesícula", "gallbladder", "vesícula"),
  term("tobillo", "ankle", "tornozelo"),
  term("cadera", "hip", "quadril"),
  term("quemadura|quemaduras", "burn|burns", "queimadura|queimaduras"),
  term("esguince|torcedura", "sprain", "entorse|torção"),
  term("fractura|hueso roto", "fracture|broken bone", "fratura|osso quebrado"),
  term("mordedura de víbora|mordedura de serpiente", "snake bite", "picada de cobra"),
  term("alacrán|escorpión", "scorpion", "escorpião"),
  term("desmayo|se desmayó|me desmayé", "fainting|fainted|passed out", "desmaio|desmaiou|desmaiei"),
  term("alta médica", "hospital discharge", "alta médica|alta do hospital"),
  // Peligros y avisos
  term("fuga de gas", "gas leak", "vazamento de gás"),
  term("inundación", "flood", "enchente|inundação"),
  term("incendio", "=fire|the fire|a fire", "incêndio"),
  term("derrumbe|deslave", "landslide", "deslizamento de terra"),
  term("refugio|albergue", "shelter", "abrigo"),
  term("evacuar|evacuación", "evacuate|evacuation", "evacuar|evacuação"),
  term("cinturón de seguridad", "seat belt", "cinto de segurança"),
  term("agua potable", "drinking water", "água potável"),
  // Trámites
  term("abogado|abogada", "lawyer|attorney", "advogado|advogada"),
  term("audiencia", "=hearing|court hearing|court date", "audiência"),
  term("orden de arresto", "arrest warrant", "mandado de prisão"),
  term("fianza", "bail", "fiança"),
  term("contrato de renta|contrato de alquiler", "lease", "contrato de aluguel"),
  term("casero|casera|dueño de la casa", "landlord|landlady", "proprietário|dono da casa"),
  term("inquilino|inquilina", "tenant", "inquilino|inquilina"),
  term("desalojo", "eviction", "despejo"),
  term("fecha límite|plazo", "deadline", "prazo"),
  term("firma", "signature", "assinatura"),
  term("apellido|apellidos", "last name|surname", "sobrenome"),
  term("acta de nacimiento|partida de nacimiento", "birth certificate", "certidão de nascimento"),
  term("licencia de conducir|licencia de manejo", "driver's license", "carteira de motorista"),
  term("permiso de trabajo", "work permit", "autorização de trabalho"),
  term("seguro médico", "health insurance", "plano de saúde|seguro de saúde"),
  term("trámite|trámites", "paperwork|procedure", "trâmite|procedimento"),
  term("comprobante de domicilio", "proof of address", "comprovante de residência"),
  term("multa|multas", "=fine|traffic ticket|parking ticket|a fine of", "multa|multas"),
  term("testigo|testigos", "witness|witnesses", "testemunha|testemunhas"),
  term("denuncia", "police report", "boletim de ocorrência|denúncia"),
  term("custodia de los hijos|custodia", "custody", "guarda dos filhos|a guarda"),
  term("asilo", "asylum", "asilo"),
  // Dinero y trabajo
  term("depósito|fianza del alquiler", "deposit", "depósito|caução"),
  term("deuda|deudas", "debt|debts", "dívida|dívidas"),
  term("préstamo", "loan", "empréstimo"),
  term("cuota|mensualidad", "monthly payment|installment", "prestação|mensalidade"),
  term("recargo|recargo por mora", "late fee|surcharge", "multa por atraso"),
  term("el turno|mi turno", "the shift|my shift", "o turno|meu turno"),
  term("en efectivo|efectivo", "in cash|cash", "em dinheiro|dinheiro vivo"),
  term("=el cambio|mi cambio|su cambio", "=the change|my change|your change", "o troco|meu troco|seu troco"),
  term("propina", "=tip|leave a tip|the tip is|tip included", "gorjeta"),
  term("sueldo|salario", "salary|wages", "salário"),
  term("horas extra|horas extras", "overtime", "horas extras"),
  term("reembolso", "refund", "reembolso"),
  term("factura|facturas", "=bill|invoice|the bill|my bill", "fatura|nota fiscal"),
  // Días
  term("pasado mañana", "the day after tomorrow|day after tomorrow", "depois de amanhã"),
  term("anteayer|antier|antes de ayer", "the day before yesterday|day before yesterday", "anteontem|antes de ontem"),
  // Palabras que engañan
  term("oficina|oficinas", "office|offices", "escritório|escritórios"),
  term("taller mecánico|taller", "repair shop|auto shop", "oficina mecânica|oficina"),
  term("recibo de la luz|recibo de luz", "electric bill", "conta de luz"),
  term("se fue la luz|no hay luz", "the power is out|the power went out", "acabou a luz|faltou luz"),
  term("cortar la luz|cortan la luz|cortaron la luz|corta la luz", "cut off the power|cut off my power", "cortar a luz|cortaram a luz|corta a luz"),
  term("gasolinera", "gas station", "posto de gasolina"),
  term("cuadra|cuadras", "block|blocks", "quarteirão|quarteirões"),
  term("vaso", "=glass|a glass|a glass of", "copo"),
  term("polvo", "dust", "poeira|pó"),
  term("exquisito|exquisita", "delicious", "delicioso|deliciosa"),
  term("baño", "bathroom|restroom", "banheiro"),
  term("basura", "trash|garbage", "lixo"),
  term("ahorita", "right now", "agora mesmo"),
];

const flat = (s: string): string => ` ${s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Las palabras del glosario que salen en lo dicho: primero las más largas, y sin repetir trozo. */
export function termsIn(text: string, from: TalkLang, to: TalkLang, max = 6): { said: string; wanted: string }[] {
  let left = flat(text);
  const whole = left;
  const out: { said: string; wanted: string }[] = [];
  const all = GLOSSARY.filter((g) => !g.near || g.near.test(whole))
    .flatMap((g) => g[from].filter((said) => !said.startsWith("=")).map((said) => ({ said, wanted: g[to][0]!.replace(/^=/, "") })))
    .sort((a, b) => b.said.length - a.said.length);
  for (const x of all) {
    const w = flat(x.said);
    if (!left.includes(w)) continue;
    left = left.replaceAll(w, " · ");
    out.push(x);
    if (out.length === max) break;
  }
  return out;
}
