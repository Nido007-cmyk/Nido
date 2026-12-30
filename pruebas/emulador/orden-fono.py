# cajon-f3 | tope=600
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); sc = lambda: [x['t'][:22] + '@' + str(x['b'][1]) for x in dump() if x['t'] and x['b'][0] < W * .5 and x['b'][1] > H * .3][:3]
def prueba(n):
    print('==', n, sc())
    for x, a, b, ms in ((.4, .7, .4, 800), (.4, .7, .4, 800), (.4, .7, .4, 500), (.4, .7, .4, 1500), (.4, .7, .4, 250), (.4, .4, .7, 800), (.4, .4, .7, 250)):
        sh('input', 'swipe', str(int(W * x)), str(int(H * a)), str(int(W * x)), str(int(H * b)), str(ms)); time.sleep(1.2); print('  ', a, b, ms, sc())
pestana('settings'); prueba('ajustes'); pestana('library'); prueba('biblioteca'); pestana('chat'); toca('Historial de chats y atajos', espera=2.5); prueba('menú')
print(sh('uptime'), sh('dumpsys', 'gfxinfo', P)[:900])
