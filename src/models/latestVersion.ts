/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * latestVersion.ts: ¿hay una versión más nueva de NIDO?
 *
 * El catálogo va dentro de la app y no se descarga, así que no puede decirlo.
 * Lo dice `latest-version.json`, en la raíz del repositorio, firmado con la
 * clave de la casa (scripts/sign-latest-version.mjs). Aquí solo se lee, se
 * comprueba y se compara; quién lo trae y cuándo está en
 * services/versionNotice.ts.
 */
import nacl from "tweetnacl";
import { b64ToBytes, NIDO_MANIFEST_PUBLIC_KEY_BASE64 } from "./manifestTrust";

export const LATEST_VERSION_URL = "https://raw.githubusercontent.com/Nido007-cmyk/Nido/main/latest-version.json";
/** El fichero son dos líneas: algo mayor no es él. */
export const LATEST_VERSION_MAX_BYTES = 2048;

export interface LatestVersion {
  latestAppVersion: string;
  /** Etiqueta de su release: «v0.1.165-alpha». */
  tag: string;
}

/** Lo que se firma. El prefijo impide que valga aquí una firma hecha para otra cosa. */
export const latestVersionMessage = (v: LatestVersion): string => `nido-latest-app-version:1\n${v.latestAppVersion}\n${v.tag}`;

const VERSION_RE = /^(\d{1,4})\.(\d{1,4})\.(\d{1,5})$/;

/** ¿Es `a` más nueva que `b`? Algo que no es una versión nunca lo es. */
export function isNewer(a: string, b: string): boolean {
  const x = VERSION_RE.exec(a);
  const y = VERSION_RE.exec(b);
  if (!x || !y) return false;
  for (let i = 1; i <= 3; i++) if (Number(x[i]) !== Number(y[i])) return Number(x[i]) > Number(y[i]);
  return false;
}

const isTagOf = (tag: string, version: string): boolean => tag === `v${version}` || (tag.startsWith(`v${version}-`) && /^[a-z0-9.]{1,20}$/.test(tag.slice(version.length + 2)));

export const releaseUrl = (tag: string): string => `https://github.com/Nido007-cmyk/Nido/releases/tag/${tag}`;

/** El contenido del fichero, o null si falta el campo, está mal hecho o la firma no es la de la casa. */
export function readLatestVersion(text: string, publicKeyBase64: string = NIDO_MANIFEST_PUBLIC_KEY_BASE64): LatestVersion | null {
  if (text.length > LATEST_VERSION_MAX_BYTES) return null;
  try {
    const raw = JSON.parse(text) as { latestAppVersion?: unknown; tag?: unknown; signature?: unknown } | null;
    if (typeof raw?.latestAppVersion !== "string" || typeof raw.tag !== "string" || typeof raw.signature !== "string") return null;
    const v = { latestAppVersion: raw.latestAppVersion, tag: raw.tag };
    if (!VERSION_RE.test(v.latestAppVersion) || !isTagOf(v.tag, v.latestAppVersion)) return null;
    const sig = b64ToBytes(raw.signature);
    if (sig.length !== nacl.sign.signatureLength) return null;
    return nacl.sign.detached.verify(new TextEncoder().encode(latestVersionMessage(v)), sig, b64ToBytes(publicKeyBase64)) ? v : null;
  } catch {
    return null; // silencio-justificado: un fichero ilegible vale lo mismo que uno sin el campo
  }
}
