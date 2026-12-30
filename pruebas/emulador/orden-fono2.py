# menu-mascota | tope=1100
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
monta('es')
capturas()
for q in ('hola', 'cuanto es 245 * 38', 'que hago con una quemadura?', 'que hora es'): di(q, 60, n=2, calla=True); nuevo()
M = {'es': 'Historial de chats y atajos', 'en': 'Chat history and shortcuts', 'pt': 'Histórico de conversas e atalhos'}[LANG]
def txt(): return [(n['t'][:20], n['b'][1]) for n in dump() if n['t'] and n['b'][1] > 150][:14]
def prueba(escala):
    sh('settings', 'put', 'system', 'font_scale', escala); time.sleep(3); mata(); abre(); entra(); quita_avisos(); pestana('chat')
    c = [n['b'] for n in dump() if n['cls'].endswith('EditText')]; print('== letra', escala, 'caja', c)
    toca(M, espera=2.5)
    b = c[-1]; x, y = (b[0]+b[2])//2, (b[1]+b[3])//2
    antes = txt(); sh('input', 'swipe', str(x), str(y), str(x), str(y - 400), '350'); time.sleep(1.2)
    print('  desde encima de la caja', x, y, 'BAJÓ' if antes != txt() else 'NADA'); foto('l' + escala)
prueba('1.0'); 
prueba('1.3'); sh('settings', 'put', 'system', 'font_scale', '1.0')
print('== atajos con el dedo abajo'); cajon(T('chatScreen.drawerItems.memory')); foto('mi-memoria'); ve(60); atras()
print('== mascota'); cajon(T('chatScreen.drawerItems.mascot') if 'mascot' in I[LANG]['chatScreen']['drawerItems'] else 'Tu mascota'); foto('editor'); ve(80, 60); recorre('mascota', 6)
