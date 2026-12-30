// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

/**
 * with-bluetooth-never-for-location.js
 *
 * Marca BLUETOOTH_SCAN con android:usesPermissionFlags="neverForLocation".
 *
 * NIDO usa discovery Bluetooth clásico solo para encontrar otros NIDOs
 * cercanos; nunca deriva ubicación física de los resultados. Sin este flag,
 * Android 12+ puede exigir además el permiso de ubicación para escanear.
 * Con el flag, en API 31+ NO se pide ubicación (privacidad: la app no
 * quiere saber dónde estás, solo quién está cerca hablando NIDO).
 *
 * En API < 31 el discovery clásico sí exige ACCESS_FINE_LOCATION a nivel
 * de plataforma: el P2P lo pide solo ahí (NidoP2PManager.missingPermissions).
 *
 * Mapas sin red (2026-12-16): el permiso de ubicación ya no lleva tope de
 * versión, porque la pantalla del mapa lee el GPS del propio teléfono
 * (modules/nido-geo, solo satélites) en cualquier Android. Lo pide solo esa
 * pantalla, al abrirla, y la posición no sale del teléfono ni se guarda.
 * El Bluetooth sigue sin usar la ubicación: BLUETOOTH_SCAN conserva
 * neverForLocation.
 */
const { withAndroidManifest } = require("@expo/config-plugins");

const SCAN = "android.permission.BLUETOOTH_SCAN";
// «NIDO de mano en mano» (2026-12-29): crear una Wi-Fi local tampoco usa la ubicación.
const WIFI = "android.permission.NEARBY_WIFI_DEVICES";
// 0.1.47: los permisos Bluetooth antiguos solo hacen falta hasta Android 11
// (API 30); desde Android 12 los sustituyen SCAN/CONNECT/ADVERTISE.
const LEGACY_BT = new Set(["android.permission.BLUETOOTH", "android.permission.BLUETOOTH_ADMIN"]);

/**
 * Transformación pura del manifiesto (testeable sin Expo).
 * - BLUETOOTH_SCAN → neverForLocation (API 31+).
 * - BLUETOOTH y BLUETOOTH_ADMIN → maxSdkVersion="30" (0.1.47). No se pisa
 *   un maxSdkVersion ya fijado si es menor.
 * - La ubicación no se toca: desde los mapas sin red la usa el GPS en todas
 *   las versiones (antes iba con tope 30, auditoría 2026-10-10, L7).
 */
function applyBluetoothLocationFlags(manifest) {
  const perms = manifest["uses-permission"] || [];
  for (const p of perms) {
    if (!p || !p.$) continue;
    const name = p.$["android:name"];
    if (name === SCAN || name === WIFI) {
      p.$["android:usesPermissionFlags"] = "neverForLocation";
    } else if (LEGACY_BT.has(name)) {
      const current = Number(p.$["android:maxSdkVersion"]);
      if (!Number.isInteger(current) || current > 30) {
        p.$["android:maxSdkVersion"] = "30";
      }
    }
  }
  return manifest;
}

function withBluetoothNeverForLocation(config) {
  return withAndroidManifest(config, (config) => {
    applyBluetoothLocationFlags(config.modResults.manifest);
    return config;
  });
}

module.exports = withBluetoothNeverForLocation;
module.exports.applyBluetoothLocationFlags = applyBluetoothLocationFlags;
