# papel3 | tope=2400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
abre(); entra(); print('-- compartir con las ideas a la vista'); cartel('escuela', CARTAS['escuela']); medios(); comparte('escuela'); foto('ideas-tapan'); ve(60); quita_avisos(); time.sleep(2); foto('sin-ideas'); ve(60)
capturas(); papel(('desalojo', 'escuela')); aviso_papel()
