# reconexion | tope=1500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
def mira(): 
    for s in (UNO, DOS): en(s); print('  ', [t for t in textos(ancho=90) if re.search('alcance|cola|entregado|Este espera|conect', t)][:6])
print(sh('date')); mira()
en(UNO); pestana('nido'); conversa(); time.sleep(3); en(DOS); 
for i in range(4): time.sleep(20); mira()
print('== los dos con la pantalla NIDO en Enlace'); 
for s in (UNO, DOS): en(s); atras(1); pestana('nido'); toca(T('nido.tabLink'), espera=2); foto('enlace'); ve(160)
time.sleep(30)
for s in (UNO, DOS): en(s); ve(120)
print('== Conectar a mano'); en(UNO); toca(T('nido.tabContacts'), espera=2); x = baja_a('Conectar con NIDO'); x and pulsa(*centro(x['b']), e=20); foto('a-mano'); ve(120); toca(T('nido.tabChats')); conversa(); foto('tras-conectar'); ve(120)
for s in (UNO, DOS): en(s); print(subprocess.run("adb logcat -d | grep -iE 'ReactNativeJS.*(p2p|lan|bt|recon)|NidoLan|NidoBt|nsd' | tail -40 | cut -c1-260", shell=True, capture_output=True, text=True).stdout)
