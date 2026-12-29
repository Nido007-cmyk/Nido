# papel-pt7 | tope=3500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
actualiza(); papel(('luzpt', 'desalojo', 'seguro')); aviso_papel(); documentos(); arreglos(); idioma('en'); idioma('pt'); panico()
