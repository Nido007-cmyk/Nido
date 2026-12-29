"""¿Quién oye mejor sin conexión? Whisper (lo de hoy) contra Parakeet v3, que whisper.rn ya trae dentro."""
import importlib.util, json, os, re, resource, subprocess, sys, time
sys.path.insert(0, "pruebas/cadena")
import cadena as c
b, W, L = c.b, c.W, c.L
R = "https://huggingface.co/ggml-org/parakeet-GGUF/resolve/main"
K = {"parakeet-q4_0": ("ggml-parakeet-tdt-0.6b-v3-q4_0.bin", "aa7fe2f5fb47d863ca23e8b1d490632d63a2599f515268b6d6bd656158dad45e"),
     "parakeet-q4_k": ("ggml-parakeet-tdt-0.6b-v3-q4_k.bin", "8b205b8b39c6535e153de6fb11c51db46125d45c4f16ba496fe41a0fe71b885e"),
     "parakeet-q8_0": ("ggml-parakeet-tdt-0.6b-v3-q8_0.bin", "4d64e9e96c2792186d072fde0034df0ad670cf680a2f53069052ead827fd600e")}
subprocess.run(f"rm -rf {W}/pk; git init -q {W}/pk; cd {W}/pk; git fetch -q --depth 1 https://github.com/ggml-org/whisper.cpp refs/tags/v1.9.3 && git checkout -q FETCH_HEAD && cmake -B build -DWHISPER_BUILD_TESTS=OFF > /dev/null && cmake --build build -j --target parakeet-cli > /dev/null", shell=True, check=True)
for f, sha in K.values(): b.fetch(f"{R}/{f}", f"{W}/{f}", sha)
# Las frases que la gente le dice a NIDO (el juego con el que se afinó la guía de Whisper).
sp = importlib.util.spec_from_file_location("bench2", "scripts/dictation-bench.py"); b2 = importlib.util.module_from_spec(sp); sp.loader.exec_module(b2)
os.makedirs("/tmp/w2", exist_ok=True); os.path.exists("/tmp/w2/piper") or os.symlink(f"{W}/piper", "/tmp/w2/piper")
sets = dict(c.sets); sets["ordenes"] = {l: [(f, t, str(i)) for i, (f, t) in enumerate(b2.to_nido(l, "/tmp/w2"))] for l in L}
def pk(files, model):
    t = time.time()
    subprocess.run(["/usr/bin/time", "-f", "%M", "-o", "/tmp/mem", f"{W}/pk/build/bin/parakeet-cli", "-np", "-t", "4", "-otxt", "-m", f"{W}/{K[model][0]}"] + files, check=True, stdout=subprocess.DEVNULL)
    s = (time.time() - t) / len(files); out = []
    for f in files:
        g = next(x for x in (f + ".txt", os.path.splitext(f)[0] + ".txt") if os.path.exists(x)); out.append(("", " ".join(open(g, encoding="utf8").read().split()))); os.remove(g)
    return out, s, int(open("/tmp/mem").read().split()[-1]) // 1024
def wh(files, model, l):
    t = time.time(); r = c.hear(files, model, l, c.G[l], 1 if l == "en" else 5); return r, (time.time() - t) / len(files), 0
rows = []
for kind, by in sets.items():
    for l in L:
        files = [x[0] for x in by[l]]
        for m in [*K, "small-q5_1", "base"]:
            r, s, mem = pk(files, m) if m in K else wh(files, m, l)
            same = b2 if kind == "ordenes" else b
            pairs = [(same.words(x[1], l), same.words(h[1], l)) for x, h in zip(by[l], r) if kind != "gente" or not re.search(r"\d", x[1] + h[1])]
            wer = 100 * sum(b.distance(a, h) for a, h in pairs) / sum(len(a) for a, _ in pairs)
            print(f"== oir {kind} {l} {m}: WER {wer:.1f} ({len(pairs)} frases, {sum(a == h for a, h in pairs)} exactas), {s:.2f} s cada una, {mem} MB", flush=True)
            if m == "parakeet-q4_k":
                for (x, h) in list(zip(by[l], r)):
                    if kind != "gente" and same.words(x[1], l) != same.words(h[1], l): print(f"@@ {l} «{x[1]}» → «{h[1]}»")
            rows += [dict(kind=kind, lang=l, model=m, mode="nido", id=x[2], said=x[1], heard=h[1], got=h[0], **({"ref": {q: c.P[q][x[2]][1] for q in L}} if kind == "gente" else {})) for x, h in zip(by[l], r)]
json.dump(rows, open("oido.json", "w"), ensure_ascii=False)
