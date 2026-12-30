/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «NIDO de mano en mano»: qué ofrece un teléfono y qué toma el otro. Sin red ni
 * ficheros, para poder probarlo; lo de verdad está en handoffSession.ts.
 *
 * El que recibe no se cree nada de lo que le dicen: de la lista del otro solo
 * cuenta el nombre, y el tamaño y la huella salen de su propio catálogo firmado.
 */
import type { CatalogModel } from "./manifest";
import { fileName } from "./usbImport";

export interface HandoffIndex {
  nido: 1;
  version: string;
  app: { name: string; size: number } | null;
  files: Array<{ name: string; size: number }>;
}

export const appFileName = (version: string): string => `NIDO-${version.replace(/[^0-9A-Za-z.-]/g, "")}.apk`;

export function buildIndex(version: string, appSize: number, assets: readonly CatalogModel[]): HandoffIndex {
  return {
    nido: 1,
    version,
    app: appSize > 0 ? { name: appFileName(version), size: appSize } : null,
    files: assets.map((a) => ({ name: fileName(a), size: a.sizeBytes })),
  };
}

export function parseIndex(text: string): HandoffIndex | null {
  let o: Partial<HandoffIndex> | null;
  try {
    o = JSON.parse(text) as Partial<HandoffIndex> | null;
  } catch {
    return null;
  }
  if (!o || typeof o !== "object" || o.nido !== 1 || !Array.isArray(o.files)) return null;
  return {
    nido: 1,
    version: typeof o.version === "string" ? o.version.slice(0, 20) : "",
    app: null,
    files: o.files.filter((f) => !!f && typeof f.name === "string" && typeof f.size === "number").slice(0, 500),
  };
}

export interface Offer {
  /** Lo que se puede tomar: está en el catálogo de este teléfono, igual, y aquí no está. */
  assets: CatalogModel[];
  /** Ya está en este teléfono. */
  have: number;
  /** El otro NIDO lo tiene en una versión que este no conoce. */
  other: number;
}

export function readOffer(index: HandoffIndex, catalog: readonly CatalogModel[], installed: ReadonlySet<string>): Offer {
  const byName = new Map(catalog.map((a) => [fileName(a), a]));
  const out: Offer = { assets: [], have: 0, other: 0 };
  for (const f of new Map(index.files.map((x) => [x.name, x])).values()) {
    const asset = byName.get(f.name);
    if (!asset || asset.sizeBytes !== f.size) out.other++;
    else if (installed.has(asset.id)) out.have++;
    else out.assets.push(asset);
  }
  return out;
}

export interface Receiver {
  /** El modelo que le va a este teléfono, por su memoria. */
  llmId: string;
  hasLlm: boolean;
  /** El buscador en uso, o el que le toca por su idioma. */
  embeddingId: string;
  /** El buscador con el que se hizo un paquete, o null si vale con cualquiera. */
  packEmbedding(packId: string): string | null;
}

/**
 * El buscador con el que se queda un teléfono que aún no tiene ninguno: el de su
 * idioma si está entre los que hay; si no, el que haya. Un teléfono en inglés
 * que recibía de uno en español no marcaba ninguno, y volvía al primer paso a
 * pedir una descarga justo donde no hay internet.
 */
export function searchModelFrom(ids: readonly string[], preferred: string): string {
  return ids.includes(preferred) ? preferred : (ids[0] ?? preferred);
}

/**
 * Lo que sale marcado. Un modelo de chat como mucho: el que le va a este
 * teléfono y, si no lo tienen allí, el más ligero que haya. De los paquetes, los
 * hechos para el buscador de aquí. Lo demás se puede marcar a mano.
 */
export function suggested(assets: readonly CatalogModel[], me: Receiver): Set<string> {
  const llms = assets.filter((a) => a.kind === "llm" && !a.hidden).sort((a, b) => a.sizeBytes - b.sizeBytes);
  const llm = me.hasLlm ? undefined : (llms.find((a) => a.id === me.llmId) ?? llms[0]);
  const picked = assets.filter((a) => {
    if (a.kind === "llm") return a === llm;
    if (a.kind === "embedding") return a.id === me.embeddingId;
    if (a.kind === "corpus") return (me.packEmbedding(a.id) ?? me.embeddingId) === me.embeddingId;
    return a.kind === "map" || a.kind === "speech";
  });
  return new Set(picked.map((a) => a.id));
}

/** El orden de la lista: primero lo que hace falta para contestar. */
const ORDER: Partial<Record<CatalogModel["kind"], number>> = { llm: 0, embedding: 1, corpus: 2, map: 3, speech: 4 };
export const inOrder = (assets: readonly CatalogModel[]): CatalogModel[] =>
  [...assets].sort((a, b) => (ORDER[a.kind] ?? 5) - (ORDER[b.kind] ?? 5) || a.sizeBytes - b.sizeBytes);

/**
 * El sitio que hace falta: lo que llega, más una segunda copia del mayor mientras
 * se comprueba, más el margen de siempre.
 */
export function spaceNeeded(assets: readonly CatalogModel[], margin: number): number {
  const sizes = assets.map((a) => a.sizeBytes);
  return sizes.reduce((a, b) => a + b, 0) + Math.max(0, ...sizes) + margin;
}

/** Lo que lee la cámara de otro teléfono para conectarse a una Wi-Fi. */
export function wifiQr(name: string, password: string): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
  return password ? `WIFI:T:WPA;S:${esc(name)};P:${esc(password)};;` : `WIFI:T:nopass;S:${esc(name)};;`;
}

/** «192.168.1.20» o «http://192.168.1.20:8765/», escrito a mano. null si no es una dirección de red local. */
export function localAddress(typed: string): string | null {
  const m = /^(?:https?:\/\/)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::\d{1,5})?\/?$/.exec(typed.trim());
  if (!m) return null;
  const [a, b, c, d] = m.slice(1, 5).map(Number) as [number, number, number, number];
  if ([a, b, c, d].some((n) => n > 255)) return null;
  const local = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  return local ? `${a}.${b}.${c}.${d}` : null;
}

export interface PageText {
  title: string;
  intro: string;
  download: string;
  /** Si la app no se puede pasar desde aquí. */
  noApp: string;
  steps: string[];
  trouble: string;
}

const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** La página que ve el otro teléfono en su navegador: sin guiones, sin imágenes y sin nada de fuera. */
export function handoffPage(lang: string, text: PageText, app: HandoffIndex["app"]): string {
  const button = app ? `<a class="b" href="/${html(app.name)}" download>${html(text.download)}</a>` : `<p>${html(text.noApp)}</p>`;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${html(text.title)}</title><style>
:root{color-scheme:light dark}body{font:18px/1.5 system-ui,sans-serif;margin:0 auto;max-width:34rem;padding:2rem 1.25rem;background:#f5f3ec;color:#1b1b1b}
h1{font-size:1.7rem;line-height:1.2;color:#1e5b45}li{margin:.7rem 0}.b{display:block;margin:1.5rem 0;padding:1rem;border-radius:2rem;background:#1e5b45;color:#fff;text-align:center;text-decoration:none;font-weight:700}
small{color:#555}@media(prefers-color-scheme:dark){body{background:#14201b;color:#f1efe8}h1{color:#9fd3bd}small{color:#bbb}}
</style></head><body><h1>${html(text.title)}</h1><p>${html(text.intro)}</p>${button}<ol>${text.steps.map((s) => `<li>${html(s)}</li>`).join("")}</ol><p><small>${html(text.trouble)}</small></p></body></html>`;
}
