/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidogeo

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.hypot

/**
 * Pure logic of the offline map's GPS and compass, with no Android
 * import, so the JVM battery (jvm-check/NidoGeoCoreCheck.kt, run by
 * scripts/check-native-cores.mjs) exercises exactly what the phone runs.
 *
 * What depends on the phone (LocationManager, SensorManager,
 * GeomagneticField) lives in NidoGeoModule.kt and is not tested here.
 */
object NidoGeoCore {
  /** A fix this old (or older) is not offered as "where you are now". */
  const val MAX_LAST_KNOWN_AGE_MS = 120_000L

  /** Coarser than this is not a position worth drawing as a dot. */
  const val MAX_ACCURACY_M = 5_000.0

  /** A heading change smaller than this is not worth a JS event. */
  const val MIN_HEADING_STEP_DEG = 0.5

  /** At most one heading event per this many milliseconds (about 20 per second). */
  const val MIN_HEADING_INTERVAL_MS = 50L

  /** Folds any angle in degrees into [0, 360). */
  fun normalizeDeg(deg: Double): Double {
    if (deg.isNaN() || deg.isInfinite()) return Double.NaN
    val r = deg % 360.0
    val n = if (r < 0) r + 360.0 else r
    // Values that round to 360 fold to 0; "+ 0.0" turns -0.0 into 0.0.
    return if (n >= 360.0) 0.0 else n + 0.0
  }

  /** Smallest absolute difference between two headings, in degrees (0..180). */
  fun angularDistanceDeg(a: Double, b: Double): Double {
    val d = abs(normalizeDeg(a) - normalizeDeg(b))
    return if (d > 180.0) 360.0 - d else d
  }

  /**
   * The compass heading (degrees clockwise from magnetic north) of the
   * direction the phone points, from the 3x3 rotation matrix that
   * SensorManager.getRotationMatrixFromVector returns (row-major,
   * device axes to the world's East, North, Up).
   *
   * The app is portrait-only, so "where the phone points" is the top
   * edge (device +Y) when the phone lies flat, and the back camera
   * (device -Z) when it is held upright. Each axis's horizontal shadow
   * is (R[1], R[4]) for +Y and (-R[2], -R[5]) for -Z; the one with the
   * longer shadow is used, so the heading never comes from an axis that
   * points almost straight up or down (where it is meaningless). For a
   * phone tilted between the two, both shadows point the same way.
   *
   * Returns NaN for a matrix that is not 9 finite numbers or when both
   * shadows vanish.
   *
   * `quarterTurns` is the display rotation (Surface.ROTATION_0..270 as
   * 0..3). The app asks for portrait, but Android 16 ignores that on
   * large screens for apps that target API 36 (NIDO does), so a tablet
   * can show NIDO in landscape. Then "where the phone points" lying flat
   * is the top edge of the SCREEN, not of the device: device -X at 90,
   * -Y at 180, +X at 270 (the same axes remapCoordinateSystem uses). The
   * back camera does not turn with the screen. (Read-only audit,
   * 2026-12-16, M-7.)
   */
  fun headingFromRotationMatrix(r: FloatArray, quarterTurns: Int = 0): Double {
    if (r.size != 9 || r.any { it.isNaN() || it.isInfinite() }) return Double.NaN
    val (ux, uy) = when (((quarterTurns % 4) + 4) % 4) {
      1 -> -1.0 to 0.0
      2 -> 0.0 to -1.0
      3 -> 1.0 to 0.0
      else -> 0.0 to 1.0
    }
    val yEast = r[0] * ux + r[1] * uy
    val yNorth = r[3] * ux + r[4] * uy
    val zEast = -r[2].toDouble()
    val zNorth = -r[5].toDouble()
    val yLen = hypot(yEast, yNorth)
    val zLen = hypot(zEast, zNorth)
    if (yLen < 1e-6 && zLen < 1e-6) return Double.NaN
    val rad = if (yLen >= zLen) atan2(yEast, yNorth) else atan2(zEast, zNorth)
    return normalizeDeg(Math.toDegrees(rad))
  }

  /** Magnetic heading plus the local declination (east positive) = true heading. */
  fun trueHeading(magneticDeg: Double, declinationDeg: Double): Double =
    normalizeDeg(magneticDeg + declinationDeg)

  /** Whether a new heading differs enough, and late enough, to send it to JS. */
  fun shouldEmitHeading(lastDeg: Double, lastAtMs: Long, nextDeg: Double, nowMs: Long): Boolean {
    if (nextDeg.isNaN()) return false
    if (lastDeg.isNaN()) return true
    if (nowMs - lastAtMs < MIN_HEADING_INTERVAL_MS) return false
    return angularDistanceDeg(lastDeg, nextDeg) >= MIN_HEADING_STEP_DEG
  }

  /**
   * SensorManager accuracy (0 unreliable, 1 low, 2 medium, 3 high) as
   * the word the JS side understands. Anything else is "unknown".
   */
  fun accuracyName(sensorAccuracy: Int): String =
    when (sensorAccuracy) {
      0 -> "unreliable"
      1 -> "low"
      2 -> "medium"
      3 -> "high"
      else -> "unknown"
    }

  /**
   * B-7: which sensor's accuracy a heading reports. The magnetometer's is
   * what says "calibrate me", so it wins once it has reported; before
   * that, the rotation vector's; before either, the event's own. Each
   * sensor keeps its own value: one shared slot took whichever reported
   * last, and the calibrate notice flickered between the two.
   */
  fun headingAccuracy(magnetAccuracy: Int, rotationAccuracy: Int, eventAccuracy: Int): Int =
    when {
      magnetAccuracy >= 0 -> magnetAccuracy
      rotationAccuracy >= 0 -> rotationAccuracy
      else -> eventAccuracy
    }

  /** Whether a position from the GPS is a real point on Earth worth showing. */
  fun isUsableFix(latDeg: Double, lonDeg: Double, accuracyM: Double): Boolean {
    if (latDeg.isNaN() || lonDeg.isNaN() || accuracyM.isNaN()) return false
    if (latDeg < -90.0 || latDeg > 90.0) return false
    if (lonDeg < -180.0 || lonDeg > 180.0) return false
    // (0, 0) is the classic "no data" a broken chip reports.
    if (latDeg == 0.0 && lonDeg == 0.0) return false
    return accuracyM >= 0.0 && accuracyM <= MAX_ACCURACY_M
  }

  /** Whether a last-known fix is recent enough to show before the first live one. */
  fun isFreshLastKnown(fixTimeMs: Long, nowMs: Long): Boolean {
    val age = nowMs - fixTimeMs
    return age in 0..MAX_LAST_KNOWN_AGE_MS
  }
}
