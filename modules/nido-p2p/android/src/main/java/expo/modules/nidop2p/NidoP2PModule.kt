/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidop2p

import android.util.Base64
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors

/**
 * NidoP2P — módulo Expo (Kotlin) del transporte Bluetooth RFCOMM de NIDO.
 *
 * Expone a TypeScript el [NidoP2PManager] con una API mínima y explícita.
 * Toda la cripto (handshake X25519, secretbox, anti-replay) y el protocolo
 * de mensajes viven en TypeScript (`src/p2p/`); aquí solo viajan bytes.
 *
 * Nota de verificación: este módulo compila en la build del APK
 * (prebuild + Gradle) desde hace muchas versiones; vitest no cubre el
 * lado Kotlin, así que su verificación es la build y el aparato, no la
 * suite JS. `requestPermissions` se corrigió contra las fuentes reales
 * de expo-modules-core SDK 57 (`askForPermissions(listener, ...)` con
 * `PermissionsResponseListener`/`PermissionsStatus`). Ver docs/BLUETOOTH.md.
 */
class NidoP2PModule : Module() {

  /**
   * Listener compartido por los dos transportes (Bluetooth y Wi-Fi local):
   * ambos emiten los mismos eventos; el lado TS distingue por la dirección
   * ("AA:BB:..." frente a "LAN:ip:puerto").
   */
  private val sharedListener: NidoP2PManager.Listener by lazy {
    object : NidoP2PManager.Listener {
      override fun onDeviceFound(address: String, name: String?) {
        sendEvent("onDeviceFound", mapOf("address" to address, "name" to name))
      }
      override fun onDiscoveryFinished() {
        sendEvent("onDiscoveryFinished", emptyMap<String, Any>())
      }
      override fun onConnected(address: String, name: String?, incoming: Boolean) {
        sendEvent(
          "onConnected",
          mapOf("address" to address, "name" to name, "incoming" to incoming),
        )
      }
      override fun onFrame(address: String, base64: String) {
        sendEvent("onFrame", mapOf("address" to address, "base64" to base64))
      }
      override fun onDisconnected(address: String) {
        sendEvent("onDisconnected", mapOf("address" to address))
      }
      override fun onError(message: String) {
        sendEvent("onError", mapOf("message" to message))
      }
    }
  }

  private val manager: NidoP2PManager by lazy {
    val ctx = appContext.reactContext
      ?: throw IllegalStateException("NidoP2P necesita un reactContext activo.")
    NidoP2PManager(ctx).also { m -> m.listener = sharedListener }
  }

  /** Respaldo por Wi-Fi local (TCP + mDNS). Ver NidoLanManager. */
  private val lan: NidoLanManager by lazy {
    val ctx = appContext.reactContext
      ?: throw IllegalStateException("NidoP2P necesita un reactContext activo.")
    NidoLanManager(ctx.applicationContext) { sharedListener }
  }

  /** Serializa las operaciones de socket fuera del hilo de JS. */
  private val io = Executors.newCachedThreadPool { r ->
    Thread(r, "nido-p2p-io").also { it.isDaemon = true }
  }

  override fun definition() = ModuleDefinition {
    Name("NidoP2P")

    // Al arrancar la app, antes de que se cargue ningún modelo.
    OnCreate { NidoLog.install() }

    Events(
      "onDeviceFound",
      "onDiscoveryFinished",
      "onConnected",
      "onFrame",
      "onDisconnected",
      "onError",
    )

    Function("getServiceUuid") { NidoP2PManager.SERVICE_UUID_STRING }

    // 0.1.51: ML-KEM-768 nativo (mlkem-native). Síncronas: el ratchet v5 las
    // llama dentro de su lógica síncrona. Hex en las dos direcciones.
    Function("mlkemAvailable") { NidoPqc.available }
    Function("mlkemKeypair") { coinsHex: String -> NidoPqc.keypair(coinsHex) }
    Function("mlkemEncaps") { pkHex: String, mHex: String -> NidoPqc.encaps(pkHex, mHex) }
    Function("mlkemDecaps") { ctHex: String, skHex: String -> NidoPqc.decaps(ctHex, skHex) }
    // ML-DSA-65 nativo (mldsa-native): la firma de la identidad poscuántica.
    Function("mldsaAvailable") { NidoPqSig.available }
    Function("mldsaPublicKey") { seedHex: String -> NidoPqSig.publicKey(seedHex) }
    Function("mldsaSign") { seedHex: String, ctxHex: String, msgHex: String, rndHex: String ->
      NidoPqSig.sign(seedHex, ctxHex, msgHex, rndHex)
    }
    Function("mldsaVerify") { pkHex: String, ctxHex: String, msgHex: String, sigHex: String ->
      NidoPqSig.verify(pkHex, ctxHex, msgHex, sigHex)
    }

    /**
     * DIAG-2026-10-07: estado del servidor RFCOMM para diagnóstico.
     * Síncrona: el hilo de JS la invoca para pintar "servidor activo/inactivo"
     * sin esperar. Devuelve { alive, acceptedCount, lastAcceptAt }.
     */
    Function("getServerStatus") {
      try {
        manager.getServerStatus()
      } catch (e: Exception) {
        mapOf("alive" to false, "acceptedCount" to 0, "lastAcceptAt" to 0L)
      }
    }

    // 0.1.15: Android's battery saver (Samsung especially) freezes NIDO in
    // the background after a while, even with the foreground service, and
    // the P2P link drops. These let the app check it and send the user to
    // the right setting.
    Function("isIgnoringBatteryOptimizations") {
      try {
        val ctx = appContext.reactContext ?: return@Function true
        val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
        pm.isIgnoringBatteryOptimizations(ctx.packageName)
      } catch (e: Exception) {
        // Unknown: don't nag.
        true
      }
    }

    // System dialog "Let NIDO always run in the background?"; if a device
    // doesn't offer it, NIDO's app info page (Battery → Unrestricted).
    Function("openBatterySettings") {
      val activity = appContext.activityProvider?.currentActivity
      val ctx: Context = activity ?: appContext.reactContext ?: return@Function false
      val pkg = ctx.packageName
      val intents = listOf(
        Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$pkg")),
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg")),
      )
      for (intent in intents) {
        try {
          if (activity == null) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          ctx.startActivity(intent)
          return@Function true
        } catch (e: Exception) {
          // try the next one
        }
      }
      false
    }

    Function("isBluetoothEnabled") {
      try {
        manager.isBluetoothEnabled()
      } catch (e: Exception) {
        false
      }
    }

    AsyncFunction("requestPermissions") { promise: Promise ->
      io.execute {
        try {
          val missing = manager.missingPermissions()
          if (missing.isEmpty()) {
            promise.resolve(true)
            return@execute
          }
          val perms = appContext.permissions
          if (perms == null) {
            promise.reject(
              "E_NO_PERMISSIONS",
              "Gestor de permisos no disponible. ¿Están bien vinculados los módulos Expo?",
              null,
            )
            return@execute
          }
          // La petición de permisos necesita una Activity viva.
          appContext.activityProvider?.currentActivity?.runOnUiThread {
            try {
              // API real de expo-modules-core (verificada contra SDK 57):
              // askForPermissions(PermissionsResponseListener, vararg String).
              // El listener es @FunctionalInterface: SAM conversion válida.
              perms.askForPermissions(
                PermissionsResponseListener { result ->
                  val granted = missing.all { result[it]?.status == PermissionsStatus.GRANTED }
                  promise.resolve(granted)
                },
                *missing.toTypedArray(),
              )
            } catch (e: Exception) {
              promise.reject("PERM_ERROR", "No se pudieron pedir permisos: ${e.message}", e)
            }
          } ?: promise.reject("E_NO_ACTIVITY", "Sin actividad para pedir permisos.", null)
        } catch (e: Exception) {
          promise.reject("PERM_ERROR", "No se pudieron pedir permisos: ${e.message}", e)
        }
      }
    }

    AsyncFunction("getBondedDevices") { promise: Promise ->
      io.execute {
        try {
          promise.resolve(manager.bondedDevices())
        } catch (e: Exception) {
          promise.reject("BT_ERROR", e.message, e)
        }
      }
    }

    AsyncFunction("startDiscovery") { promise: Promise ->
      io.execute {
        try {
          if (manager.startDiscovery()) promise.resolve(null)
          else promise.reject("BT_ERROR", "No se pudo iniciar el discovery.", null)
        } catch (e: Exception) {
          promise.reject("BT_ERROR", e.message, e)
        }
      }
    }

    AsyncFunction("stopDiscovery") { promise: Promise ->
      io.execute {
        try {
          manager.stopDiscovery()
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("BT_ERROR", e.message, e)
        }
      }
    }

    /**
     * Solicita que el dispositivo sea visible (discoverable) para otros
     * dispositivos Bluetooth. Muestra el diálogo del sistema. Necesario
     * para que dos tablets NIDO se encuentren durante el emparejamiento.
     * T-13 (m-35): la ventana es el mínimo por defecto de Android (120 s),
     * no 300: mientras dura, el sistema enseña el nombre real del aparato
     * a cualquier Bluetooth cercano. El aviso previo al usuario lo da la
     * capa TS antes de llamar (nativeTransport.requestDiscoverable).
     */
    AsyncFunction("requestDiscoverable") { promise: Promise ->
      try {
        val intent = android.content.Intent(android.bluetooth.BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE).apply {
          putExtra(android.bluetooth.BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 120)
          addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val ctx = appContext.reactContext ?: throw IllegalStateException("Sin reactContext")
        ctx.startActivity(intent)
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("BT_ERROR", e.message, e)
      }
    }

    /**
     * Textos del aviso persistente de Mensajes NIDO, en el idioma de la
     * app (auditoría de la 0.1.143). Síncrona; si el servicio ya corre,
     * repinta el aviso.
     */
    Function("setServiceTexts") { title: String, text: String, channel: String, description: String ->
      val ctx = appContext.reactContext
      if (ctx != null) {
        NidoP2PService.setTexts(ctx, title, text, channel, description)
      } else {
        NidoP2PService.noticeTitle = title
        NidoP2PService.noticeText = text
        NidoP2PService.channelName = channel
        NidoP2PService.channelDescription = description
      }
    }

    AsyncFunction("startServer") { promise: Promise ->
      io.execute {
        try {
          // Foreground service PRIMERO: mantiene el proceso vivo (exento del
          // freezer de Android) mientras el servidor está activo. Sin esto,
          // accept() deja de responder ~30s después del background aunque el
          // kernel siga aceptando conexiones en el backlog.
          val ctx = appContext.reactContext ?: throw IllegalStateException("Sin reactContext")
          NidoP2PService.start(ctx)
          manager.startServer()
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("BT_ERROR", e.message, e)
        }
      }
    }

    AsyncFunction("stopServer") { promise: Promise ->
      io.execute {
        try {
          manager.stopServer()
          // Detener el foreground service: ya no necesitamos mantener el
          // proceso vivo solo por P2P.
          val ctx = appContext.reactContext
          if (ctx != null) {
            NidoP2PService.stop(ctx)
          }
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("BT_ERROR", e.message, e)
        }
      }
    }

    AsyncFunction("connect") { address: String, promise: Promise ->
      io.execute {
        try {
          // Bloqueante, con timeout. "LAN:ip:puerto" va por Wi-Fi local.
          val info = if (NidoLanManager.isLanAddress(address)) lan.connect(address)
          else manager.connect(address)
          promise.resolve(info)
        } catch (e: Exception) {
          promise.reject("BT_CONNECT", e.message, e)
        }
      }
    }

    AsyncFunction("sendFrame") { address: String, base64: String, promise: Promise ->
      io.execute {
        try {
          val bytes = Base64.decode(base64, Base64.NO_WRAP)
          if (NidoLanManager.isLanAddress(address)) lan.sendFrame(address, bytes)
          else manager.sendFrame(address, bytes)
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("BT_SEND", e.message, e)
        }
      }
    }

    AsyncFunction("disconnect") { address: String, promise: Promise ->
      io.execute {
        try {
          if (NidoLanManager.isLanAddress(address)) lan.disconnect(address)
          else manager.disconnect(address)
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("BT_ERROR", e.message, e)
        }
      }
    }

    /**
     * Respaldo Wi-Fi local: arranca servidor TCP (puerto efímero), anuncio
     * mDNS con nombre aleatorio y descubrimiento. Los peers encontrados llegan
     * por onDeviceFound con dirección "LAN:ip:puerto". Idempotente.
     * También arranca el foreground service (si Bluetooth está apagado, es el
     * único que mantiene vivo el proceso mientras se enlaza).
     */
    AsyncFunction("startLan") { promise: Promise ->
      io.execute {
        try {
          val ctx = appContext.reactContext ?: throw IllegalStateException("Sin reactContext")
          NidoP2PService.start(ctx)
          lan.start()
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("LAN_ERROR", e.message, e)
        }
      }
    }

    /** Detiene servidor, anuncio y descubrimiento; las conexiones vivas siguen. */
    AsyncFunction("stopLan") { promise: Promise ->
      io.execute {
        try {
          lan.stop()
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("LAN_ERROR", e.message, e)
        }
      }
    }

    Function("getLanStatus") {
      try {
        lan.status()
      } catch (e: Exception) {
        mapOf("active" to false, "port" to 0, "connections" to 0)
      }
    }

    /**
     * T-12 (m-37): el transporte JS avisa de que la ruta con esta
     * dirección quedó establecida y autenticada (CONFIRM verificado).
     * Solo entonces el lector LAN retira el timeout del socket; sin la
     * señal, la conexión muere al vencer la gracia post-saludo.
     */
    Function("markLanAuthenticated") { address: String ->
      lan.markAuthenticated(address)
    }

    AsyncFunction("shutdown") { promise: Promise ->
      io.execute {
        try {
          manager.shutdown()
          try {
            lan.shutdown()
          } catch (_: Exception) {
          }
          // Detener el foreground service en el apagado terminal.
          val ctx = appContext.reactContext
          if (ctx != null) {
            NidoP2PService.stop(ctx)
          }
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("BT_ERROR", e.message, e)
        }
      }
    }
  }
}
