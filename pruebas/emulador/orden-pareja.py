# tras-mano | tope=3500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
en(DOS); print('== tras recibir'); foto('recibido'); toca('Get started', espera=6)
for _ in range(10):
    if hay('Library') or hay('Biblioteca'): break
    if not any(toca(q, calla=True, espera=4) for q in ('Get started', 'Empezar', 'Start chatting', 'Next', 'Siguiente', 'Start', 'Continue')): break
foto('chat'); ve()
print('== chat del recién llegado'); LANG2 = [l for l in I if hay(I[l]['tabs']['library'])]; print(LANG2)


C = {}
for s in (UNO, DOS): en(s); print('lista', lista()); capturas(); aceptar_nido(); toca(T('nido.batteryHintLater'), calla=True); C[s] = mi_codigo()
for s, o in ((UNO, DOS), (DOS, UNO)): en(s); empareja(C[o]); print('  ', si()); time.sleep(4); foto('emparejado'); toca(T('nido.batteryHintLater'), calla=True); ve(200)
def estado():
    for s in (UNO, DOS): en(s); print('   ', [t for t in textos(ancho=110) if re.search('alcance|cola|entregado|confirmar|Este espera|conect|Conect', t)][:7])
print('== se conectan solos por Wi-Fi'); t0 = time.time()
for i in range(8):
    time.sleep(8); en(UNO); pestana('nido'); toca(T('nido.tabChats'), calla=True)
    if hay('al alcance', True): print('   AL ALCANCE SOLOS a los', round(time.time() - t0), 's'); break
estado(); en(UNO); foto('solos')
if not hay('al alcance', True): toca(T('nido.tabContacts')); x = baja_a('Conectar con NIDO'); x and pulsa(*centro(x['b']), e=14); foto('a-mano'); ve(120)
for s in (UNO, DOS): en(s); toca(T('nido.tabContacts'), espera=1.5); x = baja_a('Verificar la huella de NIDO'); x and pulsa(*centro(x['b']), e=2); foto('verificar'); print('  ', si())
print('== mensajes'); en(UNO); conversa(); foto('conversacion'); manda_mensaje('Hola desde el uno'); time.sleep(9); foto('entregado-sin-salir'); ve(120, 14)
en(DOS); conversa(); foto('recibido'); manda_mensaje('Recibido, estoy en casa'); time.sleep(9); foto('respuesta'); ve(120, 14)
print('== el dos se cierra y vuelve'); mata(); en(UNO); time.sleep(20); manda_mensaje('Este espera a que vuelvas'); time.sleep(8); foto('en-cola'); ve(120, 14)
en(DOS); abre(6); entra(); quita_avisos(); t0 = time.time(); print('   avisos:', avisos_del_telefono())
for i in range(14):
    time.sleep(8)
    if any('Este espera' in q or 'NIDO' in q for q in avisos_del_telefono()): print('   AVISO a los', round(time.time() - t0), 's', avisos_del_telefono()[:6])
    pestana('nido'); conversa() if not caja() else None
    if hay('Este espera', True): print('   LLEGÓ SOLO a los', round(time.time() - t0), 's'); break
foto('llego'); ve(120, 14); en(UNO); time.sleep(5); foto('entregado'); ve(120, 14)
print('== aviso con la app detrás'); en(DOS); sh('input', 'keyevent', '3'); time.sleep(3); en(UNO); manda_mensaje('Mira el aviso'); time.sleep(8); en(DOS); print('   avisos:', avisos_del_telefono()); sh('cmd', 'statusbar', 'expand-notifications'); time.sleep(2); foto('cortina'); sh('cmd', 'statusbar', 'collapse')
