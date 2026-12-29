# traductor-pt4 | tope=2600
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
abre(); entra(); quita_avisos(); atras(1); atras(1); abre(); entra(); corrector(False); traductor(FRASES['pt'] + ('Ela disse que eles vão chegar amanhã às oito', 'Você precisa assinar aqui e trazer sua identidade'), pares=2); saber(); respaldo(); corrector(True)
