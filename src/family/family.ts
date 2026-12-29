/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * family.ts: «Los míos», sin pantalla ni base. La ficha, el plan de la familia,
 * la mochila con sus caducidades y el texto de «Estoy bien».
 *
 * NIDO no dice qué debe llevar nadie ni opina sobre su salud: guarda lo que la
 * persona escribe y avisa de las fechas que puso.
 */
import type { DisplayLang } from "../utils/safeFormat";

export const CARD_FIELDS = ["name", "birth", "blood", "allergies", "conditions", "medicines", "notes"] as const;
export type CardField = (typeof CARD_FIELDS)[number];
const CARD_MAX: Record<CardField, number> = { name: 60, birth: 30, blood: 12, allergies: 200, conditions: 200, medicines: 200, notes: 160 };

export interface FamilyContact {
  name: string;
  phone: string;
}
export const MAX_CARD_CONTACTS = 3;

export interface MedicalCard extends Record<CardField, string> {
  contacts: FamilyContact[];
  /** Se ve sin desbloquear NIDO. Apagado hasta que la persona lo enciende. */
  open: boolean;
  /** Lo que no se enseña sin desbloquear, aunque la ficha esté abierta. */
  hidden: (CardField | "contacts")[];
}

export const PLAN_FIELDS = ["near", "far", "pickUp", "notes"] as const;
export type PlanField = (typeof PLAN_FIELDS)[number];
const PLAN_MAX = 400;
export interface FamilyPlan extends Record<PlanField, string> {
  /** Alguien que vive lejos: si aquí se caen las líneas, a menudo se llega antes a otra ciudad. */
  outside: FamilyContact;
}

export interface KitItem {
  id: string;
  name: string;
  amount: string;
  /** Último día bueno, AAAA-MM-DD; "" si no caduca o no se sabe. */
  expires: string;
  /** El recordatorio de esa fecha, si lo pidió. */
  reminderId: string | null;
}
export const MAX_KIT_ITEMS = 80;

export interface Family {
  card: MedicalCard;
  plan: FamilyPlan;
  kit: KitItem[];
  /** A quién se avisó la última vez con «Estoy bien» (claves públicas). */
  notify: string[];
}

export function emptyFamily(): Family {
  return {
    card: { name: "", birth: "", blood: "", allergies: "", conditions: "", medicines: "", notes: "", contacts: [], open: false, hidden: [] },
    plan: { near: "", far: "", pickUp: "", notes: "", outside: { name: "", phone: "" } },
    kit: [],
    notify: [],
  };
}

const clean = (v: unknown, max: number): string =>
  typeof v === "string" ? [...v.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim()].slice(0, max).join("") : "";
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const contact = (v: unknown): FamilyContact => ({ name: clean(rec(v).name, 40), phone: clean(rec(v).phone, 24).replace(/[^\d+()\s.-]/g, "") });

/** Lo guardado, con sus límites. Lo que no se entiende se queda vacío, nunca rompe la pantalla. */
export function parseFamily(raw: unknown): Family {
  const r = rec(raw);
  const base = emptyFamily();
  const card = rec(r.card);
  for (const f of CARD_FIELDS) base.card[f] = clean(card[f], CARD_MAX[f]);
  base.card.contacts = list(card.contacts).map(contact).filter((c) => c.name || c.phone).slice(0, MAX_CARD_CONTACTS);
  base.card.open = card.open === true;
  base.card.hidden = list(card.hidden).filter((h): h is CardField | "contacts" => h === "contacts" || CARD_FIELDS.includes(h as CardField));
  const plan = rec(r.plan);
  for (const f of PLAN_FIELDS) base.plan[f] = clean(plan[f], PLAN_MAX);
  base.plan.outside = contact(plan.outside);
  base.kit = list(r.kit)
    .map((k) => rec(k))
    .filter((k) => typeof k.id === "string" && clean(k.name, 60))
    .slice(0, MAX_KIT_ITEMS)
    .map((k) => ({ id: k.id as string, name: clean(k.name, 60), amount: clean(k.amount, 30), expires: isDay(k.expires) ? k.expires : "", reminderId: typeof k.reminderId === "string" ? k.reminderId : null }));
  base.notify = list(r.notify).filter((x): x is string => typeof x === "string" && /^[0-9a-f]{64}$/i.test(x));
  return base;
}

/** Lo que se ve sin desbloquear NIDO, y nada más. */
export interface OpenCard {
  fields: { field: CardField; text: string }[];
  contacts: FamilyContact[];
}

/** La parte abierta de la ficha; null si está cerrada o no queda nada que enseñar. */
export function openPart(card: MedicalCard): OpenCard | null {
  if (!card.open) return null;
  const fields = CARD_FIELDS.filter((f) => card[f] && !card.hidden.includes(f)).map((field) => ({ field, text: card[field] }));
  const contacts = card.hidden.includes("contacts") ? [] : card.contacts.filter((c) => c.name || c.phone);
  return fields.length + contacts.length > 0 ? { fields, contacts } : null;
}

export function parseOpenCard(json: unknown): OpenCard | null {
  if (typeof json !== "string" || !json) return null;
  try {
    const r = rec(JSON.parse(json));
    const fields = list(r.fields)
      .map((f) => rec(f))
      .filter((f) => CARD_FIELDS.includes(f.field as CardField) && clean(f.text, 200))
      .map((f) => ({ field: f.field as CardField, text: clean(f.text, CARD_MAX[f.field as CardField]) }));
    const contacts = list(r.contacts).map(contact).filter((c) => c.name || c.phone).slice(0, MAX_CARD_CONTACTS);
    return fields.length + contacts.length > 0 ? { fields, contacts } : null;
  } catch {
    return null;
  }
}

export const cardIsEmpty = (c: MedicalCard): boolean => CARD_FIELDS.every((f) => !c[f]) && c.contacts.length === 0;
export const planIsEmpty = (p: FamilyPlan): boolean => PLAN_FIELDS.every((f) => !p[f]) && !p.outside.name && !p.outside.phone;

// ------------------------------------------------------------------ mochila

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
export function isDay(v: unknown): v is string {
  const m = typeof v === "string" ? DAY.exec(v) : null;
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}
export const dayOf = (iso: string): Date => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const iso = (y: number, m: number, d: number) => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * La fecha como viene en un envase: mes y año, o también el día. Solo mes y año
 * vale hasta el último día de ese mes. null: eso no es una fecha.
 */
export function expiryFrom(day: string, month: string, year: string): string | null {
  const n = (s: string) => (/^\d{1,4}$/.test(s.trim()) ? Number(s.trim()) : NaN);
  let y = n(year);
  const m = n(month);
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12) || !(y >= 2020 && y <= 2100)) return null;
  const d = day.trim() ? n(day) : new Date(y, m, 0).getDate();
  const out = iso(y, m, d);
  return isDay(out) ? out : null;
}

export type KitState = "expired" | "soon" | "good" | "undated";
/** «Pronto»: dentro de 30 días. */
export const SOON_DAYS = 30;

export function daysLeft(expires: string, now: Date): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const e = dayOf(expires);
  return Math.round((Date.UTC(e.getFullYear(), e.getMonth(), e.getDate()) - today) / 86_400_000);
}
export function kitState(item: Pick<KitItem, "expires">, now: Date): KitState {
  if (!item.expires) return "undated";
  const left = daysLeft(item.expires, now);
  return left < 0 ? "expired" : left <= SOON_DAYS ? "soon" : "good";
}
/** Lo que urge, primero; lo que no lleva fecha, al final. */
export function sortKit(kit: readonly KitItem[]): KitItem[] {
  return [...kit].sort((a, b) => (a.expires || "9999").localeCompare(b.expires || "9999") || a.name.localeCompare(b.name));
}
/** Cuándo avisar: dos semanas antes, a las 9; si ya no da tiempo, el día antes. null: ya no queda aviso útil. */
export function kitReminderAt(expires: string, now: Date): Date | null {
  for (const before of [14, 1]) {
    const e = dayOf(expires);
    const at = new Date(e.getFullYear(), e.getMonth(), e.getDate() - before, 9, 0, 0, 0);
    if (at.getTime() > now.getTime() + 60_000) return at;
  }
  return null;
}

// ------------------------------------------------------------- «Estoy bien»

export type SafeState = "ok" | "help";
const SAFE_TEXT: Record<SafeState, Record<DisplayLang, string>> = {
  ok: { es: "Estoy bien.", en: "I'm OK.", pt: "Estou bem." },
  help: { es: "Necesito ayuda. Llámame o ven a buscarme.", en: "I need help. Call me or come and get me.", pt: "Preciso de ajuda. Me ligue ou venha me buscar." },
};
export const MAX_NOTE = 300;

/** El mensaje tal como sale. La pantalla lo enseña entero antes de enviarlo. */
export function safeMessage(state: SafeState, note: string, lang: DisplayLang): string {
  const extra = clean(note, MAX_NOTE);
  return extra ? `${SAFE_TEXT[state][lang]} ${extra}` : SAFE_TEXT[state][lang];
}

/** Los números para abrir Mensajes con varios destinatarios. Solo dígitos y un + delante. */
export function smsLink(contacts: readonly FamilyContact[], text: string): string | null {
  const nums = contacts.map((c) => c.phone.trim().replace(/(?!^\+)\D/g, "")).filter((n) => n.replace(/\D/g, "").length >= 3);
  return nums.length > 0 ? `sms:${[...new Set(nums)].join(",")}?body=${encodeURIComponent(text)}` : null;
}
