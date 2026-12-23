/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { decodeBase64, encodeBase64 } from "./base64";
import { randomNonce, utf8Decode, utf8Encode } from "./crypto";
import { decodePairingPayload, encodePairingPayload, MAX_PAIRING_TEXT_CHARS } from "./pairing";
import {
  newPqAuth,
  parsePqPin,
  PQ_PROOF_BYTES,
  pqIdentityFromSeed,
  pqPinOf,
  pqProve,
  pqTranscript,
  pqVerify,
  type PqAuth,
} from "./pqIdentity";
import { NO_CHAIN, unwrapHeaderForTests, V5Ratchet, type V5Offer } from "./ratchet";

const LOW = "11".repeat(32);
const HIGH = "22".repeat(32);
const low = pqIdentityFromSeed(new Uint8Array(32).fill(1));
const high = pqIdentityFromSeed(new Uint8Array(32).fill(2));
const thief = pqIdentityFromSeed(new Uint8Array(32).fill(3));

let sk: Uint8Array;
beforeEach(() => {
  sk = randomNonce(32);
});

const offerFrom = (me = low as typeof low | null, peerPin: string | null = high.pin, key = sk) => {
  const pq = newPqAuth(me, peerPin);
  return { ...V5Ratchet.createOffer(key, LOW, HIGH, NO_CHAIN, pq), pq };
};
const accept = (offer: unknown, pq: PqAuth = newPqAuth(high, low.pin), key = sk) => ({
  pq,
  r: V5Ratchet.acceptOffer(key, LOW, HIGH, offer, NO_CHAIN, pq),
});
const msg = (t: string) => utf8Encode(t);
const read = (b: Uint8Array | null) => (b ? utf8Decode(b) : null);
const wire = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe("huella", () => {
  it("es estable: otra versión de NIDO (y NIDO PC) tiene que dar la misma", () => {
    expect(low.pin).toBe("mldsa65:0a061f33639cb4345ea05c42e1b17d36e6ad151b76ebfa2f1e99c689b3fd9926");
  });
  it("cubre la clave entera: cambia con cualquier byte", () => {
    for (const i of [0, 31, 32, 976, 1951]) {
      const pk = low.publicKey.slice();
      pk[i] ^= 1;
      expect(pqPinOf(pk)).not.toBe(low.pin);
    }
    expect(() => pqPinOf(low.publicKey.slice(0, 1951))).toThrow();
  });
  it("solo se acepta de un algoritmo conocido y bien escrita", () => {
    const h = "ab".repeat(32);
    expect(parsePqPin(`mldsa65:${h}`)).toBe(`mldsa65:${h}`);
    for (const bad of [h, `mldsa44:${h}`, `mldsa65:${h}0`, `mldsa65:${h.toUpperCase()}`, `mldsa65: ${h}`, `mldsa65:${h}\n`, "", null, 7, {}]) {
      expect(parsePqPin(bad), String(bad)).toBeNull();
    }
  });
});

describe("QR", () => {
  const pk = new Uint8Array(32).fill(5);
  const code = encodePairingPayload("Ana", pk, pk, low.pin);
  it("lleva la huella y cabe de sobra", () => {
    expect(decodePairingPayload(code).pq).toBe(low.pin);
    expect(code.length).toBeLessThan(MAX_PAIRING_TEXT_CHARS / 4);
  });
  it("un código de antes se sigue leyendo, sin huella", () => {
    expect(decodePairingPayload(encodePairingPayload("Ana", pk, pk)).pq).toBeUndefined();
  });
  it("una huella rota o de otro algoritmo no se ignora: se rechaza el código", () => {
    for (const bad of [low.pin.slice(0, -1), low.pin.replace("mldsa65", "mldsa44"), "", null, 1]) {
      const p = { ...(JSON.parse(code.slice(6)) as object), pq: bad };
      expect(() => decodePairingPayload("NIDO1:" + JSON.stringify(p)), String(bad)).toThrow();
    }
  });
  it("no se puede fabricar un código con una huella inválida", () => {
    expect(() => encodePairingPayload("Ana", pk, pk, "x")).toThrow();
  });
});

describe("prueba", () => {
  const t = () => pqTranscript("low", sk, LOW, HIGH, [new Uint8Array(4)], "x");
  it("vale solo con su clave, su sesión, su papel, sus ids, su contenido y sus opciones", () => {
    const proof = pqProve(low, t());
    expect(proof.length).toBe(PQ_PROOF_BYTES);
    expect(pqVerify(low.pin, proof, t())).toBe(true);
    expect(pqVerify(high.pin, proof, t())).toBe(false);
    const others = [
      pqTranscript("high", sk, LOW, HIGH, [new Uint8Array(4)], "x"),
      pqTranscript("low", randomNonce(32), LOW, HIGH, [new Uint8Array(4)], "x"),
      pqTranscript("low", sk, HIGH, LOW, [new Uint8Array(4)], "x"),
      pqTranscript("low", sk, LOW, HIGH, [new Uint8Array([0, 0, 0, 1])], "x"),
      pqTranscript("low", sk, LOW, HIGH, [new Uint8Array(4)], "y"),
    ];
    for (const o of others) expect(pqVerify(low.pin, proof, o)).toBe(false);
  });
  it("alterada, recortada, alargada o vacía no vale y no lanza", () => {
    const proof = pqProve(low, t());
    for (const i of [0, 1951, 1952, 3000, PQ_PROOF_BYTES - 1]) {
      const bad = proof.slice();
      bad[i] ^= 1;
      expect(pqVerify(low.pin, bad, t())).toBe(false);
    }
    for (const bad of [new Uint8Array(0), proof.slice(1), new Uint8Array([...proof, 0]), new Uint8Array(PQ_PROOF_BYTES)]) {
      expect(pqVerify(low.pin, bad, t())).toBe(false);
    }
  });
});

describe("arranque v5 con huella", () => {
  it("los dos comprueban y se leen en los dos sentidos", () => {
    const l = offerFrom();
    const h = accept(wire(l.offer));
    expect(h.pq.verified).toBe(true);
    expect(read(l.ratchet.open(h.r!.seal(msg("a"))))).toBe("a");
    expect(l.pq.verified).toBe(true);
    expect(read(l.ratchet.open(h.r!.seal(msg("b"))))).toBe("b");
    expect(read(h.r!.open(l.ratchet.seal(msg("c"))))).toBe("c");
    expect(read(l.ratchet.open(h.r!.seal(msg("d"))))).toBe("d");
  });

  it("la prueba de H va una sola vez", () => {
    const l = offerFrom();
    const h = accept(wire(l.offer)).r!;
    const [a, b] = [h.seal(msg("x")), h.seal(msg("x"))];
    expect(a.length - b.length).toBe(PQ_PROOF_BYTES);
    expect(h.pendingProofBytes).toBe(0);
  });

  it("H rechaza una oferta firmada por otro, sin firma, o con la firma tocada", () => {
    expect(accept(wire(offerFrom(thief).offer))).toMatchObject({ r: null, pq: { refused: "invalid", verified: false } });
    expect(accept(wire(offerFrom(null).offer))).toMatchObject({ r: null, pq: { refused: "missing" } });
    const o = wire(offerFrom().offer);
    const raw = decodeBase64(o.pq!);
    raw[2000] ^= 1;
    expect(accept({ ...o, pq: encodeBase64(raw) })).toMatchObject({ r: null, pq: { refused: "invalid" } });
    for (const pq of ["", "AAAA", "x".repeat(9_000_000)]) {
      expect(accept({ ...o, pq })).toMatchObject({ r: null, pq: { refused: "invalid" } });
    }
  });

  it("H rechaza la firma buena de L puesta sobre otra clave, otras opciones u otra sesión", () => {
    const real = wire(offerFrom().offer);
    const mine = wire(offerFrom(thief).offer);
    const swaps: V5Offer[] = [
      { ...real, ek: mine.ek },
      { ...real, dh: mine.dh },
      { ...real, he: undefined },
      { ...real, pc: ["ab".repeat(16)] },
    ];
    for (const s of swaps) expect(accept(wire(s))).toMatchObject({ r: null, pq: { refused: "invalid" } });
    // Reenviada en otra conexión (otra clave de sesión): alguien en medio.
    expect(accept(real, newPqAuth(high, low.pin), randomNonce(32))).toMatchObject({ r: null, pq: { refused: "invalid" } });
  });

  it("L rechaza a un H que no es el del QR, o que no trae prueba, y no arranca", () => {
    for (const [me, why] of [[thief, "invalid"], [null, "missing"]] as const) {
      const l = offerFrom();
      const h = accept(wire(l.offer), newPqAuth(me, null)).r!;
      expect(l.ratchet.open(h.seal(msg("hola, soy H")))).toBeNull();
      expect(l.pq).toMatchObject({ refused: why, verified: false });
      expect(l.ratchet.canSend).toBe(false);
      expect(l.ratchet.peerUsesV5).toBe(false);
      expect(l.ratchet.takeNextChains()).toBeNull();
    }
  });

  it("si tiran el frame con la prueba, el siguiente no cuela", () => {
    const l = offerFrom();
    const h = accept(wire(l.offer)).r!;
    h.seal(msg("perdido"));
    expect(l.ratchet.open(h.seal(msg("sin prueba")))).toBeNull();
    expect(l.pq.refused).toBe("missing");
  });

  it("H no acepta que L diga no entender la prueba: contesta sin ella y L la exige", () => {
    const l = offerFrom();
    const stripped = { ...wire(l.offer), pa: undefined };
    const h = accept(stripped).r!;
    expect(l.ratchet.open(h.seal(msg("x")))).toBeNull();
    expect(l.pq.refused).toBe("missing");
  });

  it("ruido y frames falsos no acusan a nadie", () => {
    const l = offerFrom();
    const h = accept(wire(l.offer)).r!;
    const good = h.seal(msg("bien"));
    const bad = good.slice();
    bad[bad.length - 1] ^= 1;
    expect(l.ratchet.open(bad)).toBeNull();
    expect(l.ratchet.open(randomNonce(4000))).toBeNull();
    expect(l.pq.refused).toBeNull();
    expect(read(l.ratchet.open(good))).toBe("bien");
    expect(l.ratchet.open(good)).toBeNull(); // repetido
  });
});

describe("con quien no tiene huella todo sigue igual", () => {
  it("versión nueva con versión anterior, en los dos papeles", () => {
    // H de antes: ignora los campos nuevos y no manda prueba.
    const l = offerFrom(low, null);
    const { pa: _pa, pq: _pq, ...asOldSees } = wire(l.offer);
    const oldH = accept(asOldSees, newPqAuth()).r!;
    const f = oldH.seal(msg("de H viejo"));
    expect(unwrapHeaderForTests(l.ratchet, f)![1]).toBe(1); // solo el bit de siempre
    expect(read(l.ratchet.open(f))).toBe("de H viejo");
    // L de antes: oferta sin los campos nuevos.
    const oldL = V5Ratchet.createOffer(sk, LOW, HIGH);
    const { pa: _pa2, ...oldOffer } = wire(oldL.offer);
    const h = accept(oldOffer, newPqAuth(high, null)).r!;
    expect(h.pendingProofBytes).toBe(0);
    expect(read(oldL.ratchet.open(h.seal(msg("de H nuevo"))))).toBe("de H nuevo");
  });

  it("L sin huella de H recibe la prueba, la quita del mensaje y abre aunque llegue tarde", () => {
    const l = offerFrom(low, null);
    const h = accept(wire(l.offer)).r!;
    const [first, second] = [h.seal(msg("1")), h.seal(msg("2"))];
    expect(read(l.ratchet.open(second))).toBe("2");
    expect(read(l.ratchet.open(first))).toBe("1");
    expect(l.pq).toMatchObject({ refused: null, verified: false });
  });
});
