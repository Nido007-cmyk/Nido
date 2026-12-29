# salud | tope=300
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
for c in (['adb', 'devices', '-l'], ['adb', 'shell', 'uptime; df /data | tail -1; getprop sys.boot_completed; pm list packages nido; ps | grep -E "dex|nido|system_server"'], ['adb', 'shell', 'cat /proc/meminfo | head -4']):
    try: r = subprocess.run(c, capture_output=True, text=True, timeout=60); print(r.stdout[-900:], r.stderr[-300:])
    except Exception as e: print(e)
print(subprocess.run('ps aux | grep -E "adb|qemu" | cut -c1-160; free -m; nproc', shell=True, capture_output=True, text=True).stdout)
