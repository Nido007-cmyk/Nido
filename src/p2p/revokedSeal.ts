/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * revokedSeal.ts — la lista de personas revocadas, cifrada en disco.
 *
 * Auditoría 2026-12-15 (MS9): revoked-peers.json guardaba en claro las
 * claves públicas de las personas a las que el dueño quitó la confianza.
 * El archivo está en el directorio privado de la app, pero una copia de
 * ese directorio (respaldo del sistema, teléfono rooteado, forense) dejaba
 * leer con quién había tenido trato el dueño y a quién apartó.
 *
 * Ahora el contenido va cifrado (XSalsa20-Poly1305, tweetnacl secretbox)
 * con una llave aleatoria guardada en SecureStore (Keystore de Android),
 * el mismo patrón que stagingSeal.ts. Reglas:
 * - Un archivo antiguo en claro (un array) se sigue leyendo y se reescribe
 *   cifrado en el siguiente guardado: nadie pierde sus revocaciones.
 * - Un archivo cifrado sin su llave NO se trata como lista vacía: quien
 *   llama lo trata como almacén dañado (fail-closed, nadie revocado
 *   recupera la confianza por perder la llave).
 * - Sin SecureStore (entornos sin módulo nativo, tests) se guarda como
 *   antes, en claro: la revocación debe persistir aunque no se pueda cifrar.
 */
import nacl from "tweetnacl";
import { fromHex, toHex, utf8Decode, utf8Encode } from "./crypto";

export const REVOKED_KEY_NAME = "nido_private_revoked_peers_key";
const FORMAT = "nido-revoked-sealed-v1";

/**
 * Almacén de la llave. `get` devuelve undefined si no hay SecureStore
 * (o falló la lectura), null si no hay llave guardada.
 */
export interface RevokedKeyStore {
  get(): Promise<string | null | undefined>;
  set(hex: string | null): Promise<boolean>;
}

/** SecureStore (Keystore de Android), por keyManager. */
export const secureRevokedKeyStore: RevokedKeyStore = {
  async get() {
    const { readPrivateSetting } = await import("../privacy/keyManager");
    return readPrivateSetting(REVOKED_KEY_NAME);
  },
  async set(hex) {
    const { writePrivateSetting } = await import("../privacy/keyManager");
    return writePrivateSetting(REVOKED_KEY_NAME, hex);
  },
};

export class RevokedKeyMissingError extends Error {
  constructor() {
    super("No está la llave de la lista de revocados: no se puede leer.");
    this.name = "RevokedKeyMissingError";
  }
}

function validKey(hex: string | null | undefined): hex is string {
  return typeof hex === "string" && /^[0-9a-f]{64}$/i.test(hex);
}

/**
 * Prepara el contenido del archivo. Cifra si hay SecureStore (crea la
 * llave si falta y la relee para no escribir algo que luego no se pueda
 * abrir). Sin SecureStore devuelve el array en claro, como antes.
 */
export async function sealRevoked(pks: string[], keys: RevokedKeyStore = secureRevokedKeyStore): Promise<string> {
  let hex = await keys.get();
  if (hex === undefined) return JSON.stringify(pks);
  if (!validKey(hex)) {
    const fresh = toHex(nacl.randomBytes(32));
    const saved = await keys.set(fresh);
    const back = saved ? await keys.get() : undefined;
    if (back !== fresh) {
      // SecureStore existe pero no guardó la llave: no se escribe nada
      // cifrado que luego no se pueda abrir. Quien llama ve el fallo.
      throw new Error("No se pudo guardar la llave de la lista de revocados.");
    }
    hex = fresh;
  }
  const key = fromHex(hex);
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const boxed = nacl.secretbox(utf8Encode(JSON.stringify(pks)), nonce, key);
  key.fill(0);
  return JSON.stringify({ format: FORMAT, n: toHex(nonce), c: toHex(boxed) });
}

/** true si el texto es la lista cifrada. */
export function isSealedRevoked(raw: string): boolean {
  try {
    const o = JSON.parse(raw) as { format?: unknown };
    return !!o && typeof o === "object" && !Array.isArray(o) && o.format === FORMAT;
  } catch {
    return false;
  }
}

/**
 * Lee el archivo. Devuelve las claves y si estaba en claro (para
 * reescribirlo cifrado). Lanza ante cualquier cosa que no se pueda leer
 * con certeza: quien llama lo trata como almacén dañado (fail-closed).
 */
export async function openRevoked(
  raw: string,
  keys: RevokedKeyStore = secureRevokedKeyStore,
): Promise<{ pks: string[]; legacyPlain: boolean }> {
  const parsed = JSON.parse(raw) as unknown;
  if (Array.isArray(parsed)) {
    return { pks: parsed.filter((x): x is string => typeof x === "string"), legacyPlain: true };
  }
  if (!isSealedRevoked(raw)) throw new Error("revoked-peers.json: estructura inválida");
  const o = parsed as { n?: unknown; c?: unknown };
  if (typeof o.n !== "string" || typeof o.c !== "string") throw new Error("revoked-peers.json: estructura inválida");
  const hex = await keys.get();
  if (!validKey(hex)) throw new RevokedKeyMissingError();
  const key = fromHex(hex);
  try {
    const opened = nacl.secretbox.open(fromHex(o.c), fromHex(o.n), key);
    if (!opened) throw new Error("revoked-peers.json: no se pudo descifrar");
    const arr = JSON.parse(utf8Decode(opened)) as unknown;
    if (!Array.isArray(arr)) throw new Error("revoked-peers.json: estructura inválida");
    return { pks: arr.filter((x): x is string => typeof x === "string"), legacyPlain: false };
  } finally {
    key.fill(0);
  }
}
