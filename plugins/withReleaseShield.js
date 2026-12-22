// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

const { withAppBuildGradle } = require("@expo/config-plugins");

/**
 * Una compilación firmada con la llave de publicar no termina si al APK le
 * falta algo de lo que NIDO promete (un motor, un módulo, un pack): lo mira
 * scripts/check-release-apk.py en el APK ya firmado. Sin la llave no hace
 * nada: cualquiera puede compilar NIDO desde el código.
 *
 * Quien publica un fork con su propia llave pone su huella en
 * NIDO_RELEASE_SIGNER.
 */
const MARK = "// withReleaseShield";
const SHIELD = `
${MARK}: el APK firmado está completo, o la compilación falla
if (project.hasProperty('NIDO_UPLOAD_STORE_FILE')) {
    tasks.matching { it.name == 'assembleRelease' }.configureEach {
        doLast {
            def apk = layout.buildDirectory.file('outputs/apk/release/app-release.apk').get().asFile
            def check = new ProcessBuilder('python3', new File(rootDir.parentFile, 'scripts/check-release-apk.py').path, apk.path, '--signed')
            check.environment().put('ANDROID_HOME', android.sdkDirectory.path)
            def run = check.redirectErrorStream(true).start()
            run.inputStream.eachLine { println it }
            if (run.waitFor() != 0) throw new GradleException('Al APK firmado le falta algo de lo que NIDO promete: mira las líneas de arriba (scripts/apk-contents.json).')
        }
    }
}
`;

function withReleaseShield(config) {
  return withAppBuildGradle(config, (config) => {
    if (!config.modResults.contents.includes(MARK)) config.modResults.contents += SHIELD;
    return config;
  });
}

module.exports = withReleaseShield;
module.exports.SHIELD = SHIELD;
