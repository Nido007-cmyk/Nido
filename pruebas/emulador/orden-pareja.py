# mensajes | tope=2400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
en(DOS); capturas(); pestana('nido')
for s in (UNO, DOS): en(s); toca(T('nido.batteryHintLater'), calla=True)
en(UNO); pestana('nido'); conversa(); foto('conversacion'); ve(); revisa(dump(), 'conversación'); manda_mensaje('Hola desde el uno'); time.sleep(5); foto('enviado'); ve(120)
en(DOS); conversa(); foto('recibido'); ve(); manda_mensaje('Recibido, estoy en casa'); time.sleep(5); foto('respuesta'); ve(120)
en(UNO); foto('vuelta'); ve(120)
print('== el dos se cierra: el mensaje espera y llega solo'); en(DOS); mata(); en(UNO); time.sleep(20); ve(60); manda_mensaje('Este espera a que vuelvas'); time.sleep(8); foto('en-cola'); ve(120)
en(DOS); abre(6); entra(); quita_avisos(); time.sleep(5); foto('dos-reabierto'); print('   avisos:', avisos_del_telefono()); pestana('nido'); 
for i in range(6):
    time.sleep(12); conversa() if not caja() else None
    if hay('Este espera', True): print('   LLEGÓ a los', 12 * (i + 1), 's'); break
foto('llego-solo'); ve(120); en(UNO); foto('entregado'); ve(120)
print('== aviso con la app detrás'); en(DOS); sh('input', 'keyevent', '3'); time.sleep(3); en(UNO); manda_mensaje('Mira el aviso'); time.sleep(8); en(DOS); print('   avisos:', avisos_del_telefono()); sh('cmd', 'statusbar', 'expand-notifications'); time.sleep(2); foto('cortina'); sh('cmd', 'statusbar', 'collapse')
print('== Estoy bien'); en(UNO); atras(); 
if cajon(T('chatScreen.drawerItems.family')): tocaid('family-safe', espera=2); recorre('estoy-bien', 3); arriba(2); S = [x for x in dump() if x['id'].endswith('safe-send')]; print(S and S[0]['t']); tocaid('safe-send', espera=5); foto('avisados'); ve()
en(DOS); abre(4); entra(); quita_avisos(); pestana('nido'); conversa(); time.sleep(4); foto('le-llega'); ve(200)
