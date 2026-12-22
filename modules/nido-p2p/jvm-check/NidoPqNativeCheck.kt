/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidop2p

/**
 * El puente JNI de verdad, con las dos librerías nativas compiladas para esta
 * máquina (scripts/pqc-jni-check.mjs las prepara y compara lo que sale aquí
 * con @noble/post-quantum). Es el único sitio, fuera de un teléfono, donde
 * Kotlin y el C se hablan: tamaños, nulos y bytes.
 *
 * Entrada, una operación por línea:
 *   S <semilla> <contexto> <mensaje> <azar>  → <clave pública> <firma>
 *   K <monedas> <m>                          → <pk||sk> <ct||ss>
 */
private var failures = 0

private fun check(name: String, ok: Boolean) {
  if (!ok) {
    failures++
    System.err.println("FALLO: $name")
  }
}

/** El mismo hex con el último bit de la mitad cambiado. */
private fun other(hex: String): String {
  val i = hex.length / 2
  return hex.replaceRange(i, i + 1, Character.digit(hex[i], 16).xor(1).toString(16))
}

fun main() {
  check("libnidomldsa.so se carga", NidoPqSig.available)
  check("libnidomlkem.so se carga", NidoPqc.available)
  if (failures > 0) kotlin.system.exitProcess(1)

  for (line in generateSequence(::readLine)) {
    val f = line.split(' ')
    if (f[0] == "S") {
      val (seed, ctx, msg, rnd) = f.drop(1)
      val pk = NidoPqSig.publicKey(seed) ?: "null"
      val sig = NidoPqSig.sign(seed, ctx, msg, rnd) ?: "null"
      println("$pk $sig")
      check("su firma vale", NidoPqSig.verify(pk, ctx, msg, sig))
      check("firma cambiada", !NidoPqSig.verify(pk, ctx, msg, other(sig)))
      check("mensaje cambiado", !NidoPqSig.verify(pk, ctx, other(msg), sig))
      check("contexto cambiado", !NidoPqSig.verify(pk, other(ctx), msg, sig))
      check("clave cambiada", !NidoPqSig.verify(other(pk), ctx, msg, sig))
    } else {
      val kp = NidoPqc.keypair(f[1]) ?: "null"
      val e = NidoPqc.encaps(kp.take(1184 * 2), f[2]) ?: "null"
      println("$kp $e")
      check("su secreto vuelve", NidoPqc.decaps(e.take(1088 * 2), kp.drop(1184 * 2)) == e.drop(1088 * 2))
    }
  }

  // Lo que no mide lo que debe es null o falso, sin leer de más ni caerse.
  val s = "ab".repeat(32)
  val pk = NidoPqSig.publicKey(s)!!
  val sig = NidoPqSig.sign(s, "01", "02", s)!!
  for ((i, bad) in listOf("", "ab", "ab".repeat(31), "ab".repeat(33), "zz".repeat(32), "a".repeat(63)).withIndex()) {
    check("semilla mala $i", NidoPqSig.publicKey(bad) == null && NidoPqSig.sign(bad, "01", "02", s) == null)
    check("azar malo $i", NidoPqSig.sign(s, "01", "02", bad) == null)
    check("m mala $i", NidoPqc.encaps("ab".repeat(1184), bad) == null)
    check("monedas malas $i", NidoPqc.keypair(bad + bad) == null || bad.length == 64)
  }
  check("contexto vacío o de más de 255", NidoPqSig.sign(s, "", "02", s) == null && NidoPqSig.sign(s, "ab".repeat(256), "02", s) == null)
  check("contexto de 255", NidoPqSig.sign(s, "ab".repeat(255), "02", s) != null)
  check("mensaje vacío o de más de 16 KB", NidoPqSig.sign(s, "01", "", s) == null && NidoPqSig.sign(s, "01", "ab".repeat(16385), s) == null)
  check("mensaje de 16 KB", NidoPqSig.sign(s, "01", "ab".repeat(16384), s) != null)
  check("firma corta", !NidoPqSig.verify(pk, "01", "02", sig.dropLast(2)))
  check("firma larga", !NidoPqSig.verify(pk, "01", "02", sig + "00"))
  check("clave corta", !NidoPqSig.verify(pk.dropLast(2), "01", "02", sig))
  check("hex roto", !NidoPqSig.verify(pk, "01", "02", "z" + sig.drop(1)))
  check("clave ML-KEM corta", NidoPqc.encaps("ab".repeat(1183), s) == null)
  check("cifrado corto", NidoPqc.decaps("ab".repeat(1087), "cd".repeat(2400)) == null)

  if (failures > 0) kotlin.system.exitProcess(1)
}
