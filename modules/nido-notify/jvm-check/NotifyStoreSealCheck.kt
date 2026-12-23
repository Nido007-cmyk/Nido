/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Comprobación en la JVM de NotifyStoreSeal.kt (el sobre sellado del
// almacén de avisos, T-15 m-58). No entra en el APK: la compila y la
// corre scripts/check-notify-store-seal.mjs, en local y en la CI.
//
// Qué se fija aquí (la parte pura; la clave de Android Keystore y las
// SharedPreferences son del aparato y quedan declaradas):
//  1. sellar → abrir devuelve el JSON byte a byte;
//  2. cada sellado lleva un IV distinto (dos sobres del mismo texto
//     difieren) y ambos abren;
//  3. cualquier manipulación del sobre (IV o cifrado) → rechazo (null);
//  4. datos asociados distintos (otro identificador) → rechazo: un sobre
//     trasplantado a otra entrada no abre;
//  5. otra clave → rechazo;
//  6. lo que no lleva el formato (el legado en claro) no se abre como
//     sellado ni cuenta como sellado;
//  7. con la regla del Android Keystore puesta (al cifrar, el IV lo pone él:
//     «Caller-provided IV not permitted»), sella y abre. Sin esta, de la 0.1.99
//     a la 0.1.156 ningún recordatorio se guardó en un teléfono de verdad.

import expo.modules.nidonotify.NotifyStoreSeal
import java.security.AlgorithmParameters
import java.security.InvalidAlgorithmParameterException
import java.security.Key
import java.security.Provider
import java.security.SecureRandom
import java.security.Security
import java.security.spec.AlgorithmParameterSpec
import javax.crypto.Cipher
import javax.crypto.CipherSpi
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private var failures = 0
private var checks = 0

private fun check(ok: Boolean, what: () -> String) {
  checks += 1
  if (!ok) {
    failures += 1
    if (failures <= 20) println("FAIL: ${what()}")
  }
}

private fun newKey(): SecretKey {
  val gen = KeyGenerator.getInstance("AES")
  gen.init(256)
  return gen.generateKey()
}

/** Como las claves del Android Keystore: se usa, pero no enseña sus bytes. */
class KeystoreKey(val inner: SecretKey) : SecretKey {
  override fun getAlgorithm() = "AES"
  override fun getFormat(): String? = null
  override fun getEncoded(): ByteArray? = null
}

/** AES/GCM con la regla del Android Keystore: al cifrar, el IV lo pone él. */
class KeystoreGcm : CipherSpi() {
  private val c = Cipher.getInstance("AES/GCM/NoPadding", "SunJCE")
  private fun inner(key: Key) = (key as KeystoreKey).inner
  override fun engineSetMode(mode: String) = Unit
  override fun engineSetPadding(padding: String) = Unit
  override fun engineGetBlockSize() = c.blockSize
  override fun engineGetOutputSize(inputLen: Int) = c.getOutputSize(inputLen)
  override fun engineGetIV(): ByteArray? = c.iv
  override fun engineGetParameters(): AlgorithmParameters? = c.parameters
  override fun engineInit(opmode: Int, key: Key, random: SecureRandom?) = c.init(opmode, inner(key))
  override fun engineInit(opmode: Int, key: Key, params: AlgorithmParameterSpec?, random: SecureRandom?) {
    if (opmode == Cipher.ENCRYPT_MODE && params != null) throw InvalidAlgorithmParameterException("Caller-provided IV not permitted")
    c.init(opmode, inner(key), params)
  }
  override fun engineInit(opmode: Int, key: Key, params: AlgorithmParameters?, random: SecureRandom?) =
    engineInit(opmode, key, params?.getParameterSpec(GCMParameterSpec::class.java) as AlgorithmParameterSpec?, random)
  override fun engineUpdateAAD(src: ByteArray, offset: Int, len: Int) = c.updateAAD(src, offset, len)
  override fun engineUpdate(input: ByteArray, offset: Int, len: Int): ByteArray? = c.update(input, offset, len)
  override fun engineUpdate(input: ByteArray, offset: Int, len: Int, output: ByteArray, outOffset: Int) = c.update(input, offset, len, output, outOffset)
  override fun engineDoFinal(input: ByteArray?, offset: Int, len: Int): ByteArray = if (input == null) c.doFinal() else c.doFinal(input, offset, len)
  override fun engineDoFinal(input: ByteArray, offset: Int, len: Int, output: ByteArray, outOffset: Int) = c.doFinal(input, offset, len, output, outOffset)
}

private class KeystoreProvider : Provider("KeystoreDePrueba", "1", "AES/GCM con las reglas del Android Keystore") {
  init {
    put("Cipher.AES/GCM/NoPadding", KeystoreGcm::class.java.name)
    put("Cipher.AES/GCM/NoPadding SupportedKeyClasses", KeystoreKey::class.java.name)
  }
}

fun main() {
  val key = newKey()
  val otherKey = newKey()
  val id = "aviso-123"
  val aad = id.toByteArray(Charsets.UTF_8)
  val json = """{"identifier":"aviso-123","title":"Tomar la pastilla","body":"con un vaso de agua","sound":true}"""
  val plain = json.toByteArray(Charsets.UTF_8)

  // 1. Ida y vuelta byte a byte.
  val sealed = NotifyStoreSeal.seal(key, aad, plain)
  check(NotifyStoreSeal.isSealed(sealed)) { "el sobre lleva el prefijo de formato" }
  val opened = NotifyStoreSeal.open(key, aad, sealed)
  check(opened != null && opened.contentEquals(plain)) { "sellado → abierto idéntico" }
  check(opened != null && String(opened, Charsets.UTF_8) == json) { "el JSON abierto es el guardado" }

  // 2. IV aleatorio por entrada.
  val sealed2 = NotifyStoreSeal.seal(key, aad, plain)
  check(sealed != sealed2) { "dos sellados del mismo texto difieren (IV propio)" }
  check(NotifyStoreSeal.open(key, aad, sealed2)?.contentEquals(plain) == true) { "el segundo sobre también abre" }

  // 3. Manipulación: un carácter cambiado en el IV y otro en el cifrado.
  fun flip(s: String, at: Int): String {
    val c = s[at]
    val r = if (c == '0') '1' else '0'
    return s.substring(0, at) + r + s.substring(at + 1)
  }
  check(NotifyStoreSeal.open(key, aad, flip(sealed, 5)) == null) { "IV manipulado → rechazo" }
  check(NotifyStoreSeal.open(key, aad, flip(sealed, sealed.length - 1)) == null) { "cifrado manipulado → rechazo" }
  check(NotifyStoreSeal.open(key, aad, sealed.dropLast(2)) == null) { "sobre truncado → rechazo" }

  // 4. Datos asociados: el sobre es de SU entrada.
  val otherAad = "aviso-999".toByteArray(Charsets.UTF_8)
  check(NotifyStoreSeal.open(key, otherAad, sealed) == null) { "sobre trasplantado a otro identificador → rechazo" }

  // 5. Otra clave no abre.
  check(NotifyStoreSeal.open(otherKey, aad, sealed) == null) { "otra clave → rechazo" }

  // 6. El legado en claro no es un sobre.
  check(!NotifyStoreSeal.isSealed(json)) { "el JSON en claro no cuenta como sellado" }
  check(NotifyStoreSeal.open(key, aad, json) == null) { "el JSON en claro no se abre como sellado" }
  check(NotifyStoreSeal.open(key, aad, "v1:") == null) { "prefijo sin contenido → rechazo" }
  check(NotifyStoreSeal.open(key, aad, "v1:abc") == null) { "hex de longitud impar → rechazo" }
  check(NotifyStoreSeal.open(key, aad, "v1:zzzz") == null) { "hex inválido → rechazo" }

  // Texto vacío: abre a vacío (un aviso sin cuerpo es legítimo).
  val emptySealed = NotifyStoreSeal.seal(key, aad, ByteArray(0))
  check(NotifyStoreSeal.open(key, aad, emptySealed)?.size == 0) { "texto vacío: ida y vuelta" }

  // 7. Las reglas del Android Keystore, con su control: un IV de fuera se rechaza.
  Security.insertProviderAt(KeystoreProvider(), 1)
  val phoneKey = KeystoreKey(newKey())
  val rejected = try {
    Cipher.getInstance("AES/GCM/NoPadding").init(Cipher.ENCRYPT_MODE, phoneKey, GCMParameterSpec(128, ByteArray(12) { 7 }))
    false
  } catch (e: InvalidAlgorithmParameterException) {
    e.message == "Caller-provided IV not permitted"
  }
  check(rejected) { "el Keystore de prueba rechaza un IV de fuera" }
  val phoneSealed = try {
    NotifyStoreSeal.seal(phoneKey, aad, plain)
  } catch (e: Exception) {
    check(false) { "sellar con una clave del Android Keystore: ${e.message}" }
    ""
  }
  check(NotifyStoreSeal.open(phoneKey, aad, phoneSealed)?.contentEquals(plain) == true) { "clave del Keystore: ida y vuelta" }
  check(NotifyStoreSeal.seal(phoneKey, aad, plain) != phoneSealed) { "clave del Keystore: cada sellado, su IV" }

  if (failures > 0) {
    println("check-notify-store-seal: FAIL $failures de $checks")
    kotlin.system.exitProcess(1)
  }
  println("check-notify-store-seal: PASS $checks comprobaciones")
}
