/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidop2p

/**
 * El códec hex de la glue PQC, sin JNI ni Android (partida H-M6
 * del censo de huecos de pruebas): lo único que separa a la capa
 * TS de los bytes que la C de ML-KEM recibe. NidoPqc lo usa tal
 * cual; la CI lo compila y lo prueba en la JVM
 * (jvm-check/NidoPqcCheck.kt). Los vectores del KEM mismo no
 * viven aquí: ya se contraprueban contra el C en pqc.yml.
 *
 * El contrato es fail-closed: longitud impar o un dígito que no
 * es hex devuelven null, nunca bytes inventados — un secreto
 * malformado no puede llegar a la C convertido en ceros.
 */
internal object NidoPqcHex {
  /** Hex (par, dígitos 0-9a-fA-F) → bytes; null si no es hex válido. */
  fun fromHex(s: String): ByteArray? {
    if (s.length % 2 != 0) return null
    val out = ByteArray(s.length / 2)
    for (i in out.indices) {
      val hi = Character.digit(s[2 * i], 16)
      val lo = Character.digit(s[2 * i + 1], 16)
      if (hi < 0 || lo < 0) return null
      out[i] = ((hi shl 4) or lo).toByte()
    }
    return out
  }

  /** Bytes → hex en minúsculas, dos dígitos por byte, sin signo. */
  fun toHex(b: ByteArray): String {
    val digits = "0123456789abcdef"
    val sb = StringBuilder(b.size * 2)
    for (x in b) {
      val v = x.toInt() and 0xff
      sb.append(digits[v ushr 4]).append(digits[v and 0x0f])
    }
    return sb.toString()
  }
}
