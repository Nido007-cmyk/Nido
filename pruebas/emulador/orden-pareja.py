# emparejar3 | tope=2000
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
for s in (UNO, DOS):
    en(s); foto('dialogo'); print('  ', si()); time.sleep(3); capturas(); pestana('nido'); toca(T('nido.tabContacts'), espera=2); recorre('contactos', 6)
en(UNO); arriba(3); x = baja_a('Conectar con NIDO'); x and pulsa(*centro(x['b']), e=12); foto('conectando'); ve(120)
en(DOS); foto('conectado2'); ve(120)
for s in (UNO, DOS):
    en(s); toca(T('nido.tabContacts'), espera=1.5); x = baja_a('Verificar la huella de NIDO'); x and pulsa(*centro(x['b']), e=2); foto('verificar'); ve(500); print('  ', si())
en(UNO); toca(T('nido.tabLink'), espera=2); recorre('enlace', 5)
en(UNO); conversa(); foto('conversacion'); ve(); manda_mensaje('Hola desde el uno'); time.sleep(6); foto('enviado'); ve(120)
en(DOS); conversa(); foto('recibido'); ve(); manda_mensaje('Recibido, estoy en casa'); time.sleep(6); foto('respuesta'); ve(120)
en(UNO); foto('vuelta'); ve(120)
