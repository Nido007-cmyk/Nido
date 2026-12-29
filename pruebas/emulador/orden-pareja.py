# mira2 | tope=400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
def mira(k):
    print('--', k)
    for x in dump():
        if x['t'].strip() or x['sc'] or x['c']: print('   ', x['b'], x['cls'], 'SC' if x['sc'] else '', 'C' if x['c'] else '', x['id'][-24:], x['t'][:50])
en(UNO); mira('antes'); desliza(); mira('tras .75-.3'); desliza(.55, .25); mira('tras .55-.25'); sh('input', 'touchscreen', 'swipe', '360', '800', '360', '300', '900'); time.sleep(1); mira('lento'); print(sh('dumpsys', 'window', 'windows')[-1500:]); mata(); abre(6); mira('de nuevo'); desliza(.55, .25); mira('tras')
