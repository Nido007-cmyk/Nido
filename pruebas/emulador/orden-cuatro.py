# arbol | tope=120
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
for ex in ('', '--ez android.content.extra.SHOW_ADVANCED true', '--ez android.provider.extra.SHOW_ADVANCED true'):
    sh('am', 'force-stop', 'com.android.documentsui'); print('==', ex, sh(*('am start -a android.intent.action.OPEN_DOCUMENT_TREE ' + ex).split())[:200]); time.sleep(4); toca('Show roots', calla=True, espera=2); foto('arbol'); ve(60, 20); atras(); atras()
