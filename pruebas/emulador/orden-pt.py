# foto | tope=700
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
abre(); entra(); quita_avisos(); cartel('seguro', CARTAS['seguro']); medios(); u = uri('seguro'); print('uri', u, sh('id'), sh('content', 'query', '--uri', u))
def intenta(n, *a):
    limpia(); r = subprocess.run(['adb', 'shell', 'am start ' + ' '.join(a)], capture_output=True, text=True); print('##', n, (r.stdout + r.stderr)[-500:])
    for s in (1, 1, 2): time.sleep(s); print('   ', textos(ancho=130)[-9:])
    foto(n); L = subprocess.run(['adb', 'logcat', '-d'], capture_output=True, text=True, errors='replace').stdout.split('\n'); print('\n'.join('   L ' + l[:230] for l in L if re.search(r'(?i)permission|grant|nido|MediaProvider|SecurityEx|UriGrants', l))[-2500:])
intenta('solo-extra', f'-a android.intent.action.SEND -t image/jpeg --grant-read-uri-permission --eu android.intent.extra.STREAM {u} -n {A}')
intenta('con-dato', f'-a android.intent.action.SEND -t image/jpeg --grant-read-uri-permission -d {u} --eu android.intent.extra.STREAM {u} -n {A}')
sh('pm', 'grant', P, 'android.permission.READ_MEDIA_IMAGES'); intenta('con-permiso', f'-a android.intent.action.SEND -t image/jpeg -d {u} --eu android.intent.extra.STREAM {u} -n {A}')
print('== desde Fotos'); sh('am', 'start', '-a', 'android.intent.action.VIEW', '-t', 'image/jpeg', '-d', u); time.sleep(8); ve(); foto('visor')
for q in ('Continue', 'Not now', 'Skip', 'Got it', 'Use without an account', 'Turn off'): toca(q, calla=True, espera=2)
print(toca('Share', espera=5)); ve(); foto('hoja'); toca('NIDO', espera=6) or (desliza(.8, .3), toca('NIDO', espera=6)); entra(); ve(); foto('tras-hoja'); errores(6)
