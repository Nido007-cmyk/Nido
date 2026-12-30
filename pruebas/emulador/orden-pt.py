# mascota-pt | tope=500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza()
ajuste('mascote'); ve(60, 20); toca(I[LANG]['mascot']['open'], espera=3); foto('editor'); ve(80, 60); revisa(dump(), 'editor')
for q in ('Roupa', 'Chapéu', 'Na mão', 'Rosto', 'Broto', 'Detalhe', 'Luz', 'Olhos', 'Lã'): print(q, toca(q, calla=True, espera=.9)); foto('p-' + q)
ve(80, 60); atras(); pestana('chat')
print('== fechas'); cajon(T('chatScreen.drawerItems.family') if 'family' in I[LANG]['chatScreen']['drawerItems'] else 'Os meus'); foto('os-meus'); print([t for t in textos(ancho=90)][:20]); toca('A mochila', True, espera=2); foto('mochila'); print([t for t in textos(ancho=110) if re.search('enceu|ence|Bom|lida', t)])
