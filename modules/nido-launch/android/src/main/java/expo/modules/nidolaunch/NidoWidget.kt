// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

package expo.modules.nidolaunch

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.graphics.Paint
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.RemoteViews

/**
 * El widget de la pantalla de inicio: preguntar, hablar, explicar un papel y la
 * emergencia. No enseña nada de la persona (ni recordatorios ni chats): la
 * pantalla de inicio la ve cualquiera.
 */
class NidoWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) draw(context, manager, id, manager.getAppWidgetOptions(id))
  }

  /** Al ponerlo, al estirarlo y al girar el teléfono. */
  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    draw(context, manager, id, options)
  }

  private fun draw(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val width = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) ?: 0
    manager.updateAppWidget(id, views(context, width))
  }

  companion object {
    private val BUTTONS = listOf(
      R.id.nido_widget_ask to "new_chat",
      R.id.nido_widget_voice to "voice",
      R.id.nido_widget_paper to "paper",
      R.id.nido_widget_sos to "emergency",
    )

    /** Lo que ocupa todo menos el texto, en dp: orillas, micrófono, papel y, en su campo, el icono y sus huecos (nido_widget.xml). */
    private const val AROUND_LABEL = 16 + 2 * (48 + 6) + 6 + (6 + 36 + 8 + 10)

    /** «Ask N…» no dice nada: si el texto no cabe entero, queda NIDO solo, y TalkBack lo sigue diciendo. */
    private fun labelFits(context: Context, widthDp: Int): Boolean {
      if (widthDp <= 0) return true
      val m = context.resources.displayMetrics
      val sp = { size: Float -> TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, size, m) / m.density }
      val label = Paint().apply { textSize = sp(16f) }.measureText(context.getString(R.string.nido_widget_ask))
      val sos = Paint().apply { textSize = sp(15f); typeface = Typeface.DEFAULT_BOLD }.measureText("SOS") + 16
      return label <= widthDp - AROUND_LABEL - maxOf(52f, sos)
    }

    private fun views(context: Context, widthDp: Int) = RemoteViews(context.packageName, R.layout.nido_widget).apply {
      setImageViewResource(R.id.nido_widget_icon, context.applicationInfo.icon)
      val fits = labelFits(context, widthDp)
      setViewVisibility(R.id.nido_widget_label, if (fits) View.VISIBLE else View.GONE)
      setInt(R.id.nido_widget_ask, "setGravity", if (fits) Gravity.CENTER_VERTICAL else Gravity.CENTER)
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
