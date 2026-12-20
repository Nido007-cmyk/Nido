/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createSha256 } from "./sha256";

// SP2-D06-N2: la rama del padding con bitLenHi > 0 (sha256.ts) solo se
// activa con entradas de más de 512 MiB, y ninguna suite la ejercitaba:
// la suite grande sustituye el hasher por el crypto de Node y la suite
// de vectores llega a 1.000.000 de bytes. Es la misma forma del fallo
// D-06 (bien en chico, roto en grande): una edición futura de la
// aritmética de longitud lo rompería con todo en verde. Aquí el hasher
// REAL digiere 513 MiB + 3 bytes con updates de un búfer fijo de
// 1 MiB (memoria O(búfer)) y su digest se compara con la referencia
// de Node alimentada con el mismo flujo.
describe("sha256 real · la rama de padding >512 MiB (SP2-D06-N2)", () => {
  it(
    "513 MiB + 3 bytes en updates de 1 MiB → el mismo digest que Node",
    () => {
      const buf = new Uint8Array(1024 * 1024);
      for (let i = 0; i < buf.length; i++) buf[i] = (i * 7 + 13) % 251;
      const tail = new Uint8Array([0xaa, 0xbb, 0xcc]);
      const mine = createSha256();
      const ref = createHash("sha256");
      for (let n = 0; n < 513; n++) {
        mine.update(buf);
        ref.update(buf);
      }
      mine.update(tail);
      ref.update(tail);
      const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
      expect(hex(mine.digest())).toBe(ref.digest("hex"));
    },
    300_000,
  );
});
