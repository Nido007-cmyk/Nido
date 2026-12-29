# cert | tope=400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
import shutil
U = 'https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v2/multilingual-e5-small-q8_0.gguf'
r = subprocess.run(['curl', '-sIL', U], capture_output=True, text=True).stdout; print('\n'.join(l[:120] for l in r.split('\n') if re.match(r'(?i)HTTP|location', l)))
hs = ['github.com'] + re.findall(r'(?i)location: https://([^/]+)', r) + ['huggingface.co', 'cas-bridge.xethub.hf.co', 'raw.githubusercontent.com']
for h in dict.fromkeys(hs):
    o = subprocess.run(f'openssl s_client -connect {h}:443 -servername {h} -showcerts </dev/null 2>/dev/null | grep -E "^ *[0-9]+ s:|^ *i:"', shell=True, capture_output=True, text=True).stdout; print('==', h, '\n', o)
print(sh('getprop', 'ro.build.version.sdk'), sh('ls', '/system/etc/security/cacerts').count('.0'), 'raíces; ISRG X1 (6187b673.0):', '6187b673.0' in sh('ls', '/system/etc/security/cacerts'))
limpia(); abre(3); foto('antes'); ve(); toca('Reintentar', calla=True, espera=25); ve(); foto('despues'); print('\n'.join(l[:300] for l in subprocess.run(['adb', 'logcat', '-d'], capture_output=True, text=True, errors='replace').stdout.split('\n') if re.search(r'(?i)ssl|cert|handshake|trust|UnknownHost|okhttp|FileSystem|download', l))[-6000:])
