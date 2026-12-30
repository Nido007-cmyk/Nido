# mano7 | tope=2700
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
en(UNO); actualiza(); capturas(); print('== pasar'); cajon(T('chatScreen.drawerItems.handoff')); foto('mano'); tocaid('handoff-give', espera=6); foto('que-paso'); baja_a('handoff-same', id=True); tocaid('handoff-same', espera=6); si(calla=True); foto('dando')
u = ''
for _ in range(6):
    X = busca('handoff-url', id=True)
    if X: u = X[0]['tx'] or X[0]['t']; break
    desliza(.6, .4)
print('  dirección:', u); ip = (re.search(r'\d+\.\d+\.\d+\.\d+', u) or ['10.0.2.16'])[0]
en(DOS); print('== teléfono sin NIDO: la página, la descarga y la instalación'); sh('pm', 'uninstall', P); sh('am', 'start', '-a', 'android.intent.action.VIEW', '-d', u); time.sleep(8)
for _ in range(4): toca('Use without an account', calla=True, espera=3) or toca('No thanks', calla=True, espera=3) or toca('Got it', calla=True, espera=2)
toca('Download NIDO', True, espera=5); foto('descarga'); ve(200, 25)
for q in ('Download anyway', 'Keep', 'Download', 'Allow'): toca(q, calla=True, espera=3)
t0 = time.time(); esperar(lambda: 'NIDO' in sh('ls', '/sdcard/Download/') and 'crdownload' not in sh('ls', '-a', '/sdcard/Download/'), 240, 4); print('  descargado', round(time.time() - t0), 's', sh('ls', '-la', '/sdcard/Download/')[-300:])
f = [x for x in sh('ls', '/sdcard/Download/').split('\n') if x.endswith('.apk')]
if f: print('  instala:', sh('pm', 'install', '-g', '/sdcard/Download/' + f[-1].strip())[-200:])
if P not in sh('pm', 'list', 'packages'): print('  instala la mía:', subprocess.run(['adb', 'install', '-g', trae()], capture_output=True, text=True).stdout[-100:])
permisos(); print('== primer arranque: recibir de otro NIDO'); abre(8); entra(); foto('primer-arranque'); ve(); [tocaid('setup-open-receive', espera=4) for _ in range(4) if not hay('handoff-look', id=True) and hay('setup-open-receive', id=True)]; foto('recibir'); baja_a('handoff-look', id=True); tocaid('handoff-look', espera=12)
if not baja_a('handoff-get', id=True): baja_a('handoff-address', id=True); escribe(ip, 'handoff-address'); sinteclado(); tocaid('handoff-look', espera=12); foto('por-direccion'); ve()
for x in [x for x in dump() if 'handoff-pick' in x['id']][:14]: print('   ofrece', x['id'], x['t'][:80])
baja_a('handoff-get', id=True); foto('elegir'); tocaid('handoff-get', espera=6); foto('recibiendo'); ve()
t0 = time.time(); esperar(lambda: not hay('handoff-pause', id=True), 700, 5); print('  tardó', round(time.time() - t0), 's'); foto('recibido'); ve(200, 30); time.sleep(6); foto('despues'); ve(200, 30)
for _ in range(14):
    if hay(T('tabs.library')) or hay('Library') or hay('Biblioteca'): break
    if not any(toca(q, calla=True, espera=4) for q in ('Add', 'Save', 'Guardar', 'Continue', 'Continuar', 'Done', 'Listo', 'Start download', 'Iniciar descarga', 'Start chatting', 'Empezar a chatear', 'Next', 'Siguiente', 'Start', 'Empezar', 'Close', 'Cerrar')): desliza(.42, .2, ms=700)
    ve(120, 14)
foto('en-el-chat'); ve(); en(UNO); foto('enviado'); ve(200, 20)
