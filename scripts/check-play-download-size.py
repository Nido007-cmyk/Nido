#!/usr/bin/env python3
"""check-play-download-size.py — puerta del tamaño de descarga en Google Play.

Google Play rechaza un app bundle cuyo módulo base supere 200 MB de
descarga COMPRIMIDA (developer.android.com/guide/app-bundle/faq: «The
maximum compressed download size for a base module generated from an
AAB is 200 MB»). El APK de NIDO guarda las .so SIN comprimir (16 KB
de alineación, extractNativeLibs=false), así que sus bytes en disco
(~188 MB en la 0.1.141) no son lo que Play mide: Play comprime cada
split para la descarga.

Esta puerta estima esa descarga sin red ni bundletool: comprime cada
entrada del archivo (APK o AAB) con deflate nivel 9 y suma. Es una
cota CONSERVADORA para un aparato concreto, por dos razones:
  · el APK/AAB trae TODAS las densidades e idiomas; Play solo baja los
    del aparato;
  · Play comprime la descarga con algoritmos que igualan o mejoran
    deflate-9.
Medidas de referencia: APK publicado de la 0.1.141, 87,1 MB; APK con
el recorte de la pareja v8_2_i8mm, 81,1 MB, y su AAB, 94,1 MB (run
48103429125 de la rama del PR #487, medidos por esta misma puerta).

Uso: python3 scripts/check-play-download-size.py [--github] <apk|aab>
Sale 1 si la estimación pasa del límite; avisa por encima del umbral
de aviso para que el crecimiento se vea mucho antes del muro.
"""
import sys
import zipfile
import zlib

PLAY_BASE_LIMIT = 200 * 1000 * 1000  # el límite de Play (MB decimales, cota prudente)
WARN_AT = 150 * 1000 * 1000


def estimate(path: str) -> tuple[int, int, list[tuple[int, str]]]:
    total = 0
    raw = 0
    biggest: list[tuple[int, str]] = []
    with zipfile.ZipFile(path) as z:
        for info in z.infolist():
            if info.is_dir():
                continue
            data = z.read(info)
            raw += len(data)
            c = len(zlib.compress(data, 9))
            total += c
            biggest.append((c, info.filename))
    biggest.sort(reverse=True)
    return total, raw, biggest[:8]


def main(argv: list[str]) -> int:
    github = "--github" in argv
    args = [a for a in argv if a != "--github"]
    if len(args) != 1:
        print(__doc__)
        return 2
    total, raw, top = estimate(args[0])
    mb = lambda n: f"{n / 1e6:.1f} MB"  # noqa: E731
    print(f"Descarga comprimida estimada: {mb(total)} (sin comprimir: {mb(raw)}); límite de Play {mb(PLAY_BASE_LIMIT)}")
    for c, name in top:
        print(f"  {mb(c):>9}  {name}")
    if total > PLAY_BASE_LIMIT:
        msg = f"Descarga estimada {mb(total)} supera el límite de {mb(PLAY_BASE_LIMIT)} del módulo base de Play"
        print(f"::error title=Tamaño Play::{msg}" if github else f"ERROR: {msg}")
        return 1
    if total > WARN_AT:
        msg = f"Descarga estimada {mb(total)}: por encima del aviso de {mb(WARN_AT)}"
        print(f"::warning title=Tamaño Play::{msg}" if github else f"AVISO: {msg}")
    elif github:
        print(f"::notice title=Tamaño Play::descarga estimada {mb(total)} (límite {mb(PLAY_BASE_LIMIT)})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
