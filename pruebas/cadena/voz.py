"""Lo que dice la voz de NIDO, vuelto a oír por Whisper: cuánto se entiende."""
import json, os, struct, subprocess, wave, numpy as np, onnxruntime as ort
import importlib.util, sys
sys.argv = ["x"]; sp = importlib.util.spec_from_file_location("bench", "scripts/dictation-bench.py"); b = importlib.util.module_from_spec(sp); sp.loader.exec_module(b)
W = "/tmp/w"; s = ort.InferenceSession(f"{W}/kokoro.onnx"); n = {i.name for i in s.get_inputs()}; K = "input_ids" if "input_ids" in n else "tokens"
for l, items in json.load(open("fonemas.json")).items():
    v = np.fromfile(f"{W}/voz-{l}.bin", dtype=np.float32).reshape(-1, 256); files, said = [], []
    for k, it in enumerate(items):
        w = []
        for u in it["ids"]:
            st = v[min(len(u), len(v) - 1)][None]
            sp_t = [i for i in s.get_inputs() if i.name == "speed"][0].type
            w += [s.run(None, {K: np.array([[0] + u + [0]], dtype=np.int64), "style": st.astype(np.float32), "speed": np.array([1.0], dtype=np.float32 if "float" in sp_t else np.int32)})[0].reshape(-1).astype(np.float32), np.zeros(4800, np.float32)]
        x = np.concatenate(w); f = f"{W}/k-{l}-{k}"
        with wave.open(f + ".r.wav", "wb") as o: o.setnchannels(1); o.setsampwidth(2); o.setframerate(24000); o.writeframes((np.clip(x, -1, 1) * 32000).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f + ".r.wav", "-ar", "16000", "-ac", "1", f + ".wav"], check=True); files.append(f + ".wav"); said.append(it["text"])
    subprocess.run([f"{W}/cpp/build/bin/whisper-cli", "-m", f"{W}/{b.MODELS['small-q5_1'][0]}", "-l", l, "-np", "-otxt", "-t", "4", "-bs", "5"] + files, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    H = [" ".join(open(f + ".txt", encoding="utf8", errors="replace").read().split()) for f in files]
    P = [(b.words(a, l), b.words(h, l)) for a, h in zip(said, H)]
    print(f"== voz {l}: WER {100 * sum(b.distance(x, y) for x, y in P) / sum(len(x) for x, _ in P):.1f} en {len(P)} frases, {sum(x == y for x, y in P)} sin un error", flush=True)
    for a, h, (x, y) in zip(said, H, P):
        if x != y: print("@@ voz", l, "dicho:", a, "| oído:", h)
