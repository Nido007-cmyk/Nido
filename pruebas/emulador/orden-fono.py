# cajon-f4 | tope=700
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); sc = lambda: [x['t'][:18] + '@' + str(x['b'][1]) for x in dump() if x['t'] and x['b'][0] < W * .5 and x['b'][1] > H * .3][:2]
sh('settings', 'put', 'system', 'font_scale', '1.3'); time.sleep(3); mata(); abre(); entra(); quita_avisos(); pestana('chat'); time.sleep(40)
for v in range(2):
    toca('Historial de chats y atajos', espera=2.5); print('== menú, vuelta', v, sc())
    for a, b, ms in ((.7, .4, 350), (.7, .4, 350), (.65, .35, 350), (.6, .3, 350), (.6, .3, 800), (.5, .2, 800), (.7, .4, 800), (.7, .4, 200), (.4, .7, 350)):
        antes = sc(); sh('input', 'swipe', str(int(W * .4)), str(int(H * a)), str(int(W * .4)), str(int(H * b)), str(ms)); time.sleep(1.5); d = sc(); print('  ', a, b, ms, 'BAJÓ' if d != antes else 'NADA', d)
    atras(1.5)
sh('settings', 'put', 'system', 'font_scale', '1.0')
