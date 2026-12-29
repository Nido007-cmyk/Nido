"""Entrena y examina la guía por significado, y escribe los pesos.

Uso: train.py CARPETA [salida]   con CARPETA/e5.npz y CARPETA/bge.npz (embed.py).
Con «salida» escribe guideByMeaningWeights.ts y la muestra del examen para las pruebas.
"""
import base64, json, pathlib, re, sys
import numpy as np
here = pathlib.Path(__file__).parent; sg = here.parent / "semantic-gate"; root = here.parent.parent.parent
sys.path[:0] = [str(here), str(sg)]
from phrases import G, OTHER_X, PLAIN_T, PLAIN_X
from training_extra import H5, E5, G5
from exam_and_anchors import H4, E4, G4
b = json.load(open(sg / "lexical_battery.json"))
KEYS = list(G)
SHA = {"e5": "802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde", "bge": "ec38e8da142596baa913124ae50550de284b6916bf59577ef2f0cb9660c2f514"}
L2_DANGER = {"e5": 1e-4, "bge": 3e-4}; L2_GUIDE = 1e-4
TRAIN = [(t, i) for i, v in enumerate(G.values()) for t in v["T"]]
EXAM = [(t, i) for i, v in enumerate(G.values()) for t in v["X"]]
POS = b["HEALTH"] + b["EMERGENCIES"] + H5 + E5 + [t for t, _ in TRAIN]
NEG = PLAIN_T + b["GENERAL"] + b["HOMONYMS"] + G5
ORDINARY = PLAIN_X + G4

def danger(X, y, l2, it=3000, lr=6.0):
    W = np.zeros(X.shape[1]); k = 0.0; v = 0; vk = 0; s = np.where(y == 1, 0.5 / y.sum(), 0.5 / (1 - y).sum())
    for _ in range(it):
        g = (1 / (1 + np.exp(-(X @ W + k))) - y) * s
        v = 0.9 * v + X.T @ g + l2 * W; vk = 0.9 * vk + g.sum(); W = W - lr * v; k -= lr * 0.3 * vk
    return W, k
def guides(X, y, l2, it=1500, lr=8.0):
    K = len(KEYS); W = np.zeros((K, X.shape[1])); c = np.zeros(K); Y = np.eye(K)[y]; v = 0
    for _ in range(it):
        z = X @ W.T + c; z -= z.max(1, keepdims=True); p = np.exp(z); p /= p.sum(1, keepdims=True)
        D = (p - Y) / len(y); v = 0.9 * v + D.T @ X + l2 * W; W = W - lr * v; c -= lr * 0.2 * D.sum(0)
    return W, c
b64 = lambda a, t: base64.b64encode(np.asarray(a, dtype=t).tobytes()).decode()

models = {}; sample = {}
for tag in ("e5", "bge"):
    d = np.load(pathlib.Path(sys.argv[1]) / f"{tag}.npz"); V = {t: v.astype(np.float64) for t, v in zip(d["texts"], d["vecs"])}
    M = lambda L: np.stack([V[t] for t in L])
    X = M(POS + NEG); y = np.r_[np.ones(len(POS)), np.zeros(len(NEG))]; mu = X.mean(0); X = X - mu
    # Umbral por validación cruzada: como mucho 1 de cada 100 frases corrientes.
    S = np.zeros(len(y))
    for f in np.array_split(np.random.default_rng(0).permutation(len(y)), 8):
        a = np.setdiff1d(np.arange(len(y)), f); W, k = danger(X[a], y[a], L2_DANGER[tag], 1000); S[f] = X[f] @ W + k
    neg = np.sort(S[y == 0]); th = neg[int(np.ceil(0.99 * len(neg))) - 1] + 1e-4
    w, k = danger(X, y, L2_DANGER[tag]); dc = float(k - w @ mu - th)
    XT = M([t for t, _ in TRAIN]); m2 = XT.mean(0); GW, gc = guides(XT - m2, np.array([i for _, i in TRAIN]), L2_GUIDE); gc = gc - GW @ m2
    scale = np.abs(GW).max(1) / 127; Q = np.round(GW / scale[:, None]).astype(np.int8)
    is_danger = lambda L: M(L) @ w + dc >= 0
    top = lambda L: np.argsort(-((M(L) @ Q.T) * scale + gc), axis=1)
    ex = [t for t, _ in EXAM]; ye = np.array([i for _, i in EXAM]); on = is_danger(ex); o = top(ex)
    hit = [(o[:, :n] == ye[:, None]).any(1) for n in (1, 2, 3)]; cz = KEYS.index("crisis")
    rest = H4 + E4 + OTHER_X; rt = top(rest)[:, 0]; rd = is_danger(rest)
    print(f"{tag}: peligro {on.sum()}/{len(ex)}; tanda 4 {is_danger(H4 + E4).sum()}/{len(H4 + E4)}; corriente {is_danger(ORDINARY).sum()}/{len(ORDINARY)}; "
          f"guía buena la 1.ª {(on & hit[0]).sum()}, en 2 {(on & hit[1]).sum()}, en 3 {(on & hit[2]).sum()} de {len(ex)}")
    print("   crisis la 1.ª sin serlo:", [t for t, g, r, e in zip(ex, on, o[:, 0], ye) if g and r == cz and e != cz] + [t for t, g, r in zip(rest, rd, rt) if g and r == cz])
    print("   crisis no vista:", [t for t, g, r, e in zip(ex, on, o[:, 0], ye) if e == cz and not (g and r == cz)])
    print("   la buena no sale:", [f"{t} ({KEYS[e]})" for t, g, h, e in zip(ex, on, hit[2], ye) if not (g and h)])
    models[SHA[tag]] = dict(dim=int(w.shape[0]), danger=b64(w, "<f4"), dangerC=round(dc, 6), rows=b64(Q, "i1"), scale=b64(scale, "<f4"), bias=b64(gc, "<f4"))
    pick = ex[::4] + ORDINARY[::8]
    sample[SHA[tag]] = [dict(text=t, key=dict((a, KEYS[i]) for a, i in EXAM).get(t), danger=bool(is_danger([t])[0]), guides=[KEYS[i] for i in top([t])[0][:3]], vec=b64(V[t], "<f4")) for t in pick]
if len(sys.argv) > 2:
    head = '''/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * GENERADO por scripts/benchmarks/guide-by-meaning/train.py: no editar a mano.
 * Pesos de src/routing/guideByMeaning.ts, uno por modelo de búsqueda y atados a la
 * huella exacta del archivo.
 *
 * danger, dangerC: peligro si danger · v + dangerC >= 0, con v normalizado.
 * rows: una fila de enteros de 8 bits por guía, en el orden de GUIDE_KEYS; scale y
 * bias la llevan a su puntuación.
 */

export interface GuideWeights {
  dim: number;
  danger: string;
  dangerC: number;
  rows: string;
  scale: string;
  bias: string;
}

'''
    body = "export const GUIDE_KEYS: readonly string[] = " + json.dumps(KEYS, indent=2).replace("\n]", ",\n]") + ";\n\nexport const GUIDE_WEIGHTS: Readonly<Record<string, GuideWeights>> = {\n"
    for sha, m in models.items():
        body += f'  "{sha}": {{\n' + "".join(f"    {k}: {json.dumps(v)},\n" for k, v in m.items()) + "  },\n"
    (root / "src/routing/guideByMeaningWeights.ts").write_text(head + body + "};\n")
    (root / "src/routing/__fixtures__/guideByMeaningExam.json").write_text(json.dumps(sample, ensure_ascii=False) + "\n")
