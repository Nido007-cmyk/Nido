// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

package expo.modules.nidosecuredialog

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.roundToInt

/**
 * El tema en curso de NIDO, para un diálogo que no pinta React: colores,
 * tamaños y ficheros de letra. Lo manda la app (kit/dialogStyle.ts) al abrir y
 * cada vez que cambia el tema o el tamaño de letra. Leerlo entero al recibirlo
 * hace que uno incompleto falle ahí, y no con el diálogo en pantalla.
 */
internal class DialogStyle(values: Map<String, Any?>) {
  private fun color(map: Map<String, Any?>, key: String) = Color.parseColor(map[key] as String)
  private fun number(map: Map<String, Any?>, key: String) = (map[key] as Number).toFloat()

  val surface = color(values, "surface")
  val border = color(values, "border")
  val text = color(values, "text")
  val textSoft = color(values, "textSoft")
  val primary = color(values, "primary")
  val onPrimary = color(values, "onPrimary")
  val danger = color(values, "danger")
  val onDanger = color(values, "onDanger")
  val quiet = color(values, "quiet")
  val quietBorder = color(values, "quietBorder")
  val dim = number(values, "dim")
  val titleSize = number(values, "titleSize")
  val titleLine = number(values, "titleLine")
  val bodySize = number(values, "bodySize")
  val bodyLine = number(values, "bodyLine")
  val labelSize = number(values, "labelSize")
  val font = values["font"] as String
  val fontStrong = values["fontStrong"] as String
}

/**
 * El mismo diálogo que src/ui/kit/Dialog.tsx: tarjeta, título, texto y las
 * acciones apiladas, la principal arriba. Con un teclado conectado, el foco
 * empieza en la última (cancelar): un espacio o un Intro que ya venía de
 * escribir no puede aceptar nada.
 */
internal object NidoDialogView {
  const val MAX_WIDTH_DP = 520
  const val MARGIN_DP = 24
  const val FIRST_FOCUS = "nido-first-focus"

  class Action(val label: String, val background: Int, val foreground: Int, val outline: Int?, val onClick: () -> Unit)

  fun build(context: Context, s: DialogStyle, title: String, message: String, actions: List<Action>): View {
    val density = context.resources.displayMetrics.density
    fun dp(v: Int) = (v * density).roundToInt()
    fun sp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, v, context.resources.displayMetrics)
    fun face(file: String, fallback: Typeface): Typeface =
      try {
        Typeface.createFromAsset(context.assets, "fonts/$file.ttf")
      } catch (_: RuntimeException) {
        fallback
      }

    fun TextView.look(size: Float, line: Float, color: Int, strong: Boolean) {
      setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
      setTextColor(color)
      typeface = if (strong) face(s.fontStrong, Typeface.DEFAULT_BOLD) else face(s.font, Typeface.DEFAULT)
      val natural = paint.getFontMetricsInt(null)
      setLineSpacing(maxOf(0f, sp(line) - natural), 1f)
    }

    val card = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(24), dp(24), dp(24), dp(20))
      background = GradientDrawable().apply {
        setColor(s.surface)
        cornerRadius = dp(20).toFloat()
        setStroke(dp(1), s.border)
      }
    }
    card.addView(
      TextView(context).apply {
        text = title
        look(s.titleSize, s.titleLine, s.text, strong = true)
        if (android.os.Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
      },
      LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT),
    )
    // El texto se desplaza y los botones no: un SMS largo no los saca de la pantalla.
    card.addView(
      ScrollView(context).apply {
        isVerticalFadingEdgeEnabled = true
        addView(
          TextView(context).apply {
            text = message
            look(s.bodySize, s.bodyLine, s.textSoft, strong = false)
          },
        )
      },
      LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1f).apply { topMargin = dp(12) },
    )
    actions.forEachIndexed { i, action ->
      val last = i == actions.size - 1
      card.addView(
        Button(context, null, 0).apply {
          text = action.label
          look(s.labelSize, s.labelSize * 1.3f, action.foreground, strong = true)
          gravity = Gravity.CENTER
          minHeight = dp(48)
          setPadding(dp(20), dp(10), dp(20), dp(10))
          background = pill(action, dp(24).toFloat(), dp(1))
          isClickable = true
          isFocusable = true
          if (last) tag = FIRST_FOCUS
          setOnClickListener { action.onClick() }
        },
        LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(if (i == 0) 20 else 8) },
      )
    }
    return card
  }

  private fun pill(action: Action, radius: Float, stroke: Int): Drawable {
    fun shape(color: Int) = GradientDrawable().apply {
      setColor(color)
      cornerRadius = radius
    }
    val base = shape(action.background).apply { action.outline?.let { setStroke(stroke, it) } }
    val press = Color.argb(48, Color.red(action.foreground), Color.green(action.foreground), Color.blue(action.foreground))
    return RippleDrawable(ColorStateList.valueOf(press), base, shape(Color.WHITE))
  }
}
