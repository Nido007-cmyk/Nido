# cajon-f5 | tope=400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); sh('settings', 'put', 'system', 'font_scale', '1.3'); time.sleep(3); mata(); abre(); entra(); quita_avisos(); pestana('chat')
toca('Historial de chats y atajos', espera=2.5); foto('menu')
x, y = int(W * .4), int(H * .7)
for n in dump():
    b = n['b']
    if b[0] <= x <= b[2] and b[1] <= y <= b[3]: print('  ', n['cls'], n['id'][-30:], n['t'][:40], b, 'c' if n['c'] else '')
sh('input', 'motionevent', 'DOWN', str(x), str(y)); time.sleep(.3); foto('dedo-abajo')
for k in range(1, 13): sh('input', 'motionevent', 'MOVE', str(x), str(y - 25 * k)); 
foto('arrastrado'); sh('input', 'motionevent', 'UP', str(x), str(y - 300)); time.sleep(1); foto('suelto')
print([(n['t'][:30], n['b']) for n in dump() if n['t']][:14])
sh('input', 'tap', str(x), str(y)); time.sleep(2); foto('toque'); ve(50, 12); sh('settings', 'put', 'system', 'font_scale', '1.0')
