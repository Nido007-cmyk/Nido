# voz-8 | tope=1200
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza(); corrector(True)
def puerta(q, n):
    print('--', n, q, manda(f'-n {A} --es nido_action {q}')[:120])
    for k in range(3): time.sleep(2); foto(f'{n}-{q}-{k}'); print('    ', [t[:50] for t in textos(ancho=60)][:9], '| manos libres:', hay('hands-free-end', id=True))
    tocaid('hands-free-end', calla=True); time.sleep(1)
nuevo(); puerta('voice', 'en-chat')
sh('input', 'keyevent', '3'); time.sleep(2); puerta('voice', 'desde-inicio')
pestana('settings'); puerta('voice', 'en-ajustes'); pestana('settings'); puerta('new_chat', 'en-ajustes')
pestana('settings'); sh('input', 'keyevent', '3'); time.sleep(2); puerta('voice', 'ajustes-detras')
mata(); puerta('voice', 'cerrada')
print('== nombres'); 
for n in ('desalojo', 'escuela', 'desalojo'):
    cartel(n, CARTAS[n]); medios(); print(n, uri(n), sh('content', 'query', '--uri', 'content://media/external/images/media', '--projection', '_id:_display_name')[-400:]); comparte(n); print('    ', textos(ancho=60)[:4]); atras(1.5)
