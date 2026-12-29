# vieja-siembra3 | tope=2600
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
atras(); atras(); mata(); monta(apk="vieja"); capturas(); nuevo(); di(Q['nota'], n=4); si(calla=True); di(Q['mem'][0], n=4); di(Q['semanal'], n=6); si(calla=True)
di(Q['libre'], 240, n=5); foto('vieja-chat'); print(re.findall(r'versionName=\S+|versionCode=\d+', sh('dumpsys', 'package', P)))
print('== se actualiza encima'); r = subprocess.run(['adb', 'install', '-r', 'apks/apk-nueva/app-release.apk'], capture_output=True, text=True); print((r.stdout + r.stderr)[-200:]); abre(6); entra(); quita_avisos(); foto('nueva-abre'); ve(300)
nuevo(); di(Q['notas'], n=5); di(Q['mem'][1], n=4); di(Q['avisos'], n=6); foto('datos-siguen'); print(re.findall(r'versionName=\S+|versionCode=\d+', sh('dumpsys', 'package', P)))
cajon(T('chatScreen.drawerItems.talk')); foto('traductor-tras-actualizar'); tocaid('talk-close')
