# traductor2 | tope=2400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
abre(); entra(); quita_avisos(); capturas(); traductor(pares=2)
cajon(T('chatScreen.drawerItems.family')); foto('los-mios'); tocaid('family-card'); foto('ficha'); atras(); tocaid('family-plan'); foto('plan'); atras(); tocaid('family-kit'); foto('mochila'); atras(); tocaid('family-safe'); foto('estoy-bien'); atras(); atras()
pestana('emergency'); foto('emergencia')
