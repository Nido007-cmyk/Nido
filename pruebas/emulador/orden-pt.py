# nueva-pt | tope=3400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
abre(); entra(); quita_avisos(); print('app', re.findall(r'versionName=\S+', sh('dumpsys', 'package', P))); actualiza(); grupo('appearance'); baja_toca('Português', espera=3); respaldo(); amano(); papel(('luzpt', 'desalojo', 'seguro')); aviso_papel()
