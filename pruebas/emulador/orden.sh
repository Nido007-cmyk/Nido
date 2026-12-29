# mascota-2
# Instala la app de la PR 888, pasa el primer arranque y fotografía a NIDO en el inicio y en su editor.
set -u
mkdir -p apks && ln -sf "$PWD/app-release.apk" apks/app-release.apk
git fetch -q origin mascota/en-la-app
for l in es en pt; do git show origin/mascota/en-la-app:src/i18n/locales/$l.json > /tmp/i18n-$l.json; done
cat > /tmp/manda.py <<'PY'
"""Deja cada foto como un check del commit (JPEG por debajo del tope de letras)."""
import base64, glob, json, os, subprocess
for f in sorted(glob.glob('/tmp/fs/*.png')):
    img = None
    for w, q in ((900, 62), (760, 55), (640, 48), (540, 40)):
        subprocess.run(['convert', f, '-resize', f'{w}x', '-quality', str(q), '/tmp/m.jpg'])
        b = base64.b64encode(open('/tmp/m.jpg', 'rb').read()).decode()
        if len(b) < 65000: img = b; break
    n = 'foto ' + os.path.basename(f)[:-4]
    body = {'name': n, 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral', 'output': {'title': n, 'summary': n, 'text': img or ''}}
    subprocess.run(['gh', 'api', '-X', 'POST', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-'], input=json.dumps(body), text=True, capture_output=True)
    print('enviada', n, len(img or ''))
PY
cd pruebas/emulador && APARATO=es python3 - <<'PY'
import sys, time
sys.path.insert(0, '.')
from lib2 import *
monta('es')
quita_avisos(); time.sleep(8); foto('inicio'); ve()
if not toca(T('mascot.dressMe')):
    pestana('settings'); toca(T('mascot.open'), parte=True)
time.sleep(6); foto('editor'); ve()
print('app en primer plano:', app())
for p in ('hat', 'object', 'scene', 'face'):
    if toca(T(f'mascot.parts.{p}')):
        time.sleep(2); foto('editor-' + p); ve(n=30)
        desliza(.8, .35); time.sleep(1.5); foto('editor-' + p + '-abajo'); ve(n=30)
        arriba(3)
# NIDO salta al tocarlo
toca(T('mascot.parts.hat')); time.sleep(1)
errores()
PY
python3 /tmp/manda.py
