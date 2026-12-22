/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * pqIdentity.ts — identidad poscuántica (ML-DSA-65, FIPS 204) de cada NIDO.
 *
 * El QR de emparejamiento lleva la huella de esta clave. Se escanea en
 * persona, así que la PRIMERA conexión ya se comprueba con una firma que un
 * ordenador cuántico no puede falsificar. Antes, esa primera conexión solo
 * tenía firmas Ed25519; la cadena de ratchet.ts protegía de la segunda en
 * adelante.
 *
 * Reglas:
 * - La huella cubre la clave ENTERA y el nombre del algoritmo: cambiar
 *   cualquiera de los dos cambia la huella.
 * - Un algoritmo desconocido no se interpreta: se rechaza.
 * - Si lo que llega por la red no cuadra con el QR, no hay sesión.
 * - La semilla es independiente de las claves X25519 y Ed25519: romperlas no
 *   dice nada de esta.
 */
import { hkdfSha512, randomNonce, sha512, toHex, utf8Encode } from "./crypto";
import { SIG_BYTES, SIG_PUBLIC_KEY_BYTES, sigPublicKey, sigSign, sigVerify } from "./pqSig";

export const PQ_ALG = "mldsa65";
export const PQ_PUBLIC_KEY_BYTES = SIG_PUBLIC_KEY_BYTES;
/** Lo que ocupa una prueba: clave pública + firma. */
export const PQ_PROOF_BYTES = PQ_PUBLIC_KEY_BYTES + SIG_BYTES;

const T_PIN = utf8Encode(`nido-pq-identity|${PQ_ALG}|`);
const T_BIND = utf8Encode("nido-pq-bind");
const CONTEXT = utf8Encode("nido-pq-identity-v1");

export interface PqIdentity {
  publicKey: Uint8Array;
  /** La clave secreta es esta semilla de 32 bytes; la desplegada se calcula al firmar. */
  seed: Uint8Array;
  /** Lo que va en el QR: `mldsa65:<huella de 32 bytes en hex>`. */
  pin: string;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Huella de una clave pública, con el algoritmo dentro y delante. */
export function pqPinOf(publicKey: Uint8Array): string {
  if (publicKey.length !== PQ_PUBLIC_KEY_BYTES) throw new Error("Clave poscuántica inválida.");
  return `${PQ_ALG}:${toHex(sha512(concat(T_PIN, publicKey)).slice(0, 32))}`;
}

/** Normaliza una huella. null si no es exactamente de un algoritmo conocido. */
export function parsePqPin(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  return /^mldsa65:[0-9a-f]{64}$/.test(raw) ? raw : null;
}

export function pqIdentityFromSeed(seed: Uint8Array): PqIdentity {
  const publicKey = sigPublicKey(seed);
  return { publicKey, seed: seed.slice(), pin: pqPinOf(publicKey) };
}

/** Quién firma. Una firma de un lado no vale como firma del otro. */
export type PqRole = "low" | "high";

/**
 * Lo que se firma. Todos los campos binarios tienen tamaño fijo y los ids van
 * al principio, así que dos intercambios distintos nunca dan los mismos bytes.
 * `bind` ata la firma a ESTA sesión: reenviarla en otra no sirve.
 */
export function pqTranscript(
  role: PqRole,
  sessionKey: Uint8Array,
  lowPkHex: string,
  highPkHex: string,
  parts: readonly Uint8Array[],
  options: string,
): Uint8Array {
  const ids = utf8Encode(`${lowPkHex.toLowerCase()}|${highPkHex.toLowerCase()}`);
  const bind = hkdfSha512(T_BIND, sessionKey, ids, 32);
  return concat(utf8Encode(`${PQ_ALG}|${role}|`), ids, bind, ...parts, utf8Encode(`|${options}`));
}

/** Clave pública y firma juntas. */
export function pqProve(me: PqIdentity, transcript: Uint8Array): Uint8Array {
  return concat(me.publicKey, sigSign(me.seed, transcript, CONTEXT, randomNonce(32)));
}

/** ¿La prueba es de la clave del QR y firma exactamente esto? Nunca lanza. */
export function pqVerify(pin: string, proof: Uint8Array, transcript: Uint8Array): boolean {
  if (proof.length !== PQ_PROOF_BYTES) return false;
  const pk = proof.slice(0, PQ_PUBLIC_KEY_BYTES);
  // La huella primero: es barata y descarta casi todo lo falso.
  return pqPinOf(pk) === pin && sigVerify(pk, transcript, CONTEXT, proof.slice(PQ_PUBLIC_KEY_BYTES));
}

/**
 * Lo que una sesión sabe de esto. `peerPin` es la huella del QR del contacto:
 * si la hay, sin prueba válida no hay v5. `refused` y `verified` los escribe
 * el ratchet.
 */
export interface PqAuth {
  self: PqIdentity | null;
  peerPin: string | null;
  refused: "missing" | "invalid" | null;
  verified: boolean;
}

export function newPqAuth(self: PqIdentity | null = null, peerPin: string | null = null): PqAuth {
  return { self, peerPin, refused: null, verified: false };
}
