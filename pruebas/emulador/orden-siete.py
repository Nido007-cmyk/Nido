# recibir-7c | tope=900
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
INDICE = '{"nido": 1, "version": "0.1.160", "app": {"name": "NIDO-0.1.160.apk", "size": 1000}, "files": [{"name": "embedding-multilingual.gguf", "size": 132441664}, {"name": "qwen2.5-0.5b-instruct-q4km.gguf", "size": 397808192}, {"name": "nido-esencial-e5.sqlite", "size": 1257472}, {"name": "nido-ninos-e5.sqlite", "size": 290816}, {"name": "nido-crisis-e5.sqlite", "size": 233472}]}'; FICHEROS = {'embedding-multilingual.gguf': ('models/embedding-multilingual.gguf', 132441664, '802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde'), 'qwen2.5-0.5b-instruct-q4km.gguf': ('models/qwen2.5-0.5b-instruct-q4km.gguf', 397808192, '6eb923e7d26e9cea28811e1a8e852009b21242fb157b26149d3b188f3a8c8653'), 'nido-esencial-e5.sqlite': ('corpus/nido-esencial-e5.sqlite', 1257472, 'b92856391635dfa6b5aba87e3087447549bfb066f1b591eee8d3b2f792491d98'), 'nido-ninos-e5.sqlite': ('corpus/nido-ninos-e5.sqlite', 290816, 'aa95a7c44271b634b8d8eb1ed45ddb6bb77be89c1fe5a85af999479495af2343'), 'nido-crisis-e5.sqlite': ('corpus/nido-crisis-e5.sqlite', 233472, '70e73fa2dc80f80bb699702af4ff958818d63373160853f3138b090602f6a5e3')}
URLS = {'embedding-multilingual.gguf': 'https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v2/multilingual-e5-small-q8_0.gguf', 'qwen2.5-0.5b-instruct-q4km.gguf': 'https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/41ba88dbac95fed2528c92514c131d73eb5a174b/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf', 'nido-esencial-e5.sqlite': 'https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v18/nido-esencial-e5.sqlite', 'nido-ninos-e5.sqlite': 'https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v6/nido-ninos-e5.sqlite', 'nido-crisis-e5.sqlite': 'https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v7/nido-crisis-e5.sqlite'}
import threading, http.server, hashlib, os
sh('svc', 'wifi', 'enable'); sh('svc', 'data', 'enable'); time.sleep(8); print('red:', 'AndroidWifi' in sh('dumpsys', 'connectivity')); print('puesta:', pon(trae())[-60:]); os.makedirs('/tmp/sirve', exist_ok=True)
for k, (ruta, tam, h) in FICHEROS.items():
    f = '/tmp/sirve/' + k; r = subprocess.run(['curl', '-sSfL', '-o', f, URLS[k]], capture_output=True, text=True)
    ok = os.path.exists(f) and hashlib.sha256(open(f, 'rb').read()).hexdigest() == h; print('  ', k, 'igual que el catálogo:', ok, '' if ok else r.stdout[-90:] + r.stderr[-90:])
VISTO = []
class S(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(s, *a): pass
    def do_GET(s):
        n = s.path.lstrip('/'); VISTO.append((n, s.headers.get('Range')))
        if n == 'nido-index': c = INDICE.encode()
        elif os.path.exists('/tmp/sirve/' + n) and '/' not in n: c = open('/tmp/sirve/' + n, 'rb').read()
        else: s.send_response(404); s.send_header('Content-Length', '0'); s.end_headers(); return
        s.send_response(200); s.send_header('Content-Length', str(len(c))); s.send_header('Connection', 'close'); s.end_headers(); s.wfile.write(c); s.close_connection = True
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), S); threading.Thread(target=srv.serve_forever, daemon=True).start()
print('== primer arranque en este Android: recibir de otro NIDO'); sh('am', 'force-stop', P); print(sh('pm', 'clear', P)); permisos(); sh('am', 'start', '-n', A); time.sleep(14); entra(); foto('primer-arranque'); ve()
from dos import baja_a
for _ in range(5):
    if hay('handoff-look', id=True): break
    tocaid('setup-open-receive', calla=True, espera=4) or toca('Receive from another NIDO', calla=True, espera=4) or toca('Recibir de otro NIDO', calla=True, espera=4)
foto('recibir'); ve(200, 30)
baja_a('handoff-address', id=True); escribe('10.0.2.2', 'handoff-address'); sinteclado(); baja_a('handoff-look', id=True); tocaid('handoff-look', espera=10); foto('por-direccion'); ve(200, 30)
for x in [x for x in dump() if 'handoff-pick' in x['id']]: print('   ofrece', x['id'], x['t'][:80], x['ck'])
baja_a('handoff-get', id=True); foto('elegir'); tocaid('handoff-get', espera=5); foto('recibiendo'); ve(200, 30)
t0 = time.time(); esperar(lambda: not hay('handoff-pause', id=True), 240, 4); print('  tardó', round(time.time() - t0), 's', VISTO); foto('recibido'); ve(200, 30)
sh('svc', 'wifi', 'disable'); sh('svc', 'data', 'disable')
for _ in range(9):
    if hay(T('tabs.library')): break
    any(toca(q, calla=True, espera=5) for q in ('Empezar', 'Siguiente', 'Continuar', 'Listo', 'Guardar', 'Empezar a chatear', 'Get started', 'Next', 'Start', 'Continue')) or time.sleep(2)
foto('en-el-chat'); ve(200, 30); quita_avisos()
di('que hago con una quemadura?', 120); foto('responde'); di('explica en dos frases que es una nube', 150); foto('modelo'); sh('svc', 'wifi', 'enable'); sh('svc', 'data', 'enable'); srv.shutdown()
