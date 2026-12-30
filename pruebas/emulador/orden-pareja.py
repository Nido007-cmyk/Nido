# mano8 | tope=500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
en(DOS); ve(120, 10); toca('Get started', espera=8); foto('empezar'); ve(200, 30)
for _ in range(8):
    if hay('Library'): break
    any(toca(q, calla=True, espera=4) for q in ('Next', 'Start', 'Start chatting', 'Continue', 'Skip')); ve(120, 14)
foto('chat'); ve(200, 30); sh('svc', 'wifi', 'disable'); sh('svc', 'data', 'disable'); print('sin red'); 
c = caja(); escribe('what do I do for a burn?'); any(toca(q, calla=True) for q in ('Send message',)); time.sleep(12); foto('responde'); ve(300, 20); sh('svc', 'wifi', 'enable'); sh('svc', 'data', 'enable')
