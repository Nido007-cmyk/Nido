/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidop2p

/**
 * Batería JVM de la glue PQC (H-M6): el códec hex de NidoPqcHex
 * y el contrato null de NidoPqc y NidoPqSig sin la librería
 * nativa. Los vectores no viven aquí (se contraprueban contra
 * el C en pqc.yml); lo que se fija es lo que separa a la capa
 * TS de esos bytes: un hex malformado devuelve null, nunca
 * bytes inventados, y sin la .so las tres operaciones
 * devuelven null, que es la señal con la que pq.ts cae a la
 * implementación JS.
 */
private var failures = 0
private var checks = 0

private fun check(name: String, ok: Boolean) {
  checks++
  if (!ok) {
    failures++
    println("FALLO: $name")
  }
}

fun main() {
  val H = NidoPqcHex

  // 1 · La cadena vacía es un array vacío válido.
  check("fromHex(\"\") → vacío", H.fromHex("")?.size == 0)

  // 2 · Bytes exactos, incluido el 0xFF con signo.
  check(
    "fromHex(\"00ff10\") → [0, 0xFF, 0x10]",
    H.fromHex("00ff10")?.contentEquals(byteArrayOf(0, 0xFF.toByte(), 0x10)) == true,
  )

  // 3 · Longitud impar → null.
  check("fromHex(\"abc\") → null", H.fromHex("abc") == null)

  // 4 · Dígito inválido en cualquiera de las dos posiciones → null.
  check("fromHex(\"zz\") → null", H.fromHex("zz") == null)
  check("fromHex(\"0G\") → null", H.fromHex("0G") == null)
  check("fromHex(\"G0\") → null", H.fromHex("G0") == null)

  // 5 · Las mayúsculas son hex válido (Character.digit las acepta):
  // queda fijado como comportamiento, no como accidente.
  check("fromHex(\"FF\") → [0xFF]", H.fromHex("FF")?.contentEquals(byteArrayOf(0xFF.toByte())) == true)

  // 6 · toHex: minúsculas, dos dígitos por byte, sin signo.
  check(
    "toHex([0, 0xFF, 0x0A]) → \"00ff0a\"",
    H.toHex(byteArrayOf(0, 0xFF.toByte(), 0x0A)) == "00ff0a",
  )

  // 7 · Roundtrip sobre una muestra: la de 64 B (las monedas del
  // keypair), la de 32 B (la m de encaps) y una corta con 0xFF.
  for (s in listOf("00ff10", "ab".repeat(32), "cd".repeat(16), "0123456789abcdef")) {
    check("roundtrip de ${s.length / 2} B", H.fromHex(s)?.let { H.toHex(it) } == s)
  }

  // 8 · Sin librería (la JVM de la CI no la tiene): available es
  // false y las tres operaciones devuelven null con entradas
  // válidas — la guarda va primera.
  check("sin librería: available === false", !NidoPqc.available)
  check("keypair sin librería → null", NidoPqc.keypair("ab".repeat(64)) == null)
  check("encaps sin librería → null", NidoPqc.encaps("ab".repeat(1184), "cd".repeat(32)) == null)
  check("decaps sin librería → null", NidoPqc.decaps("ab".repeat(1088), "cd".repeat(2400)) == null)
  val s = "ab".repeat(32)
  check("ML-DSA sin librería: available === false", !NidoPqSig.available)
  check("clave pública sin librería → null", NidoPqSig.publicKey(s) == null)
  check("firmar sin librería → null", NidoPqSig.sign(s, "01", "02", s) == null)
  check("comprobar sin librería → no", !NidoPqSig.verify("ab".repeat(1952), "01", "02", "cd".repeat(3309)))

  if (failures == 0) println("check-pqc: PASS ($checks comprobaciones)")
  else println("check-pqc: FAIL ($failures de $checks)")
}
