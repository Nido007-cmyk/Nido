#!/usr/bin/env python3
"""check-permission-census.py — censo permanente de permisos del manifiesto.

El manifiesto fusionado es la unión de lo que declaran app.json, los
módulos propios y las librerías: un permiso puede entrar en silencio
con cualquier dependencia nueva, y cada permiso es superficie de
privacidad y de revisión (en GitHub hoy, en Play el día que se decida).
Por eso el censo no es un informe: es una puerta. Cada permiso del
manifiesto fusionado de ESTA compilación tiene que constar en
scripts/permissions-census.json con su justificación en una línea y su
origen; un permiso nuevo sin línea tumba la build, y una línea cuyo
permiso ya no está también (el censo tiene que describir el binario
real, no el de la temporada pasada).

Uso (en CI, tras compilar, como el resumen de manifiesto):
    aapt2 dump xmltree --file AndroidManifest.xml app-release.apk > manifest.txt
    python3 scripts/check-permission-census.py manifest.txt [--github]

Sale 1 nombrando cada permiso sin justificar y cada justificación
huérfana.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CENSUS_PATH = os.path.join(HERE, "permissions-census.json")
PERM_ELEMENTS = ("uses-permission", "uses-permission-sdk-23", "uses-permission-sdk-m")


def manifest_permissions(text):
    """Nombres de uses-permission del volcado xmltree de aapt2."""
    names = []
    current = None
    for raw in text.splitlines():
        m = re.match(r"^\s*E: ([\w-]+)", raw)
        if m:
            current = m.group(1)
            continue
        if current in PERM_ELEMENTS:
            a = re.search(r'android:name\(0x[0-9a-f]+\)="([^"]+)"', raw)
            if a:
                names.append(a.group(1))
                current = None
    return names


def main() -> int:
    args = [a for a in sys.argv[1:] if a != "--github"]
    github = "--github" in sys.argv[1:]
    if len(args) != 1:
        print("uso: check-permission-census.py [--github] <manifest.txt>")
        return 2
    with open(args[0], encoding="utf-8") as f:
        in_manifest = manifest_permissions(f.read())
    with open(CENSUS_PATH, encoding="utf-8") as f:
        census = {p["name"]: p for p in json.load(f)["permissions"]}

    violations = []
    for name in sorted(set(in_manifest)):
        entry = census.get(name)
        if entry is None:
            violations.append(
                f"{name}: está en el manifiesto fusionado y NO consta en "
                "scripts/permissions-census.json: un permiso nuevo exige su línea de justificación")
        else:
            line = f"{name} — {entry['justification']} [{entry['source']}]"
            print(line)
            if github:
                print(f"::notice title=Censo de permisos::{line}")
    for name in sorted(set(census) - set(in_manifest)):
        violations.append(
            f"{name}: consta en scripts/permissions-census.json pero ya no está en el "
            "manifiesto fusionado: censo desfasado, retira o corrige la línea")
    print(f"Censo de permisos: {len(set(in_manifest))} en el manifiesto, "
          f"{len(census)} justificados, {len(violations)} violaciones")
    for v in violations:
        print(f"VIOLACIÓN: {v}")
        if github:
            print(f"::error title=Censo de permisos::{v}")
    return 1 if violations else 0


if __name__ == "__main__":
    sys.exit(main())
