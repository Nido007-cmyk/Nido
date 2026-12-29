# cajon | tope=500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
en(UNO); actualiza(); capturas(); mata(); abre(6); entra(); pestana('chat')
H1 = 'Historial de chats y atajos'
print('toca', toca(H1, espera=1)); 
for i in range(7):
    print(i, [(x['t'][:28], x['b'][1], x['b'][3]) for x in dump() if x['c'] and x['t']][:26]); foto('caj'); sh('input', 'swipe', '115', str(int(H * .7)), '115', str(int(H * .4)), '350'); time.sleep(.9)
