#!/usr/bin/env python3
# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""Cuántas palabras escribe mal el dictado, con voces de personas.

    python3 scripts/dictation-bench.py [--n 40] [--out eval/dictation/results.json]

Necesita Linux con git, cmake, un compilador, curl e internet. Baja, fijados:
los modelos del catálogo de NIDO, whisper.cpp y las grabaciones de prueba de
FLEURS (Google, CC BY 4.0: personas leyendo frases). Toma la frase guía de
src/voice/whisperDictation.ts, así que mide lo que la app usa.

El error es el de palabras (WER): cambios, faltas y sobras entre las palabras de
la frase, sin mayúsculas ni puntuación. Se saltan las frases con cifras (la
transcripción de FLEURS las escribe de una forma y Whisper de otra) y las de más
de 14 segundos. Los tiempos son de la máquina que lo corre, no de un teléfono.
"""
import argparse, hashlib, json, os, re, subprocess, time, unicodedata, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WHISPER_CPP = "c331e9ca30b539cb5104150cabd654b6d6cd011c"
FLEURS = "70bb2e84b976b7e960aa89f1c648e09c59f894dd"
SETS = {"es": "es_419", "en": "en_us", "pt": "pt_br"}
HF = "https://huggingface.co"
MODELS = {
    "base": ("ggml-base.bin", "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe"),
    "small-q5_1": ("ggml-small-q5_1.bin", "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb"),
}
MODEL_REV = "5359861c739e955e79d9a303bcbc70fb988958b1"
# (nombre, modelo, con guía). Decodificación voraz: la de la app.
RUNS = [("base, sin guía", "base", False), ("base", "base", True), ("small-q5_1", "small-q5_1", True)]


def guides():
    src = open(f"{ROOT}/src/voice/whisperDictation.ts", encoding="utf8").read()
    block = src[src.index("export const WHISPER_GUIDE") :]
    return {l: json.loads(re.search(rf'^  {l}: (".*"),$', block, re.M)[1]) for l in SETS}


def words(s):
    return re.sub(r"[^\w\s]", " ", unicodedata.normalize("NFC", s.lower())).split()


def distance(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return d[-1]


def sh(cmd):
    subprocess.run(cmd, shell=True, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--n", type=int, default=40)
    p.add_argument("--out", default=f"{ROOT}/eval/dictation/results.json")
    p.add_argument("--work", default="/tmp/nido-dictation-bench")
    a = p.parse_args()
    w = a.work
    os.makedirs(w, exist_ok=True)
    if not os.path.exists(f"{w}/cpp/build/bin/whisper-cli"):
        sh(f"rm -rf {w}/cpp; git init -q {w}/cpp; cd {w}/cpp; git fetch -q --depth 1 https://github.com/ggml-org/whisper.cpp {WHISPER_CPP}; git checkout -q FETCH_HEAD; cmake -B build -DWHISPER_BUILD_TESTS=OFF; cmake --build build -j --target whisper-cli")
    for f, sha in MODELS.values():
        if not os.path.exists(f"{w}/{f}"):
            sh(f"curl -fsSL --retry 5 -o {w}/{f} {HF}/ggerganov/whisper.cpp/resolve/{MODEL_REV}/{f}")
        if hashlib.sha256(open(f"{w}/{f}", "rb").read()).hexdigest() != sha:
            raise SystemExit(f"{f}: la huella no es la del catálogo")
    guide, out = guides(), []
    for lang, name in SETS.items():
        if not os.path.exists(f"{w}/{lang}.tsv"):
            base = f"{HF}/datasets/google/fleurs/resolve/{FLEURS}/data/{name}"
            sh(f"mkdir -p {w}/{lang}; curl -fsSL --retry 5 {base}/audio/test.tar.gz | tar xz -C {w}/{lang} --strip-components=1; curl -fsSL --retry 5 -o {w}/{lang}.tsv {base}/test.tsv")
        seen, picked = set(), []
        for row in (l.split("\t") for l in open(f"{w}/{lang}.tsv", encoding="utf8").read().strip().split("\n")):
            if row[0] in seen or int(row[5]) / 16000 > 14 or re.search(r"\d", row[2]):
                continue
            seen.add(row[0])
            picked.append(row)
            if len(picked) == a.n:
                break
        files = [f"{w}/{lang}/{r[1]}" for r in picked]
        for label, model, guided in RUNS:
            t = time.time()
            cmd = [f"{w}/cpp/build/bin/whisper-cli", "-m", f"{w}/{MODELS[model][0]}", "-l", lang, "-nt", "-np", "-otxt", "-t", "4", "-bs", "1", "-bo", "1"]
            subprocess.run(cmd + (["--prompt", guide[lang]] if guided else []) + files, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            secs = (time.time() - t) / len(files)
            rows = [{"file": r[1], "said": r[2], "heard": open(f + ".txt", encoding="utf8").read().strip()} for r, f in zip(picked, files)]
            total = sum(len(words(r["said"])) for r in rows)
            wrong = sum(distance(words(r["said"]), words(r["heard"])) for r in rows)
            out.append({"lang": lang, "run": label, "wer": round(100 * wrong / total, 1), "words": total, "recordings": len(rows), "women": sum(r[6] == "FEMALE" for r in picked), "secondsEach": round(secs, 1), "rows": rows})
            print(f"{lang} {label}: {out[-1]['wer']} % de {total} palabras, {len(rows)} grabaciones, {secs:.1f} s cada una", flush=True)
    result = {"whisperCpp": WHISPER_CPP, "fleurs": FLEURS, "modelRevision": MODEL_REV, "guide": guide, "results": out}
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    json.dump(result, open(a.out, "w", encoding="utf8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
