# cajon-o6 | tope=400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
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
t = subprocess.run(['adb', 'shell', 'dumpsys', 'activity', 'am.nido.app/.MainActivity'], capture_output=True, text=True).stdout
i = t.find('View Hierarchy'); ls = t[i:].splitlines(); print(len(ls))
k = [j for j, l in enumerate(ls) if 'drawer-scroll' in l or 'EditText' in l or 'ReactScrollView' in l]; print(k)
# de cada uno, la cadena de padres
for j in k[:6]:
    s = len(ls[j]) - len(ls[j].lstrip()); print('--', j, ls[j].strip()[:200])
    for q in range(j - 1, -1, -1):
        e = len(ls[q]) - len(ls[q].lstrip())
        if e < s: print('   ', q, ls[q].strip()[:150]); s = e
prueba('1.3'); sh('settings', 'put', 'system', 'font_scale', '1.0')
