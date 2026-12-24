/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidogeo

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.GnssStatus
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * GPS position and compass heading for NIDO's offline map.
 *
 * Offline by construction:
 * - Position comes ONLY from LocationManager.GPS_PROVIDER: the satellites,
 *   received by the phone's own chip. NETWORK_PROVIDER (which asks a
 *   Wi-Fi/cell location service, usually over the internet) and the
 *   fused provider of Google Play services are never used (decision D8:
 *   the NIDO APK has no Google libraries).
 * - Heading comes from the rotation vector sensor (or the accelerometer
 *   plus the magnetometer when the phone has no rotation vector), and
 *   the declination from android.hardware.GeomagneticField, the World
 *   Magnetic Model that ships inside Android. No lookup, no download.
 * - Nothing is stored or sent: each reading goes to JS as an event and is
 *   dropped. The JS side keeps the latest one in memory while the map
 *   screen is open.
 *
 * The runtime permission (ACCESS_FINE_LOCATION) is asked by JS
 * (PermissionsAndroid) when the person opens the map and taps to locate
 * themselves; every entry point here re-checks it and fails soft.
 */
class NidoGeoModule : Module() {
  private companion object {
    const val TAG = "NidoGeo"
    const val EVENT_LOCATION = "onLocation"
    const val EVENT_GPS_STATUS = "onGpsStatus"
    const val EVENT_HEADING = "onHeading"
  }

  private val mainHandler = Handler(Looper.getMainLooper())

  private var locationListener: LocationListener? = null
  private var gnssCallback: Any? = null // GnssStatus.Callback (API 24+)

  private var sensorListener: SensorEventListener? = null
  private val rotation = FloatArray(9)
  private val gravity = FloatArray(3)
  private val geomagnetic = FloatArray(3)
  private var haveGravity = false
  private var haveGeomagnetic = false
  private var lastHeading = Double.NaN
  private var lastHeadingAt = 0L
  // B-7: the accuracy each sensor reported, kept apart (see headingAccuracy).
  private var magnetAccuracy = -1
  private var rotationAccuracy = -1

  private val context: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("NidoGeo")

    Events(EVENT_LOCATION, EVENT_GPS_STATUS, EVENT_HEADING)

    OnDestroy {
      stopLocationUpdates()
      stopHeadingUpdates()
    }

    /** The phone has a GPS receiver at all. */
    Function("hasGps") {
      val ctx = context ?: return@Function false
      ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS)
    }

    /** The GPS is switched on in Android's location settings. */
    Function("isGpsEnabled") {
      val lm = locationManager() ?: return@Function false
      try {
        lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
      } catch (e: Exception) {
        false
      }
    }

    /** "precise", "approximate" or "none": what the person granted. */
    Function("locationPermission") {
      permissionLevel()
    }

    /** The phone has the sensors the compass needs. */
    Function("hasCompass") {
      val sm = sensorManager() ?: return@Function false
      sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) != null ||
        (sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null &&
          sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD) != null)
    }

    /**
     * Declination (degrees, east positive) at a point and time, from the
     * World Magnetic Model inside Android. NaN when the inputs are not a
     * point on Earth.
     */
    Function("declination") { latDeg: Double, lonDeg: Double, altitudeM: Double, timeMs: Double ->
      if (!NidoGeoCore.isUsableFix(latDeg, lonDeg, 0.0)) return@Function Double.NaN
      val alt = if (altitudeM.isNaN()) 0f else altitudeM.toFloat()
      try {
        GeomagneticField(latDeg.toFloat(), lonDeg.toFloat(), alt, timeMs.toLong()).declination.toDouble()
      } catch (e: Exception) {
        Double.NaN
      }
    }

    /**
     * Starts GPS updates. Returns "started", "no-permission",
     * "approximate-only", "no-gps" or "error". Calling it again while
     * running is a no-op that returns "started".
     */
    Function("startLocation") { minIntervalMs: Int ->
      startLocationUpdates(minIntervalMs.coerceIn(500, 60_000))
    }

    Function("stopLocation") {
      stopLocationUpdates()
      true
    }

    /** Starts the compass. Returns "started", "no-sensor" or "error". */
    Function("startHeading") {
      startHeadingUpdates()
    }

    Function("stopHeading") {
      stopHeadingUpdates()
      true
    }

    /** Opens Android's own location settings, so the person can switch the GPS on. */
    Function("openLocationSettings") {
      val ctx = context ?: return@Function false
      try {
        val intent = Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(intent)
        true
      } catch (e: Exception) {
        false
      }
    }
  }

  // ------------------------------------------------------------------ GPS

  private fun locationManager(): LocationManager? =
    context?.getSystemService(Context.LOCATION_SERVICE) as? LocationManager

  private fun sensorManager(): SensorManager? =
    context?.getSystemService(Context.SENSOR_SERVICE) as? SensorManager

  private fun permissionLevel(): String {
    val ctx = context ?: return "none"
    val fine = ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
    if (fine) return "precise"
    val coarse = ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    return if (coarse) "approximate" else "none"
  }

  private fun startLocationUpdates(minIntervalMs: Int): String {
    if (locationListener != null) return "started"
    val ctx = context ?: return "error"
    if (!ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS)) return "no-gps"
    when (permissionLevel()) {
      "none" -> return "no-permission"
      // The GPS provider needs the precise permission; an "approximate"
      // grant can only reach NETWORK_PROVIDER, which NIDO never uses.
      "approximate" -> return "approximate-only"
    }
    val lm = locationManager() ?: return "error"
    val listener = object : LocationListener {
      override fun onLocationChanged(location: Location) {
        emitLocation(location, live = true)
      }

      // Before Android 11 these three are abstract in the platform's
      // LocationListener: without them the phone throws
      // AbstractMethodError on the first status change.
      @Deprecated("Deprecated in Android 10, still called before it")
      override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit

      override fun onProviderEnabled(provider: String) {
        emitGpsStatus(enabled = true, used = -1, visible = -1)
      }

      override fun onProviderDisabled(provider: String) {
        emitGpsStatus(enabled = false, used = 0, visible = 0)
      }
    }
    return try {
      lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, minIntervalMs.toLong(), 0f, listener, Looper.getMainLooper())
      locationListener = listener
      registerGnssStatus(lm)
      // A recent fix from the GPS itself (never from another provider)
      // so the dot shows before the first live one, marked as not live.
      try {
        lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)?.let { last ->
          if (NidoGeoCore.isFreshLastKnown(last.time, System.currentTimeMillis())) emitLocation(last, live = false)
        }
      } catch (e: SecurityException) {
        // permission withdrawn between the check and here: the live updates will fail soft too
      }
      val enabled = try { lm.isProviderEnabled(LocationManager.GPS_PROVIDER) } catch (e: Exception) { false }
      emitGpsStatus(enabled = enabled, used = -1, visible = -1)
      "started"
    } catch (e: SecurityException) {
      Log.w(TAG, "startLocation: permission refused by the system")
      locationListener = null
      "no-permission"
    } catch (e: Exception) {
      Log.w(TAG, "startLocation failed: ${e.javaClass.simpleName}")
      locationListener = null
      "error"
    }
  }

  private fun registerGnssStatus(lm: LocationManager) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return
    val cb = object : GnssStatus.Callback() {
      override fun onSatelliteStatusChanged(status: GnssStatus) {
        var used = 0
        for (i in 0 until status.satelliteCount) if (status.usedInFix(i)) used++
        emitGpsStatus(enabled = true, used = used, visible = status.satelliteCount)
      }
    }
    try {
      lm.registerGnssStatusCallback(cb, mainHandler)
      gnssCallback = cb
    } catch (e: SecurityException) {
      gnssCallback = null
    } catch (e: Exception) {
      gnssCallback = null
    }
  }

  private fun stopLocationUpdates() {
    val lm = locationManager()
    locationListener?.let { l ->
      try {
        lm?.removeUpdates(l)
      } catch (e: Exception) {
        Log.w(TAG, "removeUpdates failed: ${e.javaClass.simpleName}")
      }
    }
    locationListener = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      (gnssCallback as? GnssStatus.Callback)?.let { cb ->
        try {
          lm?.unregisterGnssStatusCallback(cb)
        } catch (e: Exception) {
          Log.w(TAG, "unregisterGnssStatusCallback failed: ${e.javaClass.simpleName}")
        }
      }
    }
    gnssCallback = null
  }

  private fun emitLocation(location: Location, live: Boolean) {
    val accuracy = if (location.hasAccuracy()) location.accuracy.toDouble() else Double.NaN
    if (!NidoGeoCore.isUsableFix(location.latitude, location.longitude, accuracy)) return
    val payload = mutableMapOf<String, Any>(
      "latitude" to location.latitude,
      "longitude" to location.longitude,
      "accuracyM" to accuracy,
      "timeMs" to location.time.toDouble(),
      "live" to live,
    )
    if (location.hasAltitude()) payload["ellipsoidAltitudeM"] = location.altitude
    if (Build.VERSION.SDK_INT >= 34 && location.hasMslAltitude()) payload["mslAltitudeM"] = location.mslAltitudeMeters
    if (location.hasSpeed()) payload["speedMps"] = location.speed.toDouble()
    if (location.hasBearing()) payload["courseDeg"] = location.bearing.toDouble()
    sendEvent(EVENT_LOCATION, payload)
  }

  private fun emitGpsStatus(enabled: Boolean, used: Int, visible: Int) {
    sendEvent(
      EVENT_GPS_STATUS,
      mapOf("enabled" to enabled, "satellitesUsed" to used, "satellitesVisible" to visible),
    )
  }

  // -------------------------------------------------------------- compass

  private fun startHeadingUpdates(): String {
    if (sensorListener != null) return "started"
    val sm = sensorManager() ?: return "error"
    val rotationSensor = sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
    val accel = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    val magnet = sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
    if (rotationSensor == null && (accel == null || magnet == null)) return "no-sensor"
    lastHeading = Double.NaN
    lastHeadingAt = 0L
    haveGravity = false
    haveGeomagnetic = false
    // M-2 (caza de errores de la casa, 2026-12-16): la precisión también
    // se reinicia: sin esto, la primera lectura de una sesión nueva
    // anunciaba la precisión (buena o mala) de la sesión anterior.
    magnetAccuracy = -1
    rotationAccuracy = -1
    val listener = object : SensorEventListener {
      override fun onSensorChanged(event: SensorEvent) {
        when (event.sensor.type) {
          Sensor.TYPE_ROTATION_VECTOR -> {
            try {
              SensorManager.getRotationMatrixFromVector(rotation, event.values)
            } catch (e: IllegalArgumentException) {
              // Some phones report 5 values where older Android expects 4.
              SensorManager.getRotationMatrixFromVector(rotation, event.values.copyOf(4))
            }
            onRotation(event.accuracy)
          }
          Sensor.TYPE_ACCELEROMETER -> {
            System.arraycopy(event.values, 0, gravity, 0, 3)
            haveGravity = true
          }
          Sensor.TYPE_MAGNETIC_FIELD -> {
            System.arraycopy(event.values, 0, geomagnetic, 0, 3)
            haveGeomagnetic = true
            if (rotationSensor == null && haveGravity &&
              SensorManager.getRotationMatrix(rotation, null, gravity, geomagnetic)
            ) {
              onRotation(event.accuracy)
            }
          }
        }
      }

      override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) {
        // The magnetometer's accuracy is what says "calibrate me"; the
        // rotation vector's is kept apart, for phones whose magnetometer
        // never reports (B-7).
        when (sensor.type) {
          Sensor.TYPE_MAGNETIC_FIELD -> magnetAccuracy = accuracy
          Sensor.TYPE_ROTATION_VECTOR -> rotationAccuracy = accuracy
        }
      }
    }
    return try {
      val delay = SensorManager.SENSOR_DELAY_UI
      if (rotationSensor != null) {
        sm.registerListener(listener, rotationSensor, delay, mainHandler)
        // The magnetometer too, only for its accuracy (calibration) reports.
        magnet?.let { sm.registerListener(listener, it, SensorManager.SENSOR_DELAY_NORMAL, mainHandler) }
      } else if (accel != null && magnet != null) {
        sm.registerListener(listener, accel, delay, mainHandler)
        sm.registerListener(listener, magnet, delay, mainHandler)
      }
      sensorListener = listener
      "started"
    } catch (e: Exception) {
      Log.w(TAG, "startHeading failed: ${e.javaClass.simpleName}")
      try { sm.unregisterListener(listener) } catch (e2: Exception) { Log.w(TAG, "unregister after failure: ${e2.javaClass.simpleName}") }
      sensorListener = null
      "error"
    }
  }

  private fun onRotation(eventAccuracy: Int) {
    val heading = NidoGeoCore.headingFromRotationMatrix(rotation, displayQuarterTurns())
    val now = System.currentTimeMillis()
    if (!NidoGeoCore.shouldEmitHeading(lastHeading, lastHeadingAt, heading, now)) return
    lastHeading = heading
    lastHeadingAt = now
    val accuracy = NidoGeoCore.headingAccuracy(magnetAccuracy, rotationAccuracy, eventAccuracy)
    sendEvent(
      EVENT_HEADING,
      mapOf("magneticDeg" to heading, "accuracy" to NidoGeoCore.accuracyName(accuracy)),
    )
  }

  /** Display rotation as quarter turns (0..3); 0 if it cannot be read. */
  @Suppress("DEPRECATION")
  private fun displayQuarterTurns(): Int =
    try {
      val ctx = appContext.currentActivity ?: appContext.reactContext
      val display = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        ctx?.display
      } else {
        (ctx?.getSystemService(Context.WINDOW_SERVICE) as? android.view.WindowManager)?.defaultDisplay
      }
      display?.rotation ?: 0
    } catch (e: Exception) {
      Log.w(TAG, "display rotation unreadable: ${e.javaClass.simpleName}")
      0
    }

  private fun stopHeadingUpdates() {
    val listener = sensorListener ?: return
    try {
      sensorManager()?.unregisterListener(listener)
    } catch (e: Exception) {
      Log.w(TAG, "unregisterListener failed: ${e.javaClass.simpleName}")
    }
    sensorListener = null
  }
}
