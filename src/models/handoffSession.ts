/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «NIDO de mano en mano» en el teléfono de verdad: handoff.ts con el módulo
 * nativo, los modelos instalados y la carpeta de llegada.
 *
 * Lo que llega va a la misma carpeta que la instalación por USB, con el mismo
 * recado: NIDO lo comprueba y lo guarda por el camino que ya tenía.
 */
import * as FileSystem from "expo-file-system/legacy";
import appConfig from "../../app.json";
import { usbFolder } from "../../modules/bundled-assets/usbImport";
import { handoffNative, type Hotspot } from "../../modules/nido-p2p/src/handoff";
import { networkAudit } from "../privacy/networkAudit";
import { appFileName, buildIndex, handoffPage, parseIndex, readOffer, type HandoffIndex, type Offer, type PageText } from "./handoff";
import { ModelManager } from "./ModelManager";
import { MODEL_CATALOG, type CatalogModel } from "./manifest";
import { assetPath } from "./modelTrust";
import { fileName, USB_NOTE } from "./usbImport";

/** Marca de una entrega a medias, para no dejar gigas olvidados. */
export const HANDOFF_MARK = "handoff.json";
const FORGET_AFTER_MS = 24 * 60 * 60 * 1000;

export const canHandOff = (): boolean => handoffNative !== null && usbFolder !== null;

const audit = (address: string, incoming: boolean) =>
  networkAudit.log({ kind: "lan_connect", endpoint: `${address} (${incoming ? "entrante" : "saliente"})`, assetId: "", bytesExpected: 0, bytesReceived: 0 });

// ------------------------------------------------------------------ dar

export interface Giving {
  index: HandoffIndex;
  assets: CatalogModel[];
}

/** Lo que este teléfono puede dar: la app y lo instalado que sea del catálogo y esté comprobado. */
export async function whatToGive(): Promise<Giving> {
  const statuses = await new ModelManager().statusAll();
  const assets = statuses.filter((s) => s.present).map((s) => s.asset);
  return { assets, index: buildIndex(appConfig.expo.version, handoffNative?.appSize() ?? 0, assets) };
}

export type GiveError = "unsupported" | "permission" | "location-off" | "busy" | "no-wifi" | "failed" | "stopped";
const GIVE_ERRORS: readonly string[] = ["unsupported", "permission", "location-off", "busy", "no-wifi", "stopped"];

export class HandoffError<T extends string> extends Error {
  constructor(readonly why: T) {
    super(why);
  }
}
const codeOf = (e: unknown): string => String((e as { code?: unknown } | null)?.code ?? "");

export interface Offering {
  hotspot: Hotspot | null;
  url: string;
}

/** Cuenta las veces que se paró: encender la Wi-Fi tarda, y en ese rato la persona puede haberse ido. */
let stops = 0;

/** Empieza a ofrecer. `ownWifi`: crea la red; si no, usa la que ya tiene el teléfono. */
export async function startGiving(giving: Giving, ownWifi: boolean, pages: Record<string, PageText>): Promise<Offering> {
  const native = handoffNative!;
  const mine = stops;
  try {
    const hotspot = ownWifi ? await native.openHotspot() : null;
    const address = hotspot?.address ?? (await native.wifiAddress());
    if (!address) throw new HandoffError<GiveError>("no-wifi");
    if (stops !== mine) throw new HandoffError<GiveError>("stopped");
    const port = await native.serve(
      address,
      Object.fromEntries(Object.entries(pages).map(([lang, text]) => [lang, handoffPage(lang, text, giving.index.app)])),
      JSON.stringify(giving.index),
      Object.fromEntries(giving.assets.map((a) => [fileName(a), assetPath(a)])),
      giving.index.app ? appFileName(giving.index.version) : null,
    );
    audit(`${address}:${port}`, true);
    return { hotspot, url: `http://${address}:${port}/` };
  } catch (e) {
    // Si ya se paró, lo que haya encendido ahora es de otra vuelta: no se toca.
    if (stops !== mine) throw new HandoffError<GiveError>("stopped");
    await stopGiving();
    if (e instanceof HandoffError) throw e;
    console.warn(`[mano en mano] ${codeOf(e)} ${e instanceof Error ? e.message : String(e)}`);
    throw new HandoffError<GiveError>((GIVE_ERRORS.includes(codeOf(e)) ? codeOf(e) : "failed") as GiveError);
  }
}

export async function stopGiving(): Promise<void> {
  stops++;
  await handoffNative?.stop().catch((e: unknown) => console.warn(`[mano en mano] al parar: ${String(e)}`));
}

/** Lo que se está llevando el otro teléfono, y si la red se apagó sola. */
export function watchGiving(onSent: (name: string, bytes: number) => void, onStopped: () => void): () => void {
  const subs = [handoffNative?.addListener("onSent", (e) => onSent(e.name, e.bytes)), handoffNative?.addListener("onStopped", onStopped)];
  return () => subs.forEach((s) => s?.remove());
}

// --------------------------------------------------------------- recibir

export type FindError = "no-wifi" | "not-found";

export interface Found extends Offer {
  address: string;
  port: number;
  /** ¿Hay ya aquí un modelo con el que contestar? */
  hasLlm: boolean;
}

/** Busca el NIDO que ofrece. Sin `address`, el teléfono que creó la Wi-Fi. */
export async function findGiver(address: string | null): Promise<Found> {
  let there: { address: string; port: number; index: string };
  try {
    there = await handoffNative!.find(address);
  } catch (e) {
    throw new HandoffError<FindError>(codeOf(e) === "no-wifi" ? "no-wifi" : "not-found");
  }
  const index = parseIndex(there.index);
  if (!index) throw new HandoffError<FindError>("not-found");
  audit(`${there.address}:${there.port}`, false);
  const statuses = await new ModelManager().statusAll();
  const installed = new Set(statuses.filter((s) => s.present).map((s) => s.asset.id));
  return { address: there.address, port: there.port, hasLlm: statuses.some((s) => s.present && s.asset.kind === "llm"), ...readOffer(index, MODEL_CATALOG, installed) };
}

export type ReceiveError = "stopped" | "cut";

/** Baja lo elegido y deja el recado. Se puede cortar y seguir: lo que ya llegó se queda. */
export async function receive(from: Found, assets: readonly CatalogModel[], model: string | null, onBytes: (asset: CatalogModel, done: number) => void): Promise<void> {
  const native = handoffNative!;
  const folder = usbFolder!;
  const uri = await folder.uri?.();
  if (!uri) throw new HandoffError<ReceiveError>("cut");
  const files = assets.map(fileName);
  await folder.write(HANDOFF_MARK, JSON.stringify({ at: Date.now(), files }));
  let before = 0;
  for (const asset of assets) {
    const name = fileName(asset);
    const sub = native.addListener("onReceived", (e) => e.name === name && onBytes(asset, before + e.bytes));
    onBytes(asset, before);
    try {
      await native.receive(from.address, from.port, name, asset.sizeBytes, uri);
    } catch (e) {
      console.warn(`[mano en mano] ${name}: ${e instanceof Error ? e.message : String(e)}`);
      throw new HandoffError<ReceiveError>(codeOf(e) === "stopped" ? "stopped" : "cut");
    } finally {
      sub.remove();
    }
    before += asset.sizeBytes;
  }
  await folder.write(USB_NOTE, JSON.stringify({ transfer: `phone-${Date.now()}`, language: null, model, files, from: "phone" }));
  await folder.remove(HANDOFF_MARK);
}

export const stopReceiving = (): void => handoffNative?.stopReceiving();

/** Borra lo que llegó a medias. */
export async function dropReceived(files: readonly string[]): Promise<void> {
  for (const name of files) {
    await usbFolder?.remove(name);
    await usbFolder?.remove(`${name}.part`);
  }
  await usbFolder?.remove(HANDOFF_MARK);
}

/** Una entrega que se dejó a medias hace más de un día: sus trozos ocupan sitio y nadie los ve. */
export async function forgetOldHandoff(now = Date.now()): Promise<void> {
  if (!usbFolder) return;
  try {
    if (!(await usbFolder.list()).some((f) => f.name === HANDOFF_MARK)) return;
    const mark = JSON.parse((await usbFolder.read(HANDOFF_MARK)) ?? "{}") as { at?: unknown; files?: unknown };
    if (typeof mark.at === "number" && now - mark.at < FORGET_AFTER_MS && mark.at <= now) return;
    await dropReceived(Array.isArray(mark.files) ? mark.files.filter((f): f is string => typeof f === "string") : []);
  } catch (e) {
    console.warn(`[mano en mano] limpiar lo de antes: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export const freeSpace = (): Promise<number> => FileSystem.getFreeDiskStorageAsync();
