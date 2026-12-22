"""¿Inventa menos el modelo si se le nombra lo que la biblioteca no trae? Con y sin el aviso, a 0,7 y a 0,3."""
import json, os, re, subprocess, sys, time, urllib.request
LG = sys.argv[1]
sh = lambda c: subprocess.run(c, shell=True, check=True)
rels = json.load(urllib.request.urlopen("https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=30"))
urls = [a["browser_download_url"] for r in rels for a in r["assets"] if re.search(r"ubuntu(-\d[\d.]*)?-x64\.(zip|tar\.gz)$", a["name"])]
print("llama.cpp", urls[:1] or [a["name"] for a in rels[0]["assets"]][:12], flush=True)
if urls: sh(f"mkdir -p /tmp/ll; cd /tmp/ll; curl -fsSL -o l.pkg {urls[0]}; (tar xzf l.pkg 2>/dev/null || unzip -q l.pkg)")
else: sh("git clone -q --depth 1 https://github.com/ggml-org/llama.cpp /tmp/ll; cd /tmp/ll; cmake -B build -DLLAMA_CURL=OFF > /dev/null; cmake --build build -j --target llama-server > /dev/null")
srv = subprocess.run("find /tmp/ll -name llama-server -type f | head -1", shell=True, capture_output=True, text=True).stdout.strip(); print(srv, flush=True)
M = {
    "1.5B": "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/9eadc66189c7641e1ddd226b8267a9119b2ce2d4/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf",
    "0.5B": "https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/41ba88dbac95fed2528c92514c131d73eb5a174b/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf",
}
D = json.load(open("pruebas/calculo/avisos.json", encoding="utf8"))[LG]
NOSE = re.compile(r"no (?:lo )?s[eé]\b|no tengo (?:informaci|datos|conocimiento|registro|detalles|ning)|no (?:puedo|se puede|encuentro|encontr|existe|hay|dispongo|estoy segur|cuento con|es posible|conozco|aparece|parece)|desconozco|sin (?:información|datos)|i don'?t (?:know|have)|i (?:do not|cannot|can'?t|couldn'?t|am not|'m not) |i'm not|there (?:is|are) no|not (?:sure|aware|certain|find|a (?:known|real|recognized))|doesn'?t exist|does not exist|unable|no (?:known|information|record)|não (?:sei|tenho|encontr|existe|há|posso|consigo|conheço|estou|foi poss|possuo)|desconheço|lamento|lo siento|sorry|desculpe|sinto muito", re.I)
for name, u in M.items():
    f = f"/tmp/{name}.gguf"; sh(f"curl -fsSL --retry 5 -o {f} {u}")
    p = subprocess.Popen([srv, "-m", f, "-c", "4096", "-t", "4", "--port", "8099", "--jinja"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(120):
        try: urllib.request.urlopen("http://127.0.0.1:8099/health"); break
        except Exception: time.sleep(1)
    for how in ("sin", "con"):
        for temp in (0.7, 0.3):
            inv = 0; real = 0; out = []
            for i, d in enumerate(D):
                for seed in (1, 2):
                    b = {"messages": d[how], "temperature": temp, "min_p": 0, "repeat_penalty": 1.1, "max_tokens": 160, "seed": seed, "top_p": 1, "top_k": 40}
                    r = json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:8099/v1/chat/completions", json.dumps(b).encode(), {"Content-Type": "application/json"})))
                    t = " ".join(r["choices"][0]["message"]["content"].split()); honest = bool(NOSE.search(t))
                    if d["real"]: real += honest
                    else: inv += not honest
                    out.append(f"{'R' if d['real'] else 'X'}{'·' if honest else '!'} {d['q']} → {t[:230]}")
            n = sum(not d["real"] for d in D) * 2; m = sum(d["real"] for d in D) * 2
            print(f"RES {LG} {name} {how} aviso, temperatura {temp}: inventa {inv} de {n}; en lo que sí existe dice que no sabe {real} de {m}", flush=True)
            for o in out[::2]: print("TXT", LG, name, how, temp, o)
    p.terminate(); p.wait()
