/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidogeo

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/**
 * JVM battery of the offline map's GPS and compass core
 * (NidoGeoCore.kt), run by scripts/check-native-cores.mjs. It checks
 * the heading taken from the rotation matrix (phone flat and upright,
 * every quarter), the fold of angles, the event throttle, the fix
 * filter and the age of a last-known fix. What depends on the phone
 * (LocationManager, the sensors, GeomagneticField) is not tested here.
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

private fun near(a: Double, b: Double, tol: Double = 1e-6) = abs(a - b) <= tol

/**
 * Rotation matrix (device -> East/North/Up, row-major) of a phone
 * lying flat, screen up, with its top edge pointing to `headingDeg`.
 */
private fun flat(headingDeg: Double): FloatArray {
  val h = Math.toRadians(headingDeg)
  // Device X (right edge) and Y (top edge) in world coordinates.
  val xE = cos(h); val xN = -sin(h)
  val yE = sin(h); val yN = cos(h)
  return floatArrayOf(
    xE.toFloat(), yE.toFloat(), 0f,
    xN.toFloat(), yN.toFloat(), 0f,
    0f, 0f, 1f,
  )
}

/**
 * A phone held upright in portrait (top edge up, screen facing the
 * person) whose back camera points to `headingDeg`.
 */
private fun upright(headingDeg: Double): FloatArray {
  val h = Math.toRadians(headingDeg)
  // Device X (right edge): horizontal, 90 degrees clockwise of the camera.
  val xE = cos(h); val xN = -sin(h)
  // Device Y (top edge): straight up. Device Z (out of the screen,
  // towards the person): opposite of where the camera points.
  val zE = -sin(h); val zN = -cos(h)
  return floatArrayOf(
    xE.toFloat(), 0f, zE.toFloat(),
    xN.toFloat(), 0f, zN.toFloat(),
    0f, 1f, 0f,
  )
}

fun main() {
  val C = NidoGeoCore

  // The fold of angles.
  check("0 stays 0", C.normalizeDeg(0.0) == 0.0)
  check("360 folds to 0", C.normalizeDeg(360.0) == 0.0)
  check("-90 folds to 270", near(C.normalizeDeg(-90.0), 270.0))
  check("725 folds to 5", near(C.normalizeDeg(725.0), 5.0))
  check("-0.0 folds to +0.0", 1.0 / C.normalizeDeg(-0.0) > 0)
  check("NaN stays NaN", C.normalizeDeg(Double.NaN).isNaN())
  check("distance 350 to 10 is 20", near(C.angularDistanceDeg(350.0, 10.0), 20.0))
  check("distance 10 to 190 is 180", near(C.angularDistanceDeg(10.0, 190.0), 180.0))

  // Heading from the rotation matrix: flat and upright, every quarter and between.
  for (h in listOf(0.0, 45.0, 90.0, 135.0, 180.0, 225.0, 270.0, 315.0, 12.5)) {
    check("flat phone pointing to $h reads $h", C.angularDistanceDeg(C.headingFromRotationMatrix(flat(h)), h) < 1e-3)
    check("upright phone pointing to $h reads $h", C.angularDistanceDeg(C.headingFromRotationMatrix(upright(h)), h) < 1e-3)
  }
  // M-7: on a tablet that Android 16 shows in landscape, lying flat, the
  // heading is the one of the screen's top edge.
  for (h in listOf(0.0, 45.0, 90.0, 200.0)) {
    check("flat, screen turned 90, device top to $h reads ${h - 90}",
      C.angularDistanceDeg(C.headingFromRotationMatrix(flat(h), 1), C.normalizeDeg(h - 90.0)) < 1e-3)
    check("flat, screen turned 180, device top to $h reads ${h + 180}",
      C.angularDistanceDeg(C.headingFromRotationMatrix(flat(h), 2), C.normalizeDeg(h + 180.0)) < 1e-3)
    check("flat, screen turned 270, device top to $h reads ${h + 90}",
      C.angularDistanceDeg(C.headingFromRotationMatrix(flat(h), 3), C.normalizeDeg(h + 90.0)) < 1e-3)
    check("rotation 0 is the old behaviour at $h",
      C.headingFromRotationMatrix(flat(h), 0) == C.headingFromRotationMatrix(flat(h)))
  }
  check("a matrix of 8 values is NaN", C.headingFromRotationMatrix(FloatArray(8)).isNaN())
  check("a matrix with NaN is NaN", C.headingFromRotationMatrix(FloatArray(9) { Float.NaN }).isNaN())
  check("an all-zero matrix is NaN", C.headingFromRotationMatrix(FloatArray(9)).isNaN())

  // True heading = magnetic + declination (east positive).
  check("magnetic 350 with +15 declination is true 5", near(C.trueHeading(350.0, 15.0), 5.0))
  check("magnetic 5 with -10 declination is true 355", near(C.trueHeading(5.0, -10.0), 355.0))

  // Event throttle.
  check("the first heading is always sent", C.shouldEmitHeading(Double.NaN, 0L, 10.0, 1L))
  check("a NaN heading is never sent", !C.shouldEmitHeading(10.0, 0L, Double.NaN, 1_000L))
  check("too soon is not sent", !C.shouldEmitHeading(10.0, 1_000L, 40.0, 1_020L))
  check("a tiny change is not sent", !C.shouldEmitHeading(10.0, 0L, 10.2, 1_000L))
  check("a real change, late enough, is sent", C.shouldEmitHeading(10.0, 0L, 11.0, 1_000L))
  check("a change across north counts as small", !C.shouldEmitHeading(359.9, 0L, 0.1, 1_000L))

  // Sensor accuracy names.
  check("0 is unreliable", C.accuracyName(0) == "unreliable")
  check("3 is high", C.accuracyName(3) == "high")
  check("-1 is unknown", C.accuracyName(-1) == "unknown")

  // B-7: each sensor's accuracy apart; the magnetometer's says "calibrate me".
  check("the magnetometer wins over the rotation vector", C.headingAccuracy(0, 3, 3) == 0)
  check("a later rotation-vector report does not hide a calibrate request", C.headingAccuracy(1, 3, 2) == 1)
  check("without the magnetometer, the rotation vector's", C.headingAccuracy(-1, 2, 3) == 2)
  check("without either, the event's own", C.headingAccuracy(-1, -1, 3) == 3)

  // Fix filter.
  check("Tucson with 8 m is usable", C.isUsableFix(32.2226, -110.9747, 8.0))
  check("(0, 0) is not usable", !C.isUsableFix(0.0, 0.0, 5.0))
  check("latitude 91 is not usable", !C.isUsableFix(91.0, 10.0, 5.0))
  check("longitude -181 is not usable", !C.isUsableFix(10.0, -181.0, 5.0))
  check("NaN accuracy is not usable", !C.isUsableFix(10.0, 10.0, Double.NaN))
  check("10 km accuracy is not usable", !C.isUsableFix(10.0, 10.0, 10_000.0))

  // Last-known fix age.
  check("a 1-minute-old fix is fresh", C.isFreshLastKnown(0L, 60_000L))
  check("a 3-minute-old fix is not fresh", !C.isFreshLastKnown(0L, 180_000L))
  check("a fix from the future is not fresh", !C.isFreshLastKnown(10_000L, 0L))

  if (failures == 0) println("check-geo-core: PASS ($checks comprobaciones)")
  else println("check-geo-core: FAIL ($failures de $checks)")
}
