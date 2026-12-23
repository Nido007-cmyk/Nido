#!/usr/bin/env python3
"""check-16kb-alignment.py — puerta de alineación a páginas de 16 KB.

Desde el 1 de febrero de 2027 Google Play no dejará publicar
actualizaciones de apps en API 35+ cuyas librerías nativas no soporten
páginas de memoria de 16 KB: cada .so que carga el enlazador de Android
debe tener sus segmentos PT_LOAD alineados a 16384, y en el APK las
entradas .so guardadas sin comprimir deben caer en múltiplos de 16384
dentro del fichero (lo que comprueba `zipalign -P 16`). Sin puerta, una
dependencia nueva o actualizada puede entrar desalineada en silencio y
la casa lo descubriría el día de subir a Play.

El juez es el binario, no las listas de nadie: este script abre el APK
o el AAB de ESTA compilación y mide cada .so que lleva dentro.

Reglas:
  - .so bajo un directorio lib/ (lo que carga el enlazador): PT_LOAD
    máximo < 16384 → violación, sin excepciones posibles.
  - .so fuera de lib/ (assets): PT_LOAD máximo < 16384 → violación,
    salvo que conste en scripts/16kb-exceptions.json con su
    justificación y su alineación medida. Una librería NUEVA sin
    alinear no pasa: hay que alinearla o asentar la excepción a
    sabiendas, en el repo.
  - Excepción asentada que ya no aparece en el artefacto, o cuya
    alineación medida ya no es la registrada → violación (el registro
    tiene que describir el binario real).
  - Solo en el APK: entrada .so de lib/ guardada sin comprimir cuyo
    desplazamiento de datos no es múltiplo de 16384 → violación
    (equivalente a zipalign -P 16). En el AAB no se pide: es Play quien
    genera los APK finales y los realinea.

Uso: python3 scripts/check-16kb-alignment.py [--github] <app.apk|app.aab> [...]
Sale 1 nombrando cada violación.
"""
import json
import os
import struct
import sys
import zipfile

PAGE = 16384
HERE = os.path.dirname(os.path.abspath(__file__))
EXCEPTIONS_PATH = os.path.join(HERE, "16kb-exceptions.json")
PT_LOAD = 1


def elf_max_load_align(data: bytes):
    """Alineación máxima de los PT_LOAD de un ELF, o None si no se puede leer."""
    if len(data) < 52 or data[:4] != b"\x7fELF":
        return None
    is64 = data[4] == 2
    endian = "<" if data[5] == 1 else ">"
    try:
        if is64:
            (phoff,) = struct.unpack_from(endian + "Q", data, 0x20)
            (phentsize,) = struct.unpack_from(endian + "H", data, 0x36)
            (phnum,) = struct.unpack_from(endian + "H", data, 0x38)
            aligns = []
            for i in range(phnum):
                off = phoff + i * phentsize
                (ptype,) = struct.unpack_from(endian + "I", data, off)
                if ptype == PT_LOAD:
                    (align,) = struct.unpack_from(endian + "Q", data, off + 48)
                    aligns.append(align)
        else:
            # ELF de 32 bits (p. ej. los binarios del DSP Hexagon):
            # e_phoff va a 0x1C, no a 0x20 como en 64 bits.
            (phoff,) = struct.unpack_from(endian + "I", data, 0x1C)
            (phentsize,) = struct.unpack_from(endian + "H", data, 0x2A)
            (phnum,) = struct.unpack_from(endian + "H", data, 0x2C)
            aligns = []
            for i in range(phnum):
                off = phoff + i * phentsize
                (ptype,) = struct.unpack_from(endian + "I", data, off)
                if ptype == PT_LOAD:
                    (align,) = struct.unpack_from(endian + "I", data, off + 28)
                    aligns.append(align)
    except struct.error:
        return None
    return max(aligns) if aligns else None


def stored_data_offset(raw: bytes, info: zipfile.ZipInfo):
    """Desplazamiento de los datos de una entrada guardada (cabecera local)."""
    off = info.header_offset
    if raw[off:off + 4] != b"PK\x03\x04":
        return None
    name_len, extra_len = struct.unpack_from("<HH", raw, off + 26)
    return off + 30 + name_len + extra_len


def normalize(path: str) -> str:
    # En el AAB las rutas cuelgan del módulo: base/lib/..., base/assets/...
    return path[len("base/"):] if path.startswith("base/") else path


def is_lib_path(path: str) -> bool:
    return path.startswith("lib/") or "/lib/" in path


def main() -> int:
    args = [a for a in sys.argv[1:] if a != "--github"]
    github = "--github" in sys.argv[1:]
    if not args:
        print("uso: check-16kb-alignment.py [--github] <app.apk|app.aab> [...]")
        return 2
    with open(EXCEPTIONS_PATH, encoding="utf-8") as f:
        exceptions = {e["path"]: e for e in json.load(f)["exceptions"]}

    violations = []
    seen_exceptions = set()
    total = aligned = 0
    for artifact in args:
        raw = open(artifact, "rb").read()
        is_apk = artifact.endswith(".apk")
        with zipfile.ZipFile(artifact) as z:
            for info in z.infolist():
                if not info.filename.endswith(".so"):
                    continue
                path = normalize(info.filename)
                total += 1
                align = elf_max_load_align(z.read(info.filename))
                if align is None:
                    violations.append(f"{path}: no se pudo leer el ELF (no se puede probar su alineación)")
                    continue
                if align >= PAGE:
                    aligned += 1
                    status = "OK"
                elif is_lib_path(path):
                    violations.append(
                        f"{path}: PT_LOAD máximo {align} < {PAGE} en directorio lib/ (sin excepción posible)")
                    status = "VIOLACIÓN"
                elif path in exceptions:
                    exc = exceptions[path]
                    seen_exceptions.add(path)
                    if exc["max_align"] != align:
                        violations.append(
                            f"{path}: la excepción registra {exc['max_align']} pero el binario mide {align}; "
                            "el registro tiene que describir el binario real")
                        status = "VIOLACIÓN"
                    else:
                        status = "excepción asentada"
                else:
                    violations.append(
                        f"{path}: PT_LOAD máximo {align} < {PAGE} y no consta en "
                        "scripts/16kb-exceptions.json: librería nueva sin alinear")
                    status = "VIOLACIÓN"
                line = f"{path}: PT_LOAD máximo {align} → {status}"
                print(line)
                if github and status == "excepción asentada":
                    print(f"::notice title=Alineación 16 KB::{line}")
                if is_apk and is_lib_path(path) and info.compress_type == zipfile.ZIP_STORED:
                    doff = stored_data_offset(raw, info)
                    if doff is not None and doff % PAGE != 0:
                        violations.append(
                            f"{path}: datos en el APK en el desplazamiento {doff}, no múltiplo de {PAGE} "
                            "(zipalign -P 16 fallaría)")
    for path in exceptions:
        if path not in seen_exceptions:
            violations.append(
                f"{path}: excepción asentada en scripts/16kb-exceptions.json que ya no aparece "
                "en el artefacto; el registro tiene que describir el binario real")
    print(f"16 KB: {total} librerías medidas, {aligned} alineadas a {PAGE}, "
          f"{len(seen_exceptions)} excepciones asentadas, {len(violations)} violaciones")
    for v in violations:
        print(f"VIOLACIÓN: {v}")
        if github:
            print(f"::error title=Alineación 16 KB::{v}")
    return 1 if violations else 0


if __name__ == "__main__":
    sys.exit(main())
