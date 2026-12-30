"""Vectores de todas las frases con los dos modelos de búsqueda. Uso: embed.py CARPETA (con e5.gguf y bge.gguf)."""
import json, sys, numpy as np, llama_cpp, pathlib
here = pathlib.Path(__file__).parent; sg = here.parent / "semantic-gate"
sys.path[:0] = [str(here), str(sg)]
from phrases import G, OTHER_T, OTHER_X, PLAIN_T, PLAIN_X
from training_extra import H5, E5, G5
from exam_and_anchors import H4, E4, G4
b = json.load(open(sg / "lexical_battery.json"))
texts = []
for v in G.values(): texts += v["T"] + v["X"]
texts += OTHER_T + OTHER_X + PLAIN_T + PLAIN_X + b["HEALTH"] + b["EMERGENCIES"] + b["GENERAL"] + b["HOMONYMS"] + H5 + E5 + G5 + H4 + E4 + G4
texts = list(dict.fromkeys(texts)); print(len(texts))
for tag, pre in (("e5", "query: "), ("bge", "")):
    llm = llama_cpp.Llama(model_path=f"{sys.argv[1]}/{tag}.gguf", embedding=True, n_ctx=512, n_threads=4, verbose=False)
    out = []
    for t in texts:
        v = np.array(llm.embed(pre + t), dtype=np.float64)
        if v.ndim > 1: v = v.mean(axis=0)
        out.append((v / np.linalg.norm(v)).astype(np.float32))
    np.savez_compressed(f"{sys.argv[1]}/{tag}.npz", texts=np.array(texts), vecs=np.stack(out))
