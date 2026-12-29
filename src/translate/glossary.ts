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

const t = (es: string, en: string, pt: string): Term => ({ es: es.split("|"), en: en.split("|"), pt: pt.split("|") });

export const GLOSSARY: readonly Term[] = [
  // Salud y urgencias
  t("cita médica|cita con el médico|cita con el doctor", "doctor's appointment|medical appointment", "consulta médica"),
  t("cita|citas", "appointment|appointments", "consulta|hora marcada"),
  t("receta médica|receta", "prescription|prescriptions", "receita médica|receita"),
  t("sala de urgencias|urgencias|sala de emergencias", "emergency room", "pronto-socorro|pronto socorro"),
  t("presión alta|presión arterial alta", "high blood pressure", "pressão alta"),
  t("presión baja", "low blood pressure", "pressão baixa"),
  t("derrame cerebral", "stroke", "AVC|derrame cerebral"),
  t("ataque al corazón|infarto", "heart attack", "ataque cardíaco|infarto"),
  t("convulsión|convulsiones", "seizure|seizures", "convulsão|convulsões"),
  t("mareado|mareada|mareo", "dizzy|dizziness", "tonto|tonta|tontura"),
  t("embarazada", "pregnant", "grávida"),
  t("estreñido|estreñida", "constipated", "com prisão de ventre"),
  t("resfriado|resfrío|gripa", "cold", "resfriado"),
  t("marcapasos", "pacemaker", "marca-passo"),
  t("anticoagulante|anticoagulantes", "blood thinner|blood thinners", "anticoagulante|anticoagulantes"),
  t("jarabe", "syrup", "xarope"),
  t("inhalador", "inhaler", "bombinha|inalador"),
  t("puntos de sutura", "stitches", "pontos"),
  t("coágulo", "blood clot", "coágulo"),
  t("hinchado|hinchada", "swollen", "inchado|inchada"),
  t("sarpullido|ronchas", "rash", "erupção na pele"),
  t("se está ahogando con comida|atragantado|atragantada", "choking", "engasgado|engasgada"),
  t("intoxicación alimentaria", "food poisoning", "intoxicação alimentar"),
  t("sobredosis", "overdose", "overdose"),
  t("en ayunas", "on an empty stomach|fasting", "em jejum"),
  t("vencido|vencida|caducado|caducada", "expired", "vencido|vencida"),
  // Trámites
  t("abogado|abogada", "lawyer|attorney", "advogado|advogada"),
  t("audiencia", "hearing", "audiência"),
  t("orden de arresto", "arrest warrant", "mandado de prisão"),
  t("fianza", "bail", "fiança"),
  t("contrato de renta|contrato de alquiler", "lease", "contrato de aluguel"),
  t("casero|casera|dueño de la casa", "landlord|landlady", "proprietário|dono da casa"),
  t("inquilino|inquilina", "tenant", "inquilino|inquilina"),
  t("desalojo", "eviction", "despejo"),
  t("fecha límite|plazo", "deadline", "prazo"),
  t("firma", "signature", "assinatura"),
  t("apellido|apellidos", "last name|surname", "sobrenome"),
  t("acta de nacimiento|partida de nacimiento", "birth certificate", "certidão de nascimento"),
  t("licencia de conducir|licencia de manejo", "driver's license", "carteira de motorista"),
  t("permiso de trabajo", "work permit", "autorização de trabalho"),
  t("seguro médico", "health insurance", "plano de saúde|seguro de saúde"),
  // Dinero y trabajo
  t("en efectivo|efectivo", "in cash|cash", "em dinheiro|dinheiro vivo"),
  t("el cambio|mi cambio|su cambio", "the change|my change|your change", "o troco|meu troco|seu troco"),
  t("propina", "tip", "gorjeta"),
  t("sueldo|salario", "salary|wages", "salário"),
  t("horas extra|horas extras", "overtime", "horas extras"),
  t("reembolso", "refund", "reembolso"),
  t("factura|facturas", "bill|invoice", "fatura|nota fiscal"),
  // Palabras que engañan
  t("oficina|oficinas", "office|offices", "escritório|escritórios"),
  t("taller mecánico|taller", "repair shop|auto shop", "oficina mecânica|oficina"),
  t("la luz de la casa|recibo de la luz|cortar la luz|cortan la luz|cortaron la luz|se fue la luz", "power|electricity|electric bill", "luz|conta de luz"),
  t("gasolinera", "gas station", "posto de gasolina"),
  t("cuadra|cuadras", "block|blocks", "quarteirão|quarteirões"),
  t("vaso", "glass", "copo"),
  t("polvo", "dust", "poeira|pó"),
  t("exquisito|exquisita", "delicious", "delicioso|deliciosa"),
  t("baño", "bathroom|restroom", "banheiro"),
  t("basura", "trash|garbage", "lixo"),
  t("ahorita", "right now", "agora mesmo"),
];

const flat = (s: string): string => ` ${s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Las palabras del glosario que salen en lo dicho: primero las más largas, y sin repetir trozo. */
export function termsIn(text: string, from: TalkLang, to: TalkLang, max = 6): { said: string; wanted: string }[] {
  let left = flat(text);
  const out: { said: string; wanted: string }[] = [];
  const all = GLOSSARY.flatMap((g) => g[from].map((said, i) => ({ said, wanted: g[to][Math.min(i, 0)]! })))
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
