# fechas-pt | tope=700
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza(); capturas()
print('== fechas'); cajon(T('chatScreen.drawerItems.family') if 'family' in I[LANG]['chatScreen']['drawerItems'] else 'Os meus'); foto('os-meus'); print([t for t in textos(ancho=90)][:20]); toca('A mochila', True, espera=2); foto('mochila'); print([t for t in textos(ancho=110) if re.search('enceu|ence|Bom|lida', t)])
nuevo(); foto('titulo'); cajon(T('chatScreen.drawerItems.memory')); atras(); toca('Histórico de conversas e atalhos', espera=2); print([t for t in textos(ancho=60)][:14]); foto('titulos')
