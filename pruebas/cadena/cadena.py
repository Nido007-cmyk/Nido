"""La cadena entera sin conexión: grabación → Whisper (con y sin decirle el idioma) → texto."""
import json, os, re, subprocess, sys
sys.path.insert(0, "scripts"); sys.argv = ["x"]
import importlib.util
sp = importlib.util.spec_from_file_location("bench", "scripts/dictation-bench.py"); b = importlib.util.module_from_spec(sp); sp.loader.exec_module(b)
W = "/tmp/w"; os.makedirs(W, exist_ok=True); L = ["es", "en", "pt"]
b.sh(f"git init -q {W}/cpp; cd {W}/cpp; git fetch -q --depth 1 https://github.com/ggml-org/whisper.cpp {b.WHISPER_CPP}; git checkout -q FETCH_HEAD; cmake -B build -DWHISPER_BUILD_TESTS=OFF; cmake --build build -j --target whisper-cli")
for f, sha in b.MODELS.values(): b.fetch(f"{b.HF}/ggerganov/whisper.cpp/resolve/{b.MODEL_REV}/{f}", f"{W}/{f}", sha)
G = b.guides()
# gente: FLEURS, las mismas frases en las tres lenguas
P = {l: {} for l in L}
for l in L:
    b.people(l, W, 1)
    for row in (x.split("\t") for x in open(f"{W}/{l}.tsv", encoding="utf8").read().strip().split("\n")):
        if int(row[5]) / 16000 <= 14: P[l].setdefault(row[0], (f"{W}/{l}/{row[1]}", row[2]))
ids = [i for i in P["es"] if i in P["en"] and i in P["pt"]][:60]
sets = {"gente": {l: [(P[l][i][0], P[l][i][1], i) for i in ids] for l in L}}
# las frases de la medida, con voces de Piper y ruido de cuarto
b.PHRASES = {l: {**b.PHRASES[l], "phrases": [c["text"][l] for c in json.load(open("casos.json"))]} for l in L}
b.VOICES = {l: dict(list(v.items())[:1]) for l, v in b.VOICES.items()}
cid = [c["id"] for c in json.load(open("casos.json"))]
sets["charla"] = {l: [(f, t, cid[i]) for i, (f, t) in enumerate(b.to_nido(l, W))] for l in L}
def hear(files, model, lang, prompt, beam):
    for f in files:
        if os.path.exists(f + ".json"): os.remove(f + ".json")
    c = [f"{W}/cpp/build/bin/whisper-cli", "-m", f"{W}/{b.MODELS[model][0]}", "-l", lang, "-np", "-oj", "-t", "4", "-bs", str(beam), "-bo", "5", "-nfa"]
    subprocess.run(c + (["--prompt", prompt] if prompt else []) + files, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    out = []
    for f in files:
        j = json.loads(open(f + ".json", encoding="utf8", errors="replace").read()); out.append((j["result"]["language"], " ".join("".join(s["text"] for s in j["transcription"]).split())))
    return out
if __name__ == "__main__":
    rows = []
    for kind, by in sets.items():
        for l in L:
            files = [x[0] for x in by[l]]
            for model in ("small-q5_1", "base"):
                for mode, a in (("dicho", (l, G[l], 1 if l == "en" else 5)), ("dicho-sin-guia", (l, None, 5)), ("solo", ("auto", None, 5))):
                    r = hear(files, model, *a)
                    pairs = [(b.words(x[1], l), b.words(h[1], l)) for x, h in zip(by[l], r)]
                    wer = 100 * sum(b.distance(s, h) for s, h in pairs) / sum(len(s) for s, _ in pairs)
                    ok = sum(h[0] == l for h in r)
                    print(f"== oir {kind} {l} {model} {mode}: WER {wer:.1f}, idioma {ok}/{len(r)}", [h[0] for h in r if h[0] != l] if mode == "solo" else "", flush=True)
                    rows += [dict(kind=kind, lang=l, model=model, mode=mode, id=x[2], said=x[1], heard=h[1], got=h[0], **({"ref": {m: P[m][x[2]][1] for m in L}} if kind == "gente" else {})) for x, h in zip(by[l], r)]
    json.dump(rows, open("oido.json", "w"), ensure_ascii=False)
