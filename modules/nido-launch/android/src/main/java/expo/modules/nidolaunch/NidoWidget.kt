// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

package expo.modules.nidolaunch

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.widget.RemoteViews

/**
 * El widget de la pantalla de inicio: preguntar, hablar, explicar un papel y la
 * emergencia. No enseña nada de la persona (ni recordatorios ni chats): la
 * pantalla de inicio la ve cualquiera.
 */
class NidoWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) manager.updateAppWidget(id, views(context))
  }

  companion object {
    private val BUTTONS = listOf(
      R.id.nido_widget_ask to "new_chat",
      R.id.nido_widget_voice to "voice",
      R.id.nido_widget_paper to "paper",
      R.id.nido_widget_sos to "emergency",
    )

    private fun views(context: Context) = RemoteViews(context.packageName, R.layout.nido_widget).apply {
      setImageViewResource(R.id.nido_widget_icon, context.applicationInfo.icon)
      for ((i, button) in BUTTONS.withIndex()) {
        val (id, action) = button
        val intent = NidoLaunchModule.launchIntent(context, action) ?: continue
        setOnClickPendingIntent(
          id,
          PendingIntent.getActivity(context, 100 + i, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
        )
      }
    }

    fun canPin(context: Context): Boolean =
      Build.VERSION.SDK_INT >= 26 && AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported

    fun pin(context: Context): Boolean =
      canPin(context) && AppWidgetManager.getInstance(context).requestPinAppWidget(ComponentName(context, NidoWidget::class.java), null, null)
  }
}
