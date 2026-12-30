# red | tope=100
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print(sh('settings', 'get', 'global', 'wifi_on'), sh('ip', 'link')[:900]); print(sh('svc', 'wifi', 'enable')); time.sleep(12)
print(sh('dumpsys', 'wifi')[:900]); print(sh('getprop')[:0], [l for l in sh('getprop').split('\n') if 'wifi' in l or 'wlan' in l or 'qemu' in l][:20]); print(sh('dumpsys', 'connectivity')[:1500])
