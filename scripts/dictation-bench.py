#!/usr/bin/env python3
# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""Cuántas palabras escribe mal el dictado.

    python3 scripts/dictation-bench.py [--langs es,en,pt] [--out eval/dictation/results.json]

Necesita Linux con git, cmake, un compilador, curl, ffmpeg, pip e internet. Todo
lo que baja va fijado. Mide con dos juegos de grabaciones por idioma:

- «personas»: 40 frases generales de FLEURS (Google, CC BY 4.0), leídas por gente.
- «frases a NIDO»: las de eval/dictation/phrases.json, cada una con tres voces
  sintéticas libres (Piper) y el ruido de un cuarto. La guía existe para estas.

La frase guía sale de src/voice/whisperDictation.ts y las opciones son las que
la app deja por defecto en whisper.rn: cinco candidatos solo si el primer intento
falla, y con marcas de tiempo. Cada modelo se mide voraz y con búsqueda ancha.

El error es el de palabras (WER): cambios, faltas y sobras, sin mayúsculas ni
puntuación. «Cinco» y «5» son lo mismo («same», en phrases.json). De FLEURS se
saltan las frases con cifras y las de más de 14 segundos. Los tiempos son de la
máquina que lo corre, no de un teléfono. Con un idioma solo, los otros que ya
haya en el fichero se conservan si se midieron con lo mismo.
"""
import argparse, hashlib, json, os, re, subprocess, sys, time, unicodedata, wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HF = "https://huggingface.co"
WHISPER_CPP = "c331e9ca30b539cb5104150cabd654b6d6cd011c"
MODEL_REV = "5359861c739e955e79d9a303bcbc70fb988958b1"
MODELS = {
    "base": ("ggml-base.bin", "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe"),
    "small-q5_1": ("ggml-small-q5_1.bin", "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb"),
}
FLEURS = "70bb2e84b976b7e960aa89f1c648e09c59f894dd"
SETS = {"es": "es_419", "en": "en_us", "pt": "pt_br"}
PIPER = "piper-tts==1.9.2"
VOICES_REV = "97f2183611472245675bc257b5849a85ad0e853e"
VOICES = {
    "es": {
        "es_MX-claude-high": "3ef40a71ea63852cd8ab7e6fa7d2ecdcfa67a0b47c9c48e3f10e02ee02083ea0",
        "es_ES-davefx-medium": "d2c9224e122321aac3c33343957fff4d0f465226cb74c66b0f520ca3f8c0dd07",
        "es_AR-daniela-high": "7ceb1fc0dab349418c5b54a639ae9ee595212d7c9ea422220d8419163d5cc985",
    },
    "en": {
        "en_US-ljspeech-medium": "6f52a751e2349abe7a76735eb09dc1875298c77ea2342ffd2fef79ff81b87f22",
        "en_US-joe-medium": "abf4b998e34045cbd00eaf050de2de620f81ded6eb8b85a24b022a1c2b3f08d2",
        "en_GB-alba-medium": "1f9da809b6da1ef4190bb5dd6cce4f4af803274539e9cf9e0693085150bac3d7",
    },
    "pt": {
        "pt_BR-faber-medium": "75e913eb463db0b6ac7ddf68d3e4c9ac19ace36dc3b710a81039b448352b8ffc",
        "pt_BR-cadu-medium": "d5a662e3f606d5a49dd29ba9ce90c304ae45dd9543f8b0c773bcb0de282499de",
        "pt_BR-jeff-medium": "82ddcdb01a0342f078bd89ce2815eda27185818d15e15f06fb9a72ac3bce94e1",
    },
}
# modelo, con guía, ancho de la búsqueda (1: voraz)
RUNS = [("base", False, 1), ("base", True, 1), ("base", True, 5), ("small-q5_1", True, 1), ("small-q5_1", True, 5)]
PHRASES = json.load(open(f"{ROOT}/eval/dictation/phrases.json", encoding="utf8"))


def guides():
    src = open(f"{ROOT}/src/voice/whisperDictation.ts", encoding="utf8").read()
    block = src[src.index("export const WHISPER_GUIDE") :]
    return {l: json.loads(re.search(rf'^  {l}: (".*"),$', block, re.M)[1]) for l in SETS}


def words(s, lang):
    t = " " + " ".join(re.sub(r"[^\w\s]", " ", unicodedata.normalize("NFC", s.lower())).split()) + " "
    for a, b in PHRASES[lang]["same"]:
        t = t.replace(f" {a} ", f" {b} ")
    return t.split()


def distance(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return d[-1]


def sh(cmd):
    subprocess.run(cmd, shell=True, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def fetch(url, path, sha=None):
    if not os.path.exists(path):
        sh(f"curl -fsSL --retry 5 -o {path}.part {url} && mv {path}.part {path}")
    if sha and hashlib.sha256(open(path, "rb").read()).hexdigest() != sha:
        raise SystemExit(f"{path}: la huella no es la esperada")


def people(lang, w, n=40):
    base = f"{HF}/datasets/google/fleurs/resolve/{FLEURS}/data/{SETS[lang]}"
    if not os.path.exists(f"{w}/{lang}.tsv"):
        sh(f"mkdir -p {w}/{lang}; curl -fsSL --retry 5 {base}/audio/test.tar.gz | tar xz -C {w}/{lang} --strip-components=1")
        fetch(f"{base}/test.tsv", f"{w}/{lang}.tsv")
    seen, picked = set(), []
    for row in (l.split("\t") for l in open(f"{w}/{lang}.tsv", encoding="utf8").read().strip().split("\n")):
        if len(picked) < n and row[0] not in seen and int(row[5]) / 16000 <= 14 and not re.search(r"\d", row[2]):
            seen.add(row[0])
            picked.append((f"{w}/{lang}/{row[1]}", row[2]))
    return picked


def to_nido(lang, w):
    sys.path.insert(0, f"{w}/piper")
    if not os.path.exists(f"{w}/piper"):
        sh(f"{sys.executable} -m pip install -q --target {w}/piper {PIPER}")
    from piper_tts import PiperVoice, SynthesisConfig

    os.makedirs(f"{w}/nido", exist_ok=True)
    out = []
    for name, sha in VOICES[lang].items():
        locale, who, quality = name.split("-")
        url = f"{HF}/rhasspy/piper-voices/resolve/{VOICES_REV}/{lang}/{locale}/{who}/{quality}/{name}.onnx"
        fetch(url, f"{w}/{name}.onnx", sha)
        fetch(f"{url}.json", f"{w}/{name}.onnx.json")
        voice = None
        for i, text in enumerate(PHRASES[lang]["phrases"]):
            f = f"{w}/nido/{name}-{i:02d}.wav"
            out.append((f, text))
            if os.path.exists(f):
                continue
            voice = voice or PiperVoice.load(f"{w}/{name}.onnx")
            with wave.open(f"{w}/raw.wav", "wb") as raw:
                # Sin azar: la misma grabación en cada corrida.
                voice.synthesize_wav(text, raw, syn_config=SynthesisConfig(noise_scale=0, noise_w_scale=0))
            sh(f"ffmpeg -y -i {w}/raw.wav -f lavfi -i anoisesrc=color=pink:amplitude=0.02:sample_rate=16000:seed=1 -filter_complex '[0:a]aresample=16000,volume=-6dB,adelay=300,apad=pad_dur=0.5[a];[a][1:a]amix=inputs=2:duration=first:normalize=0[o]' -map '[o]' -ac 1 -ar 16000 -c:a pcm_s16le {f}")
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--out", default=f"{ROOT}/eval/dictation/results.json")
    p.add_argument("--langs", default=",".join(SETS))
    p.add_argument("--work", default="/tmp/nido-dictation-bench")
    a = p.parse_args()
    w = a.work
    os.makedirs(w, exist_ok=True)
    if not os.path.exists(f"{w}/cpp/build/bin/whisper-cli"):
        sh(f"rm -rf {w}/cpp; git init -q {w}/cpp; cd {w}/cpp; git fetch -q --depth 1 https://github.com/ggml-org/whisper.cpp {WHISPER_CPP}; git checkout -q FETCH_HEAD; cmake -B build -DWHISPER_BUILD_TESTS=OFF; cmake --build build -j --target whisper-cli")
    for f, sha in MODELS.values():
        fetch(f"{HF}/ggerganov/whisper.cpp/resolve/{MODEL_REV}/{f}", f"{w}/{f}", sha)
    guide = guides()
    result = {"whisperCpp": WHISPER_CPP, "modelRevision": MODEL_REV, "fleurs": FLEURS, "voices": VOICES_REV, "guide": guide}
    langs = a.langs.split(",")
    before = json.load(open(a.out, encoding="utf8")) if os.path.exists(a.out) else {}
    same = all(before.get(k) == v for k, v in result.items())
    result["results"] = [r for r in before["results"] if r["lang"] not in langs] if same else []
    for lang in langs:
        for kind, recordings in (("personas", people(lang, w)), ("frases a NIDO", to_nido(lang, w))):
            files = [f for f, _ in recordings]
            for model, guided, beam in RUNS:
                t = time.time()
                cmd = [f"{w}/cpp/build/bin/whisper-cli", "-m", f"{w}/{MODELS[model][0]}", "-l", lang, "-np", "-otxt", "-t", "4", "-bs", str(beam), "-bo", "5", "-nfa"]
                subprocess.run(cmd + (["--prompt", guide[lang]] if guided else []) + files, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                secs = (time.time() - t) / len(files)
                rows = [{"file": os.path.basename(f), "said": said, "heard": " ".join(open(f + ".txt", encoding="utf8").read().split())} for f, said in recordings]
                pairs = [(words(r["said"], lang), words(r["heard"], lang)) for r in rows]
                total = sum(len(s) for s, _ in pairs)
                r = {"lang": lang, "set": kind, "model": model, "guide": guided, "beam": beam, "wer": round(100 * sum(distance(s, h) for s, h in pairs) / total, 1), "words": total, "recordings": len(rows), "exact": sum(s == h for s, h in pairs), "secondsEach": round(secs, 1), "rows": rows}
                result["results"].append(r)
                print(f"{lang} {kind}, {model}, {'con' if guided else 'sin'} guía, ancho {beam}: {r['wer']} % de {total} palabras; {r['exact']} de {len(rows)} sin un error; {secs:.1f} s cada una", flush=True)
                os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
                with open(a.out, "w", encoding="utf8") as o:
                    json.dump(result, o, ensure_ascii=False, indent=1)
                    o.write("\n")


if __name__ == "__main__":
    main()
