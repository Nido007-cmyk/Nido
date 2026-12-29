import sys, json, http.server, ctranslate2, transformers, os
kind, path, tokname = sys.argv[1:4]
tok = transformers.AutoTokenizer.from_pretrained(tokname)
tr = ctranslate2.Translator(path, device="cpu", intra_threads=4, compute_type="int8")
N = {"es": "spa_Latn", "en": "eng_Latn", "pt": "por_Latn"}
def go(t, a, b):
    if kind == "nllb":
        tok.src_lang = N[a]
        s = tok.convert_ids_to_tokens(tok.encode(t))
        r = tr.translate_batch([s], target_prefix=[[N[b]]], beam_size=4, max_decoding_length=300)[0].hypotheses[0][1:]
    else:
        s = tok.convert_ids_to_tokens(tok.encode(f"<2{b}> {t}"))
        r = tr.translate_batch([s], beam_size=4, max_decoding_length=300)[0].hypotheses[0]
    return tok.decode(tok.convert_tokens_to_ids(r), skip_special_tokens=True)
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        q = json.loads(self.rfile.read(int(self.headers["content-length"])))
        b = json.dumps({"out": go(q["text"], q["from"], q["to"])}).encode()
        self.send_response(200); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
print(go("Mi hijo no respira.", "es", "en"), flush=True)
print("pid", os.getpid(), flush=True)
http.server.HTTPServer(("127.0.0.1", 8081), H).serve_forever()
