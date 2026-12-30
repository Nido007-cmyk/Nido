# widget-7 | tope=300
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); raiz(); pestana('chat')
di('que horas sao' if LANG == 'pt' else 'que hora es', 40, n=2)
print('== micrófono'); print(toca('Ditar por voz', calla=True, espera=3) or toca('Dictar por voz', calla=True, espera=3) or toca('Dictate by voice', calla=True, espera=3)); print('   ', [t[:90] for t in textos(ancho=90)][:10]); foto('mic')
for q in ('Fechar', 'Cerrar', 'OK', 'Entendido', 'Close'): toca(q, calla=True)
for a in ('voice', 'new_chat'):
    di('que horas sao' if LANG == 'pt' else 'que hora es', 40, n=1)
    print('==', a, sh('am', 'start', '-a', 'android.intent.action.VIEW', '-n', P + '/expo.modules.nidolaunch.VoiceEntry', '--es', 'nido_action', a, '-f', '0x30000000')[:200])
    for k in range(5): time.sleep(1); print('   ', [t[:60] for t in textos(ancho=90)][4:9], hay('hands-free-end', id=True))
    foto('alias-' + a)
    for q in ('Fechar', 'Cerrar', 'Close'): toca(q, calla=True)
print(subprocess.run('adb logcat -d | grep -iE "nido|ReactNative|voice|Speech" | tail -40', shell=True, capture_output=True, text=True).stdout)
