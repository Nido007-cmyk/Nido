# mano2 | tope=3300
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
for s in (UNO, DOS): en(s); actualiza(); capturas()
en(DOS); abre(); entra(); quita_avisos(); print('== hacer sitio en el 2: quitar un modelo o paquete')
pestana('library'); toca(T('library.tabPacks')); arriba(5); recorre('paquetes', 5, fotos=False)
R = T('catalogItemCard.removeAssetButton')
for _ in range(9):
    if hay(R) or hay(T('catalogItemCard.deleteAccessibility')): break
    desliza(.7, .4)
print('  quitar:', toca(R, calla=True, espera=2) or toca(T('catalogItemCard.deleteAccessibility'), calla=True, espera=2)); foto('quitar'); ve(200, 12); print('  ', si(calla=True)); foto('quitado')
en(UNO); abre(); entra(); quita_avisos(); print('== pasar'); cajon(T('chatScreen.drawerItems.handoff')); foto('mano'); ve(); revisa(dump(), 'mano en mano')
tocaid('handoff-give', espera=6); foto('que-paso'); ve(); revisa(dump(), 'dar'); baja_a('handoff-same', id=True); tocaid('handoff-same', espera=6); si(calla=True); foto('dando'); recorre('dando', 4); arriba(4)
u = ''
for _ in range(6):
    X = busca('handoff-url', id=True)
    if X: u = X[0]['tx'] or X[0]['t']; break
    desliza(.6, .4)
print('  dirección:', u); ip = (re.search(r'\d+\.\d+\.\d+\.\d+', u) or ['10.0.2.15'])[0]; print(sh('ip', 'addr', 'show', 'wlan0')[-200:])
en(DOS); print('== recibir'); cajon(T('chatScreen.drawerItems.handoff')); tocaid('handoff-receive', espera=2); foto('recibir'); recorre('recibir', 3); baja_a('handoff-look', id=True); tocaid('handoff-look', espera=12); foto('buscar'); ve()
if not baja_a('handoff-get', id=True): baja_a('handoff-address', id=True); escribe(ip, 'handoff-address'); sinteclado(); tocaid('handoff-look', espera=12); foto('por-direccion'); ve()
for x in [x for x in dump() if 'handoff-pick' in x['id']][:6]: print('   ofrece', x['id'], x['t'][:80])
baja_a('handoff-get', id=True); foto('elegir'); tocaid('handoff-get', espera=6); foto('recibiendo'); ve()
t0 = time.time(); esperar(lambda: not hay('handoff-pause', id=True), 500, 5); print('  tardó', round(time.time() - t0), 's'); foto('recibido'); recorre('recibido', 2)
en(UNO); foto('enviado'); ve(200, 20)
en(DOS); print('== la página en el navegador'); print(sh('am', 'start', '-a', 'android.intent.action.VIEW', '-d', u)[-150:]); time.sleep(8)
for _ in range(4): toca('Use without an account', calla=True, espera=3) or toca('No thanks', calla=True, espera=3) or toca('Got it', calla=True, espera=2)
foto('pagina'); ve(200, 25)
en(UNO); baja_a('handoff-stop', id=True); tocaid('handoff-stop', espera=3); foto('terminado'); ve(100)
