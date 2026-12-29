# capturas36 | tope=900
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
def seg(): 
    o = sh('dumpsys', 'window', 'windows'); return [re.sub(r'\s+', ' ', x)[:260] for x in re.findall(r'Window\{[^}]*team\.nido[^}]*\}|fl=[^\n]*SECURE[^\n]*', o)][:12]
abre(); entra(); quita_avisos(); print('inicio', seg()); foto('inicio')
ajuste('captur'); interruptor(T('settings.screenCaptureTitle'), False); foto('apagada'); print('apagada', seg())
interruptor(T('settings.screenCaptureTitle'), True); foto('encendida'); print('encendida', seg())
pestana('emergency'); foto('emergencia'); mata(); abre(); entra(); quita_avisos(); foto('reabierta'); print('reabierta', seg())
