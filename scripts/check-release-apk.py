#!/usr/bin/env python3
"""El APK final, firmado, lleva todo lo que NIDO promete.

Un motor que falta no tumba la compilación: el APK sale, se instala y la
función falla en el teléfono de alguien (a BOAR 2.3.0 le pasó con su motor de
dibujo, #207 de su repo). Aquí se mira el fichero que se va a publicar, no el
código:

  - es NIDO, con la versión y el versionCode de app.json, y no es de depuración;
  - lo firma la llave de NIDO (--signed; huella en docs/SIGNING.md);
  - lleva cada librería nativa de scripts/apk-contents.json, y ninguna más: una
    que entre con una dependencia se apunta allí, con para qué sirve;
  - lleva cada módulo nativo de modules/ en su código;
  - lleva cada pack de guías, byte a byte el del catálogo firmado;
  - su JavaScript es bytecode de Hermes y dice esta versión, no una anterior.

    python3 scripts/check-release-apk.py app-release.apk --signed --github

Necesita aapt2 y apksigner (build-tools del SDK de Android).
"""
import argparse
import fnmatch
import glob
import hashlib
import json
import os
import re
import subprocess
import sys
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PACKAGE = "team.nido.app"
HERMES_MAGIC = bytes.fromhex("c61fbc03c103191f")


def read(*path):
    with open(os.path.join(ROOT, *path), encoding="utf-8") as f:
        return f.read()


def expected_signer():
    """La huella del certificado, de docs/SIGNING.md: un solo sitio que la dice. Quien publica un fork con su llave pone la suya."""
    if own := os.environ.get("NIDO_RELEASE_SIGNER"):
        return own.replace(":", "").lower()
    found = re.search(r"`((?:[0-9A-F]{2}:){31}[0-9A-F]{2})`", read("docs", "SIGNING.md"))
    if not found:
        raise SystemExit("docs/SIGNING.md no dice la huella del certificado")
    return found[1].replace(":", "").lower()


def native_modules():
    """Las clases de los módulos nativos propios, como las nombra el dex."""
    out = {}
    for config in sorted(glob.glob(os.path.join(ROOT, "modules", "*", "expo-module.config.json"))):
        with open(config, encoding="utf-8") as f:
            for name in (json.load(f).get("android") or {}).get("modules", []):
                out[f"L{name.replace('.', '/')};".encode()] = f"{os.path.basename(os.path.dirname(config))} ({name.rsplit('.', 1)[-1]})"
    return out


def catalog_packs():
    """Los packs que el plugin de Expo copia al APK, con el sha256 del catálogo firmado."""
    manifest = read("src", "models", "manifest.ts")
    out = {}
    for path in sorted(glob.glob(os.path.join(ROOT, "assets", "bundled-packs", "*.sqlite"))):
        name = os.path.basename(path)
        entry = re.search(rf'filename: "corpus/{re.escape(name)}",.*?sha256: "([0-9a-f]{{64}})"', manifest, re.S)
        out[name] = entry[1] if entry else None
    return out


def check_contents(names, read_entry, census):
    """Lo que se ve en el listado y en los bytes. `read_entry(nombre)` da el contenido."""
    bad = []
    prefix = f"lib/{census['abi']}/"
    libs = {n[len(prefix):] for n in names if n.startswith(prefix)}
    other = sorted({n.split("/")[1] for n in names if n.startswith("lib/")} - {census["abi"]})
    if other:
        bad.append(f"lleva librerías para {', '.join(other)}: se publica solo {census['abi']}")
    known = set()
    for use, patterns in census["libs"].items():
        for pattern in patterns:
            hits = {n for n in libs if fnmatch.fnmatchcase(n, pattern)}
            known |= hits
            if not hits:
                bad.append(f"{use}: falta {pattern}")
            for n in sorted(hits):
                if read_entry(prefix + n)[:4] != b"\x7fELF":
                    bad.append(f"{use}: {n} no es una librería")
    for n in sorted(libs - known):
        bad.append(f"librería nativa nueva sin apuntar en scripts/apk-contents.json: {n}")
    for use, files in census["assets"].items():
        for f in files:
            if f"assets/{f}" not in names:
                bad.append(f"{use}: falta {f}")
            elif not read_entry(f"assets/{f}"):
                bad.append(f"{use}: {f} está vacío")
    return bad


def check_modules(dex, modules):
    return [f"módulo nativo que no está en el código: {who}" for cls, who in modules.items() if cls not in dex]


def check_packs(names, read_entry, packs):
    bad = []
    for name, sha in packs.items():
        entry = f"assets/packs/{name}"
        if sha is None:
            bad.append(f"{name} viaja en el APK y no está en el catálogo firmado")
        elif entry not in names:
            bad.append(f"falta el pack {name}")
        elif hashlib.sha256(read_entry(entry)).hexdigest() != sha:
            bad.append(f"el pack {name} no es el del catálogo firmado")
    return bad


def check_bundle(bundle, version):
    if not bundle:
        return ["falta el JavaScript de la app (assets/index.android.bundle)"]
    if bundle[:8] != HERMES_MAGIC:
        return ["el JavaScript no es bytecode de Hermes: sería una compilación de desarrollo"]
    if version.encode() not in bundle and version.encode("utf-16-le") not in bundle:
        return [f"el JavaScript no dice {version}: es de otra compilación"]
    return []


def check_badging(badging, version, code):
    bad = []
    head = re.search(r"package: name='([^']*)' versionCode='([^']*)' versionName='([^']*)'", badging)
    got = head.groups() if head else ("", "", "")
    for what, have, want in (("el paquete", got[0], PACKAGE), ("el versionCode", got[1], str(code)), ("la versión", got[2], version)):
        if have != want:
            bad.append(f"{what} es «{have}» y tenía que ser «{want}»")
    if "application-debuggable" in badging:
        bad.append("es una compilación de depuración")
    if "testOnly='-1'" in badging:
        bad.append("está marcado como solo para pruebas")
    return bad


def check_signer(report, want):
    signers = re.findall(r"certificate SHA-256 digest: ([0-9a-f]{64})", report)
    if not signers:
        return ["no está firmado, o la firma no vale"]
    return [f"lo firma {s}, que no es la llave de NIDO ({want})" for s in sorted(set(signers)) if s != want]


def tool(name):
    sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT") or ""
    number = lambda p: [int(x) for x in re.findall(r"\d+", os.path.basename(os.path.dirname(p)))]
    found = sorted(glob.glob(os.path.join(sdk, "build-tools", "*", name)), key=number)
    if not found:
        raise SystemExit(f"no encuentro {name}: hace falta ANDROID_HOME con build-tools")
    return found[-1]


def main():
    args = argparse.ArgumentParser(description="Comprueba el APK final antes de publicarlo.")
    args.add_argument("apk")
    args.add_argument("--signed", action="store_true", help="exige la firma de NIDO")
    args.add_argument("--github", action="store_true", help="anotaciones de GitHub Actions")
    a = args.parse_args()
    app = json.loads(read("app.json"))["expo"]
    census = json.loads(read("scripts", "apk-contents.json"))
    bad = []
    with zipfile.ZipFile(a.apk) as z:
        names = set(z.namelist())
        bad += check_contents(names, z.read, census)
        bad += check_modules(b"".join(z.read(n) for n in sorted(names) if re.fullmatch(r"classes\d*\.dex", n)), native_modules())
        bad += check_packs(names, z.read, catalog_packs())
        bundle = "assets/index.android.bundle"
        bad += check_bundle(z.read(bundle) if bundle in names else b"", app["version"])
    badging = subprocess.run([tool("aapt2"), "dump", "badging", a.apk], capture_output=True, text=True, check=True).stdout
    bad += check_badging(badging, app["version"], app["android"]["versionCode"])
    if a.signed:
        report = subprocess.run([tool("apksigner"), "verify", "--print-certs", a.apk], capture_output=True, text=True)
        bad += check_signer(report.stdout if report.returncode == 0 else "", expected_signer())
    for b in bad:
        print(f"::error title=APK incompleto::{b}" if a.github else f"MAL: {b}")
    if bad:
        return 1
    libs = sum(1 for n in names if n.startswith("lib/"))
    text = f"NIDO {app['version']} ({app['android']['versionCode']}): {libs} librerías, {len(native_modules())} módulos propios y {len(catalog_packs())} packs" + (", con la firma de NIDO" if a.signed else "")
    print(f"::notice title=APK completo::{text}" if a.github else f"bien: {text}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
