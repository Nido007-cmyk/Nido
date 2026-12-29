# doble-9 | tope=1800
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); capturas(); pestana('chat'); sh('settings', 'put', 'system', 'font_scale', '2.0'); time.sleep(3); mata(); abre(); entra(); quita_avisos(); foto('doble-inicio'); ve(); revisa(dump(), 'doble-inicio')
print([(x['t'][:40],x['b'],x['c'],x['en']) for x in dump() if x['b'][1]<H*.2]); toca('Historial de chats y atajos', espera=2.5); foto('doble-cajon'); ve(); atras(1); abre(2)
for i in ('incoming.files.paper.title', 'chatScreen.drawerItems.talk', 'chatScreen.drawerItems.family', 'chatScreen.drawerItems.handoff', 'chatScreen.drawerItems.map'):
    if cajon(T(i)): recorre('doble-' + i.split('.')[-1], 3)
for p in ('emergency', 'library', 'nido', 'settings'): pestana(p); recorre('doble-' + p, 4)
sh('settings', 'put', 'system', 'font_scale', '1.0')
