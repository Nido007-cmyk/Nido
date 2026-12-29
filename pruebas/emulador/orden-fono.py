# oscuro-f | tope=3500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza(); capturas(); sh('cmd', 'uimode', 'night', 'yes'); sh('settings', 'put', 'system', 'font_scale', '1.3'); time.sleep(3); mata(); abre(); entra(); quita_avisos(); familia(); documentos(); arreglos(); telefono(); papel(('escuela',)); traductor()
