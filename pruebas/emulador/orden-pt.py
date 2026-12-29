# puertas-pt | tope=1500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
abre(); entra(); quita_avisos()
def prueba(nombre, *a, antes='chat'):
    limpia()
    if antes == 'fuera': sh('input', 'keyevent', '3'); time.sleep(3)
    if antes == 'muerta': mata()
    r = subprocess.run(['adb', 'shell', 'am start ' + ' '.join(a)], capture_output=True, text=True); print('##', nombre, antes, (r.stdout + r.stderr).strip().replace('\n', ' | ')[:260])
    for s in (2, 3, 5):
        time.sleep(s); t = textos(ancho=60); print('   +', s, t[:7])
        if any(q in t for q in ('Abrir NIDO', 'Open NIDO', 'Abrir o NIDO')): print('   puerta'); entra()
    foto(nombre + '-' + antes); errores(6)
    print('  ', sh('logcat', '-d', '-t', '400', '-s', 'ActivityTaskManager:I', 'NidoLaunch:V')[-700:])
    atras(1) if not hay(T('tabs.library')) else None
    abre(2); entra(); pestana('chat')
cartel('seguro', CARTAS['seguro']); medios(); u = uri('seguro'); print('uri', u)
for antes in ('chat', 'fuera', 'muerta'):
    for q in ('emergency', 'new_chat', 'paper', 'p2p'): prueba(q, f'-n {A} --es nido_action {q}', antes=antes)
    prueba('foto', f'-a android.intent.action.SEND -t image/jpeg --grant-read-uri-permission --eu android.intent.extra.STREAM {u} -n {A}', antes=antes)
