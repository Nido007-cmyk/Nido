// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

package expo.modules.nidolaunch

import android.app.role.RoleManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.provider.Settings

/** NIDO como asistente del teléfono: el que se abre al mantener pulsado el botón de inicio o el de encendido. */
internal object Assistant {
  /** De la más directa a la más general: no todos los fabricantes traen la primera. */
  val SCREENS = listOf(Settings.ACTION_VOICE_INPUT_SETTINGS, Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)

  fun isNido(context: Context): Boolean? = try {
    if (Build.VERSION.SDK_INT >= 29) {
      context.getSystemService(RoleManager::class.java)?.let { roles ->
        if (roles.isRoleAvailable(RoleManager.ROLE_ASSISTANT)) roles.isRoleHeld(RoleManager.ROLE_ASSISTANT) else null
      }
    } else {
      val chosen = Settings.Secure.getString(context.contentResolver, "assistant").orEmpty()
      ComponentName.unflattenFromString(chosen)?.packageName == context.packageName
    }
  } catch (_: RuntimeException) {
    // Hay fabricantes que cierran esta consulta. No saberlo se dice como «no se sabe».
    null
  }
}
