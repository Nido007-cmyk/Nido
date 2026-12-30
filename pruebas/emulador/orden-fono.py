# cajon-f | tope=700
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); sh('settings', 'put', 'system', 'font_scale', '1.3'); time.sleep(3); mata(); abre(); entra(); quita_avisos(); pestana('chat')
for k in range(3):
    print('toca', k, toca('Historial de chats y atajos', espera=2.5), hay('drawer-scroll', id=True), [(x['b']) for x in dump() if x['id'].endswith('drawer-scroll')])
    if hay('drawer-scroll', id=True): break
for k in range(6):
    foto('cajon-%d' % k); ve(40); sh('input', 'swipe', str(int(W * .16)), str(int(H * .7)), str(int(W * .16)), str(int(H * .4)), '350'); time.sleep(1)
atras(1); sh('settings', 'put', 'system', 'font_scale', '1.0')
