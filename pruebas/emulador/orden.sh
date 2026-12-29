# mascota-5
# Busca en Ajustes, permite capturas, abre el editor desde Ajustes y fotografía a NIDO.
set -u
rm -rf /tmp/fs
cd pruebas/emulador && APARATO=es python3 - <<'PY'
import sys, time
sys.path.insert(0, '.')
from lib2 import *
def limpio():
    for _ in range(5):
        time.sleep(2)
        if not quita_avisos(): break
def busca_ajustes(palabra):
    E = [x for x in dump() if x['cls'] == 'EditText']
    print('cajas:', [(x['t'][:30], x['b']) for x in E])
    if not E: return False
    pulsa(*centro(E[0]['b']), e=1); sh('input', 'keyevent', 'KEYCODE_MOVE_END')
    for _ in range(30): sh('input', 'keyevent', 'KEYCODE_DEL')
    sh('input', 'text', palabra); time.sleep(2); sinteclado(); time.sleep(1); return True
def interruptor(titulo, quiero):
    d = dump(); N = [x for x in d if x['t'].startswith(titulo)]
    if not N: print('  (sin fila:', titulo, ')'); return None
    y = centro(N[0]['b'])[1]
    S = sorted([x for x in d if x['cls'] == 'Switch'], key=lambda x: abs(centro(x['b'])[1] - y))
    if not S: print('  (sin interruptor)'); return None
    print('  ', titulo[:40], 'estaba', S[0]['ck'])
    if S[0]['ck'] != quiero: pulsa(*centro(S[0]['b']), e=2)
    return True
mata(); abre(4); limpio(); pestana('settings'); time.sleep(2); limpio()
print('titulo capturas:', T('settings.screenCaptureTitle'))
busca_ajustes('captura'); ve(n=25)
interruptor(T('settings.screenCaptureTitle'), True)
busca_ajustes('mascota'); ve(n=25)
toca(T('mascot.open'), parte=True); time.sleep(6); limpio(); ve(n=25)
foto('editor')
interruptor(T('mascot.hide.title'), False); time.sleep(2); foto('editor-visible')
pulsa(W // 2, int(H * .25), e=.3); foto('editor-salta'); time.sleep(2)
for p in ('hat', 'object', 'face'):
    if toca(T(f'mascot.parts.{p}')):
        time.sleep(2); foto('editor-' + p)
toca(T('mascot.parts.hat')); time.sleep(1.5); toca('Sombrero: Campo'); time.sleep(3); foto('editor-con-sombrero-de-campo')
toca(T('mascot.parts.object')); time.sleep(1.5); toca('En la mano: Taza'); time.sleep(3); foto('editor-con-taza')
atras(2); atras(2); limpio(); pestana('chat'); time.sleep(5); foto('inicio-vestido'); ve(n=12)
errores()
PY
python3 /tmp/manda.py
