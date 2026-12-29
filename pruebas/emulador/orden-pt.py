# traductor3 | tope=2400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
abre(); entra(); quita_avisos(); atras(); capturas()
if cajon(T('chatScreen.drawerItems.talk')):
    q = FRASES[LANG][0]; tocaid('talk-type', espera=2); foto('escribir'); escribe(q, 'talk-draft'); foto('teclado-tapa'); print('teclado', teclado(), [(x['t'], x['b']) for x in dump() if x['id'].endswith('talk-send')]); atras(1); tocaid('talk-send', calla=True); time.sleep(20); foto('primera'); ve(); tocaid('talk-close')
