import json, collections, sacrebleu
rows = json.load(open("flores.json")); g = collections.defaultdict(list)
for r in rows: g[r["d"]].append(r); g["todo"].append(r)
for k, v in g.items(): print("== chrF", k, round(sacrebleu.corpus_chrf([r["mt"] for r in v], [[r["ref"] for r in v]]).score, 1), "BLEU", round(sacrebleu.corpus_bleu([r["mt"] for r in v], [[r["ref"] for r in v]]).score, 1), flush=True)
from comet import download_model, load_from_checkpoint
m = load_from_checkpoint(download_model("Unbabel/wmt22-comet-da"))
s = m.predict([{ "src": r["src"], "mt": r["mt"], "ref": r["ref"]} for r in rows], batch_size=8, gpus=0, progress_bar=False).scores
h = collections.defaultdict(list)
for r, x in zip(rows, s): h[r["d"]].append(x); h["todo"].append(x)
for k, v in h.items(): print("== COMET", k, round(100 * sum(v) / len(v), 1))
