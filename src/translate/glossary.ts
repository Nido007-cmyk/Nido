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
 * después las otras formas en que alguien puede decirla.
 */
import type { TalkLang } from "./translate";

export interface Term {
  es: readonly string[];
  en: readonly string[];
  pt: readonly string[];
}

const term = (es: string, en: string, pt: string): Term => ({ es: es.split("|"), en: en.split("|"), pt: pt.split("|") });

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
  term("resfriado|resfrío|gripa", "cold", "resfriado"),
  term("marcapasos", "pacemaker", "marca-passo"),
  term("anticoagulante|anticoagulantes", "blood thinner|blood thinners", "anticoagulante|anticoagulantes"),
  term("jarabe", "syrup", "xarope"),
  term("inhalador", "inhaler", "bombinha|inalador"),
  term("puntos de sutura", "stitches", "pontos"),
  term("coágulo", "blood clot", "coágulo"),
  term("hinchado|hinchada", "swollen", "inchado|inchada"),
  term("sarpullido|ronchas", "rash", "erupção na pele"),
  term("se está ahogando con comida|atragantado|atragantada", "choking", "engasgado|engasgada"),
  term("intoxicación alimentaria", "food poisoning", "intoxicação alimentar"),
  term("sobredosis", "overdose", "overdose"),
  term("en ayunas", "on an empty stomach|fasting", "em jejum"),
  term("vencido|vencida|caducado|caducada", "expired", "vencido|vencida"),
  // Trámites
  term("abogado|abogada", "lawyer|attorney", "advogado|advogada"),
  term("audiencia", "hearing", "audiência"),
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
  // Dinero y trabajo
  term("en efectivo|efectivo", "in cash|cash", "em dinheiro|dinheiro vivo"),
  term("el cambio|mi cambio|su cambio", "the change|my change|your change", "o troco|meu troco|seu troco"),
  term("propina", "tip", "gorjeta"),
  term("sueldo|salario", "salary|wages", "salário"),
  term("horas extra|horas extras", "overtime", "horas extras"),
  term("reembolso", "refund", "reembolso"),
  term("factura|facturas", "bill|invoice", "fatura|nota fiscal"),
  // Palabras que engañan
  term("oficina|oficinas", "office|offices", "escritório|escritórios"),
  term("taller mecánico|taller", "repair shop|auto shop", "oficina mecânica|oficina"),
  term("la luz de la casa|recibo de la luz|cortar la luz|cortan la luz|cortaron la luz|se fue la luz", "power|electricity|electric bill", "luz|conta de luz"),
  term("gasolinera", "gas station", "posto de gasolina"),
  term("cuadra|cuadras", "block|blocks", "quarteirão|quarteirões"),
  term("vaso", "glass", "copo"),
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
  const out: { said: string; wanted: string }[] = [];
  const all = GLOSSARY.flatMap((g) => g[from].map((said) => ({ said, wanted: g[to][0]! })))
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
