# widget-5 | tope=500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza(); capturas(); print('voz:', sh('settings', 'get', 'secure', 'voice_recognition_service'))
sh('input', 'keyevent', '3'); time.sleep(3); foto('widget'); ve(60, 20)
def w(q): return [n for n in dump() if re.match('(?i)' + q, n['t'])]
for frio in (False, True):
    if frio: mata()
    sh('input', 'keyevent', '3'); time.sleep(2)
    for k in range(4):
        Y = w('talk to nido|hablar con nido|falar')
        if Y: break
        sh('input', 'swipe', str(int(W*.8)), str(H//2), str(int(W*.2)), str(H//2), '300'); time.sleep(1.5)
    print('   botón:', [(n['t'], n['b']) for n in Y])
    if Y: pulsa(*centro(Y[0]['b']), e=12 if frio else 7); foto('hablar-frio' if frio else 'hablar'); ve(420, 16)
    if frio: X = w('Ver el dictado de NIDO'); X and pulsa(*centro(X[0]['b']), e=4); foto('ajustes-voz'); ve(100, 16)
    else: toca('Cerrar', calla=True)
print('== página de mano en mano'); pestana('chat'); cajon(T('chatScreen.drawerItems.handoff')); foto('pasar'); tocaid('handoff-give', espera=6); foto('pasar-2'); ve(260, 24)
