/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * lists.ts (respuestas al momento): la lista de compras y las demás listas.
 *
 * «Agrega leche a la lista de compras» es de lo que más se le pide a un
 * asistente, y NIDO lo mandaba al modelo, que contestaba sin apuntar nada.
 * Una lista es una nota: vive en la misma base cifrada, se ve en Mi memoria
 * y viaja en el respaldo. Aquí solo se lee la orden y se cambian sus líneas.
 */
import { joinAnd } from "./calendar";
import { LANGS, plain, strip, tr, type Lang } from "./text";

export type ListAction =
  | { kind: "add"; list: string; items: string[]; lang: Lang }
  | { kind: "remove"; list: string | null; items: string[]; lang: Lang }
  | { kind: "show"; list: string; lang: Lang }
  | { kind: "create"; list: string; items: string[]; lang: Lang }
  | { kind: "all"; lang: Lang };

/** Todas estas son la misma lista. La clave es la del título guardado. */
const SHOPPING: Record<Lang, RegExp> = {
  es: /^(?:compras?|la compra|el super|super|supermercado|el supermercado|mandado|el mandado|mercado|el mercado|despensa|la despensa)$/,
  en: /^(?:shopping|grocery|groceries|grocery shopping)$/,
  pt: /^(?:compras?|mercado|supermercado|feira|o mercado|o supermercado)$/,
};
const TODO: Record<Lang, RegExp> = {
  es: /^(?:tareas|pendientes|cosas (?:por|que) hacer|quehaceres|por hacer)$/,
  en: /^(?:to ?-?do|todo|tasks?|chores)$/,
  pt: /^(?:tarefas|pendencias|afazeres|coisas (?:a|para) fazer)$/,
};
export const LIST_TITLES = {
  shopping: { es: "Lista de compras", en: "Shopping list", pt: "Lista de compras" },
  todo: { es: "Lista de tareas", en: "To-do list", pt: "Lista de tarefas" },
} as const;

function titleOf(name: string | undefined, l: Lang): string {
  const n = (name ?? "").trim();
  const p = plain(n);
  if (!p || SHOPPING[l].test(p)) return LIST_TITLES.shopping[l];
  if (TODO[l].test(p)) return LIST_TITLES.todo[l];
  return tr(l, `Lista de ${n}`, `${n.charAt(0).toUpperCase()}${n.slice(1)} list`, `Lista de ${n}`);
}

/** ¿Es esa nota una de estas listas? Da igual en qué idioma se creó. */
export function sameList(title: string, wanted: string): boolean {
  const a = plain(title);
  const b = plain(wanted);
  if (a === b) return true;
  const group = (x: string) =>
    Object.values(LIST_TITLES).findIndex((t) => Object.values(t).some((y) => plain(y) === x));
  return group(a) >= 0 && group(a) === group(b);
}

/** «leche, 2 kilos de arroz y huevos» → tres cosas. */
export function splitItems(raw: string): string[] {
  return raw
    .replace(/[¿?¡!]/g, "")
    .split(/\s*[,;\n]\s*(?:(?:y|e|and)\s+)?|\s+(?:y|and|e|más|mais|plus)\s+/iu)
    .map((x) => x.trim().replace(/^(?:tamb[ií][ée]n|also|tamb[ée]m)\s+/iu, "").replace(/[.]+$/, ""))
    .filter((x) => x.length > 0 && x.length <= 80)
    .slice(0, 40);
}

const NAME = "(?: de(?:l)? (?:la |las |los |el )?(.+?))?";
const RULES: Record<Lang, { add: RegExp[]; remove: RegExp[]; bought: RegExp; show: RegExp[]; create: RegExp[]; all: RegExp }> = {
  es: {
    add: [
      /^(?:agr[ée]ga(?:me|le)?|a[ñn][áa]de(?:me|le)?|p[óo]n(?:me|le)?|mete|s[úu]ma(?:le)?|anota|ap[úu]nta(?:me)?|incluye|agregar|a[ñn]adir)\s+(.+?)\s+(?:a|en)\s+(?:la|mi)\s+lista(?:\s+de(?:l)?\s+(?:(?:la|las|los|el)\s+)?(.+?))?[.!]?$/iu,
      /^(?:agr[ée]ga(?:me|le)?|a[ñn][áa]de(?:me|le)?|p[óo]n(?:me|le)?|anota|ap[úu]nta(?:me)?)\s+(?:a|en)\s+(?:la|mi)\s+lista(?:\s+de(?:l)?\s+(?:(?:la|las|los|el)\s+)?([^:]+?))?\s*[:,]\s*(.+)$/iu,
    ],
    remove: [/^(?:qu[ií]ta(?:me|le)?|b[óo]rra(?:me)?|elimina|saca|t[áa]cha|quitar|borrar)\s+(.+?)\s+(?:de|a)\s+(?:la|mi)\s+lista(?:\s+de(?:l)?\s+(?:(?:la|las|los|el)\s+)?(.+?))?[.!]?$/iu],
    bought: /^(?:ya\s+(?:compr[ée]|tengo|consegu[ií]|hice)|t[áa]cha(?:me)?|marca)\s+(?:el\s+|la\s+|los\s+|las\s+)?(.+?)[.!]?$/iu,
    show: [new RegExp(`^(?:que (?:hay|tengo|falta|me falta|necesito|debo)(?: (?:que )?comprar)?(?: (?:en|de) (?:la|mi) lista${NAME})?|(?:muestrame|ensename|lee|leeme|dime|ver|abre|dame|cual es|revisa) (?:la |mi )?lista${NAME}|(?:la |mi )?lista${NAME})$`)],
    create: [/^(?:crea(?:me)?|haz(?:me)?|empieza|inicia|arma(?:me)?|h[áa]game|nueva|quiero|necesito)\s+(?:una\s+|la\s+|mi\s+)?(?:nueva\s+)?lista(?:\s+(?:de(?:l)?|para)\s+(?:(?:la|las|los|el)\s+)?([^:]+?))?(?:\s*(?::|\s+con)\s*(.+))?[.!]?$/iu],
    all: /^(?:que listas tengo|(?:cuales son |muestrame |ver )?mis listas)$/,
  },
  en: {
    add: [
      /^(?:add|put|include|write)\s+(.+?)\s+(?:to|on|in)\s+(?:the|my)\s+(?:(.+?)\s+)?list[.!]?$/iu,
      /^(?:add|put)\s+(?:to|on)\s+(?:the|my)\s+(?:(.+?)\s+)?list\s*[:,]\s*(.+)$/iu,
    ],
    remove: [/^(?:remove|delete|take|cross|check|erase|drop)\s+(?:off\s+)?(.+?)\s+(?:from|off(?:\s+of)?)\s+(?:the|my)\s+(?:(.+?)\s+)?list[.!]?$/iu],
    // «I have a fever» no es una compra: hace falta «already», o haber comprado.
    bought: /^(?:i\s+(?:already\s+(?:bought|got|have|did)|(?:just\s+)?bought|(?:just\s+)?got)|(?:cross|check|tick)\s+off)\s+(?:the\s+)?(.+?)(?:\s+already)?[.!]?$/iu,
    show: [/^(?:whats on (?:the|my) (?:(.+?) )?list|(?:show|read|open|see|check|get)(?: me)? (?:the |my )?(?:(.+?) )?list|(?:the |my )?(?:(shopping|grocery|to ?-?do|todo|task) )list|what do i need to buy)$/],
    create: [/^(?:create|make|start|begin|new|i need|i want)\s+(?:me\s+)?(?:an?\s+|the\s+|my\s+)?(?:new\s+)?(?:(.+?)\s+)?list(?:\s*(?::|\s+with)\s*(.+))?[.!]?$/iu],
    all: /^(?:what lists do i have|(?:show )?(?:me )?my lists)$/,
  },
  pt: {
    add: [
      /^(?:adicion[ae]|acrescent[ae]|colo(?:ca|que)|p[õo]e|ponha|bot[ae]|anot[ae]|inclu(?:i|a))\s+(.+?)\s+(?:na|à|a|em)\s+(?:minha\s+)?lista(?:\s+d[eoa]s?\s+(.+?))?[.!]?$/iu,
      /^(?:adicion[ae]|colo(?:ca|que)|anot[ae])\s+(?:na|à)\s+(?:minha\s+)?lista(?:\s+d[eoa]s?\s+([^:]+?))?\s*[:,]\s*(.+)$/iu,
    ],
    remove: [/^(?:tir(?:a|e)|remov(?:e|a)|apag(?:a|ue)|ris(?:ca|que)|elimin(?:a|e))\s+(.+?)\s+da\s+(?:minha\s+)?lista(?:\s+d[eoa]s?\s+(.+?))?[.!]?$/iu],
    bought: /^(?:(?:eu\s+)?j[áa]\s+(?:comprei|tenho|peguei|fiz)|ris(?:ca|que)|marqu?[ae])\s+(?:o\s+|a\s+|os\s+|as\s+)?(.+?)[.!]?$/iu,
    show: [/^(?:o que (?:(?:eu )?(?:preciso|tenho (?:que|de)) comprar|(?:tem|falta)(?: comprar)?)(?: na (?:minha )?lista(?: d[eoa]s? (.+?))?)?|(?:mostr[ae]|le(?:ia)?|abr[ae]|ver|diga)(?: a| minha)*? lista(?: d[eoa]s? (.+?))?|(?:a |minha )*lista(?: d[eoa]s? (.+?))?)$/],
    create: [/^(?:cri[ae]|fa[çc]a|faz|comec[ae]|inici[ae]|nova|quero|preciso de)\s+(?:uma\s+|a\s+)?(?:nova\s+)?lista(?:\s+(?:d[eoa]s?|para)\s+([^:]+?))?(?:\s*(?::|\s+com)\s*(.+))?[.!]?$/iu],
    all: /^(?:que listas (?:eu )?tenho|(?:mostr[ae] )?(?:as )?minhas listas)$/,
  },
};

/** Lo que NIDO lleva por otro lado: «lista de recordatorios» no es una nota. */
const OTHER_LISTS = /^(?:recordatorios?|notas?|alarmas?|contactos?|mensajes?|eventos?|citas?|guias?|mapas?|modelos?|documentos?|chats?|reminders?|notes?|alarms?|contacts?|messages?|events?|appointments?|guides?|maps?|models?|documents?|lembretes?|alarmes?|contatos?|mensagens?|compromissos?|guias?)$/;
const plausibleName = (name: string | undefined): boolean => !name || (name.split(/\s+/).length <= 4 && !/[:.,;0-9()]/.test(name) && !OTHER_LISTS.test(plain(name)));

/** Listas que no son cosas de apuntar: «haz una lista de los planetas» es para el modelo. */
const NOT_A_LIST = /^(?:los|las|the|os|as|\d)\b/;

export function extractListAction(raw: string, uiLang: Lang): ListAction | null {
  const text = (raw ?? "").trim().replace(/\s+/g, " ").replace(/^(?:(?:oye|por favor|porfa|nido|hey|please|ei),?\s+)+/iu, "").replace(/,?\s+(?:por favor|porfa|please|gracias|thanks|obrigad[oa])[.!]?$/iu, "");
  if (!text || text.length > 300) return null;
  for (const l of [uiLang, ...LANGS.filter((x) => x !== uiLang)]) {
    const r = RULES[l];
    const p = strip(plain(text), l);
    if (r.all.test(p)) return { kind: "all", lang: l };
    let m = r.add[0].exec(text);
    if (m) {
      const items = splitItems(m[1]);
      if (items.length) return { kind: "add", list: titleOf(m[2], l), items, lang: l };
    }
    m = r.add[1].exec(text);
    if (m) {
      const items = splitItems(m[2]);
      if (items.length) return { kind: "add", list: titleOf(m[1], l), items, lang: l };
    }
    m = r.remove[0].exec(text);
    if (m) {
      const items = splitItems(m[1]);
      // «borra todo de la lista» es borrar la nota, con su confirmación.
      if (items.length && !/^(?:todo|todas las cosas|everything|all|tudo)$/i.test(items[0])) return { kind: "remove", list: titleOf(m[2], l), items, lang: l };
    }
    for (const re of r.show) {
      const s = re.exec(p);
      const name = s?.slice(1).find((x) => x);
      if (s && plausibleName(name)) return { kind: "show", list: titleOf(name, l), lang: l };
    }
    m = r.create[0].exec(text);
    if (m) {
      const name = (m[1] ?? "").trim();
      const known = !name || SHOPPING[l].test(plain(name)) || TODO[l].test(plain(name));
      // Sin nombre conocido hace falta que diga qué lleva: «haz una lista de países» no es para apuntar.
      if (known || (m[2] && !NOT_A_LIST.test(plain(name)) && name.split(" ").length <= 4)) return { kind: "create", list: titleOf(name, l), items: m[2] ? splitItems(m[2]) : [], lang: l };
    }
    m = r.bought.exec(text);
    if (m) return { kind: "remove", list: null, items: splitItems(m[1]), lang: l };
  }
  return null;
}

const DROP: Record<Lang, RegExp> = {
  es: /^(?:b[óo]rra(?:me)?|elimina|quita|vac[íi]a|limpia)\s+(?:toda\s+)?(?:la|mi)\s+lista(?:\s+de(?:l)?\s+(?:(?:la|las|los|el)\s+)?(.+?))?[.!]?$/iu,
  en: /^(?:delete|remove|erase|clear|empty)\s+(?:the|my)\s+(?:(.+?)\s+)?list[.!]?$/iu,
  pt: /^(?:apag(?:a|ue)|delet[ae]|exclu[ai]|limp[ae]|esvazi[ae]|remov[ae])\s+(?:a\s+)?(?:minha\s+)?lista(?:\s+d[eoa]s?\s+(.+?))?[.!]?$/iu,
};
/** «Borra la lista de compras» es borrar la nota entera: la busca el agente por su título y pide permiso. */
export function listToDelete(raw: string): { title: string; lang: Lang } | null {
  for (const l of LANGS) {
    const m = DROP[l].exec(raw.trim());
    if (m && plausibleName(m[1])) return { title: titleOf(m[1], l), lang: l };
  }
  return null;
}

// ───────────────────────── las líneas de la nota ─────────────────────────

export function readLines(body: string): string[] {
  return body.split("\n").map((x) => x.replace(/^\s*[•*-]\s*/, "").trim()).filter(Boolean);
}
export function writeLines(items: string[]): string {
  return items.map((x) => `• ${x}`).join("\n");
}

const key = (x: string): string =>
  plain(x)
    .replace(/^(?:el|la|los|las|un|una|unos|unas|the|a|an|some|o|os|as|um|uma)\s+/, "")
    .replace(/s$/, "");

/** Añade lo que no estaba; dice qué ya estaba. */
export function addItems(have: string[], add: string[]): { items: string[]; added: string[]; already: string[] } {
  const items = [...have];
  const added: string[] = [];
  const already: string[] = [];
  for (const raw of add) {
    const x = raw.replace(/^(?:el|la|los|las|unos|unas|the|some|o|a|os|as)\s+(?=\S{2,})/iu, "").trim();
    if (!x) continue;
    if (items.some((y) => key(y) === key(x))) already.push(x);
    else {
      items.push(x);
      added.push(x);
    }
  }
  return { items, added, already };
}

/** Quita por nombre: igual, o la línea que contiene la palabra («leche» quita «2 litros de leche»). */
export function removeItems(have: string[], drop: string[]): { items: string[]; removed: string[]; missing: string[] } {
  let items = [...have];
  const removed: string[] = [];
  const missing: string[] = [];
  for (const x of drop) {
    const k = key(x);
    let i = items.findIndex((y) => key(y) === k);
    if (i < 0 && k.length >= 3) {
      const near = items.map((y, j) => ({ j, ok: ` ${plain(y)} `.replace(/s /g, " ").includes(` ${k} `) })).filter((y) => y.ok);
      if (near.length === 1) i = near[0].j;
    }
    if (i < 0) missing.push(x);
    else {
      removed.push(items[i]);
      items = items.filter((_, j) => j !== i);
    }
  }
  return { items, removed, missing };
}

export interface ListStore {
  notes: () => Promise<Array<{ id: string; title: string; body: string }>>;
  create: (title: string, body: string) => Promise<void>;
  update: (id: string, body: string) => Promise<void>;
}

/** Un ejemplo que pega con la lista: no se apunta leche entre las tareas. */
function example(title: string, l: Lang): string {
  const todo = sameList(title, LIST_TITLES.todo[l]);
  const list = title.toLowerCase();
  const what = todo ? tr(l, "llamar al banco", "call the bank", "ligar para o banco") : tr(l, "leche y huevos", "milk and eggs", "leite e ovos");
  return tr(l, `«agrega ${what} a la ${list}»`, `“add ${what} to the ${list}”`, `«adicione ${what} na ${list}»`);
}

const quoted = (xs: string[], l: Lang) => joinAnd(xs, l);
function render(title: string, items: string[], l: Lang): string {
  if (!items.length) return tr(l, `${title}: vacía.`, `${title}: empty.`, `${title}: vazia.`);
  return `${title} (${items.length}):\n${items.map((x) => `• ${x}`).join("\n")}`;
}

/** Hace el cambio y enseña cómo quedó la lista. null: la frase no era de una lista. */
export async function runListAction(a: ListAction, store: ListStore): Promise<string | null> {
  const l = a.lang;
  const all = await store.notes();
  const isList = (t: string) => /^(?:lista de |.* list$)/i.test(t) || Object.values(LIST_TITLES).some((x) => Object.values(x).some((y) => plain(y) === plain(t)));
  if (a.kind === "all") {
    const mine = all.filter((n) => isList(n.title));
    if (!mine.length) return tr(l, "No tienes ninguna lista. Dime «agrega leche a la lista de compras» y la empiezo.", "You have no lists. Say “add milk to the shopping list” and I'll start one.", "Você não tem nenhuma lista. Diga «adicione leite na lista de compras» e eu começo.");
    return `${tr(l, "Tus listas:", "Your lists:", "Suas listas:")}\n${mine.map((n) => `• ${n.title} (${readLines(n.body).length})`).join("\n")}`;
  }
  if (a.kind === "remove" && a.list === null) {
    // «Ya compré leche»: solo si está en la lista de compras. Si no, es una frase cualquiera.
    const shop = all.find((n) => sameList(n.title, LIST_TITLES.shopping[l]));
    if (!shop) return null;
    const r = removeItems(readLines(shop.body), a.items);
    if (!r.removed.length) return null;
    await store.update(shop.id, writeLines(r.items));
    return `${tr(l, `Quité ${quoted(r.removed, l)}.`, `Took ${quoted(r.removed, l)} off.`, `Tirei ${quoted(r.removed, l)}.`)} ${r.items.length ? tr(l, "Te falta:", "Still to get:", "Falta:") : tr(l, "No te falta nada.", "Nothing left to buy.", "Não falta nada.")}${r.items.length ? `\n${r.items.map((x) => `• ${x}`).join("\n")}` : ""}`;
  }
  const wanted = a.list!;
  const note = all.find((n) => sameList(n.title, wanted));
  const title = note?.title ?? wanted;
  const have = note ? readLines(note.body) : [];
  switch (a.kind) {
    case "show":
      if (!note) {
        const eg = example(wanted, l);
        return tr(l, `Todavía no tienes esa lista. Para empezarla: ${eg}.`, `You don't have that list yet. To start it: ${eg}.`, `Você ainda não tem essa lista. Para começar: ${eg}.`);
      }
      return render(title, have, l);
    case "create": {
      if (note) {
        if (!a.items.length) return `${tr(l, "Esa lista ya existe.", "That list already exists.", "Essa lista já existe.")} ${render(title, have, l)}`;
        const r = addItems(have, a.items);
        await store.update(note.id, writeLines(r.items));
        return render(title, r.items, l);
      }
      const items = addItems([], a.items).items;
      await store.create(wanted, writeLines(items));
      return items.length ? render(wanted, items, l) : tr(l, `Listo: ${wanted.toLowerCase()} creada. Dime qué apunto: ${example(wanted, l)}.`, `Done: ${wanted.toLowerCase()} created. Tell me what to add: ${example(wanted, l)}.`, `Pronto: ${wanted.toLowerCase()} criada. Diga o que anoto: ${example(wanted, l)}.`);
    }
    case "add": {
      const r = addItems(have, a.items);
      if (note) await store.update(note.id, writeLines(r.items));
      else await store.create(wanted, writeLines(r.items));
      const head = r.added.length ? tr(l, `Agregué ${quoted(r.added, l)}.`, `Added ${quoted(r.added, l)}.`, `Adicionei ${quoted(r.added, l)}.`) : "";
      const dup = r.already.length ? tr(l, `Ya ${r.already.length > 1 ? "estaban" : "estaba"} ${quoted(r.already, l)}.`, `${quoted(r.already, l)} ${r.already.length > 1 ? "were" : "was"} already there.`, `Já ${r.already.length > 1 ? "estavam" : "estava"} ${quoted(r.already, l)}.`) : "";
      return `${[head, dup].filter(Boolean).join(" ")}\n\n${render(title, r.items, l)}`;
    }
    case "remove": {
      if (!note) return tr(l, "Todavía no tienes esa lista.", "You don't have that list yet.", "Você ainda não tem essa lista.");
      const r = removeItems(have, a.items);
      if (r.removed.length) await store.update(note.id, writeLines(r.items));
      const head = r.removed.length ? tr(l, `Quité ${quoted(r.removed, l)}.`, `Removed ${quoted(r.removed, l)}.`, `Tirei ${quoted(r.removed, l)}.`) : "";
      const miss = r.missing.length ? tr(l, `No encontré ${quoted(r.missing, l)} en la lista.`, `I couldn't find ${quoted(r.missing, l)} on the list.`, `Não encontrei ${quoted(r.missing, l)} na lista.`) : "";
      return `${[head, miss].filter(Boolean).join(" ")}\n\n${render(title, r.items, l)}`;
    }
  }
}
