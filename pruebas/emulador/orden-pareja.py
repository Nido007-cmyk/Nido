# instalar | tope=400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo2:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
import threading
print(subprocess.run('ls -la apks/*; df -h / | tail -1; adb -s emulator-5554 shell df -h /data | tail -1', shell=True, capture_output=True, text=True).stdout)
for s in ('emulator-5554', 'emulator-5556'):
    r = subprocess.run(['adb', '-s', s, 'install', '-r', '-g', 'apks/apk-nueva/app-release.apk'], capture_output=True, text=True); print(s, r.returncode, (r.stdout + r.stderr)[-600:])
    if 'Success' not in r.stdout: r = subprocess.run(['adb', '-s', s, 'install', '--no-streaming', '-r', 'apks/apk-nueva/app-release.apk'], capture_output=True, text=True); print(s, r.returncode, (r.stdout + r.stderr)[-600:])
