# cajon-f2 | tope=700
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); sc = lambda: [x['t'][:30] for x in dump() if x['t'] and x['b'][0] < W * .5 and x['b'][1] > H * .3][:4]
for fs in ('1.3', '1.0'):
    sh('settings', 'put', 'system', 'font_scale', fs); time.sleep(3); mata(); abre(); entra(); quita_avisos(); pestana('chat'); print('== letra', fs, toca('Historial de chats y atajos', espera=2.5), sc())
    for x, a, b, ms in ((.16, .7, .4, 350), (.4, .7, .4, 350), (.4, .75, .3, 800), (.4, .6, .3, 200), (.16, .7, .4, 350)):
        sh('input', 'swipe', str(int(W * x)), str(int(H * a)), str(int(W * x)), str(int(H * b)), str(ms)); time.sleep(1.2); print('  ', x, a, b, ms, sc()); foto(f'{fs}-{x}-{ms}')
    atras(1)
print(sh('dumpsys', 'input_method')[:0], sh('dumpsys', 'window').count('NIDO')); errores()
