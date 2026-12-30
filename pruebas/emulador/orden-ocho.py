# widget-6 | tope=300
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); raiz(); sh('logcat', '-c')
print(sh('am', 'start', '-a', 'android.intent.action.VIEW', '-n', P + '/expo.modules.nidolaunch.VoiceEntry', '--es', 'nido_action', 'voice', '-f', '0x30000000')[:300])
for k in range(4): time.sleep(2); print('   ', [t[:70] for t in textos(ancho=90)][:7])
foto('por-alias'); print([l.strip()[:200] for l in sh('dumpsys', 'activity', 'activities').split('\n') if 'Intent {' in l and 'nido' in l][:6]); toca('Fechar', calla=True) or toca('Cerrar', calla=True)
print(sh('dumpsys', 'package', P)[:0], [l.strip()[:160] for l in sh('dumpsys', 'package', P).split('\n') if 'oiceEntry' in l][:6])
sh('input', 'keyevent', '3'); time.sleep(2)
for k in range(4):
    Y = [n for n in dump() if re.match('(?i)talk to nido', n['t'])]
    if Y: break
    sh('input', 'swipe', str(int(W*.8)), str(H//2), str(int(W*.2)), str(H//2), '300'); time.sleep(1.5)
if Y: pulsa(*centro(Y[0]['b']), e=1); 
for k in range(4): time.sleep(1.5); print('   ', [t[:70] for t in textos(ancho=90)][:7])
foto('por-widget'); print([l.strip()[:220] for l in sh('dumpsys', 'activity', 'activities').split('\n') if 'Intent {' in l and 'nido' in l][:6])
ajuste('ditado'); foto('voz'); ve(90, 26); print([ (n['t'][:40], n['ck']) for n in dump() if n['cls'] in ('Switch', 'ToggleButton')])
