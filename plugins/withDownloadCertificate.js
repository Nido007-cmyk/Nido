// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

/**
 * withDownloadCertificate.js: las descargas de NIDO en Android 7.0.
 *
 * Los modelos y paquetes salen de las releases de GitHub, y GitHub sirve
 * esos ficheros con certificados de Let's Encrypt, que cuelgan de la raíz
 * «ISRG Root X1». Android la trae desde la 7.1.1. En Android 7.0 no está,
 * así que el teléfono corta la conexión («Trust anchor for certification
 * path not found») y NIDO no pasa del primer arranque: baja el modelo y se
 * queda sin el de búsqueda. Visto en un Android 7.0 emulado, 29-dic-2026.
 *
 * Este plugin añade esa raíz, y ninguna más, a las del sistema. No quita
 * comprobaciones: el certificado se valida entero, y además cada fichero
 * se compara con la huella del catálogo firmado.
 *
 * Con un fichero de red propio, Android deja de mirar
 * `usesCleartextTraffic`. Las compilaciones de desarrollo hablan con Metro
 * por http, así que llevan su propia copia que lo permite; la de release
 * no permite nada sin cifrar, como hasta ahora.
 */
const { withAndroidManifest, withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

/** ISRG Root X1, la raíz pública de Let's Encrypt. Caduca el 4-jun-2035. */
const ISRG_ROOT_X1 = `-----BEGIN CERTIFICATE-----
MIIFazCCA1OgAwIBAgIRAIIQz7DSQONZRGPgu2OCiwAwDQYJKoZIhvcNAQELBQAwTzELMAkG
A1UEBhMCVVMxKTAnBgNVBAoTIEludGVybmV0IFNlY3VyaXR5IFJlc2VhcmNoIEdyb3VwMRUw
EwYDVQQDEwxJU1JHIFJvb3QgWDEwHhcNMTUwNjA0MTEwNDM4WhcNMzUwNjA0MTEwNDM4WjBP
MQswCQYDVQQGEwJVUzEpMCcGA1UEChMgSW50ZXJuZXQgU2VjdXJpdHkgUmVzZWFyY2ggR3Jv
dXAxFTATBgNVBAMTDElTUkcgUm9vdCBYMTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoC
ggIBAK3oJHP0FDfzm54rVygch77ct984kIxuPOZXoHj3dcKi/vVqbvYATyjb3miGbESTtrFj
/RQSa78f0uoxmyF+0TM8ukj13Xnfs7j/EvEhmkvBioZxaUpmZmyPfjxwv60pIgbz5MDmgK7i
S4+3mX6UA5/TR5d8mUgjU+g4rk8Kb4Mu0UlXjIB0ttov0DiNewNwIRt18jA8+o+u3dpjq+sW
T8KOEUt+zwvo/7V3LvSye0rgTBIlDHCNAymg4VMk7BPZ7hm/ELNKjD+Jo2FR3qyHB5T0Y3Hs
LuJvW5iB4YlcNHlsdu87kGJ55tukmi8mxdAQ4Q7e2RCOFvu396j3x+UCB5iPNgiV5+I3lg02
dZ77DnKxHZu8A/lJBdiB3QW0KtZB6awBdpUKD9jf1b0SHzUvKBds0pjBqAlkd25HN7rOrFle
aJ1/ctaJxQZBKT5ZPt0m9STJEadao0xAH0ahmbWnOlFuhjuefXKnEgV4We0+UXgVCwOPjdAv
BbI+e0ocS3MFEvzG6uBQE3xDk3SzynTnjh8BCNAw1FtxNrQHusEwMFxIt4I7mKZ9YIqioymC
zLq9gwQbooMDQaHWBfEbwrbwqHyGO0aoSCqI3Haadr8faqU9GY/rOPNk3sgrDQoo//fb4hVC
1CLQJ13hef4Y53CIrU7m2Ys6xt0nUW7/vGT1M0NPAgMBAAGjQjBAMA4GA1UdDwEB/wQEAwIB
BjAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQWBBR5tFnme7bl5AFzgAiIyBpY9umbbjANBgkq
hkiG9w0BAQsFAAOCAgEAVR9YqbyyqFDQDLHYGmkgJykIrGF1XIpu+ILlaS/V9lZLubhzEFnT
IZd+50xx+7LSYK05qAvqFyFWhfFQDlnrzuBZ6brJFe+GnY+EgPbk6ZGQ3BebYhtF8GaV0nxv
wuo77x/Py9auJ/GpsMiu/X1+mvoiBOv/2X/qkSsisRcOj/KKNFtY2PwByVS5uCbMiogziUwt
hDyC3+6WVwW6LLv3xLfHTjuCvjHIInNzktHCgKQ5ORAzI4JMPJ+GslWYHb4phowim57iaztX
OoJwTdwJx4nLCgdNbOhdjsnvzqvHu7UrTkXWStAmzOVyyghqpZXjFaH3pO3JLF+l+/+sKAIu
vtd7u+Nxe5AW0wdeRlN8NwdCjNPElpzVmbUq4JUagEiuTDkHzsxHpFKVK7q4+63SM1N95R1N
bdWhscdCb+ZAJzVcoyi3B43njTOQ5yOf+1CceWxG1bQVs5ZufpsMljq4Ui0/1lvh+wjChP4k
qKOJ2qxq4RgqsahDYVvTH9w7jXbyLeiNdd8XM2w9U/t7y0Ff/9yi0GE44Za4rF2LN9d11TPA
mRGunUHBcnWEvgJBQl9nJEiU0Zsnvgc/ubhPgXRR4Xq37Z0j4r7g1SgEEzwxA57demyPxgcY
xn/eR44/KJ4EBs+lVDR3veyJm+kXQ99b21/+jh5Xos1AnX5iItreGCc=
-----END CERTIFICATE-----
`;

function networkXml(cleartext) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generado por plugins/withDownloadCertificate.js -->
<network-security-config>
  <base-config cleartextTrafficPermitted="${cleartext}">
    <trust-anchors>
      <certificates src="system"/>
      <certificates src="@raw/isrg_root_x1"/>
    </trust-anchors>
  </base-config>
</network-security-config>
`;
}

/** Los ficheros que hacen falta, por su ruta dentro de android/app/src. */
const FILES = {
  "main/res/raw/isrg_root_x1.pem": ISRG_ROOT_X1,
  "main/res/xml/network_security_config.xml": networkXml(false),
  "debug/res/xml/network_security_config.xml": networkXml(true),
  "debugOptimized/res/xml/network_security_config.xml": networkXml(true),
};

function setNetworkConfig(manifest) {
  const app = manifest.manifest.application?.[0];
  if (!app?.$) throw new Error("withDownloadCertificate: no encuentro <application> en el manifiesto");
  app.$["android:networkSecurityConfig"] = "@xml/network_security_config";
  return manifest;
}

module.exports = function withDownloadCertificate(config) {
  config = withDangerousMod(config, [
    "android",
    (config) => {
      for (const [name, text] of Object.entries(FILES)) {
        const file = path.join(config.modRequest.platformProjectRoot, "app", "src", name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
      }
      return config;
    },
  ]);
  return withAndroidManifest(config, (config) => {
    config.modResults = setNetworkConfig(config.modResults);
    return config;
  });
};
module.exports.FILES = FILES;
module.exports.ISRG_ROOT_X1 = ISRG_ROOT_X1;
module.exports.setNetworkConfig = setNetworkConfig;
