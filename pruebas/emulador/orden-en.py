# vieja-siembra2 | tope=1800
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
atras(); mata(); monta(apk="vieja"); capturas(); nuevo(); di(Q['nota'], n=4); si(calla=True); di(Q['notas'], n=5); di(Q['mem'][0], n=4); di(Q['semanal'], n=6); si(calla=True); di(Q['avisos'], n=6)
di(Q['libre'], 240, n=5); foto('vieja-chat'); pestana('nido'); recorre('vieja-nido', 2); si(calla=True)
print(sh('dumpsys', 'package', P)[:0], re.findall(r'versionName=\S+|versionCode=\d+', sh('dumpsys', 'package', P)))
