# widget-2 | tope=700
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza(); nuevo()
casos.CARTAS['cole' + str(int(time.time()))[-5:]] = CARTAS['escuela']; N = [k for k in CARTAS if k.startswith('cole')][-1]
print('== aviso desde un papel', N); cartel(N, CARTAS[N]); medios(); comparte(N); toca(T('incoming.files.paper.title')); espera_papel(); foto('papel-cole'); ve()
for _ in range(9):
    if tocaid('paper-remind', calla=True, espera=2): break
    desliza(.7, .45)
foto('aviso'); ve(); B = [x for x in dump() if 'paper-remind-' in x['id']]; print('   opciones:', [(x['id'], x['t']) for x in B])
if B: pulsa(*centro(B[0]['b']), e=1.5); foto('puesto'); ve()
print('   alarmas:', sh('dumpsys', 'alarm').count(P)); atras(1); atras(1); abre(); entra(); cajon(T('chatScreen.drawerItems.memory')); toca(T('memoryManager.tabs.reminders')); foto('en-mi-memoria'); ve(); atras()
print('== widget'); ajuste('widget'); print(tocaid('handy-widget', espera=4)); ve(40)
print(any(toca(q, calla=True, espera=3) for q in ('ADD AUTOMATICALLY', 'Add automatically', 'Añadir automáticamente', 'Añadir a la pantalla de inicio')))
sh('input', 'keyevent', '3'); time.sleep(3); foto('inicio')
def w(): return [(n['t'], n['b']) for n in dump() if n['t']]
for k in range(4):
    X = [n for n in dump() if re.search('(?i)hablar|emergencia|papel|pregunta', n['t'])]
    if X: break
    sh('input', 'swipe', str(int(W*.8)), str(H//2), str(int(W*.2)), str(H//2), '300'); time.sleep(1.5)
print('   widget:', [(n['t'], n['b'], n['c']) for n in X]); foto('widget')
NOMBRES = [n['t'] for n in X]
for q in NOMBRES:
    Y = [n for n in dump() if n['t'] == q]
    if not Y: continue
    pulsa(*centro(Y[0]['b']), e=6); foto('toco-' + re.sub(r'\W+', '-', q)[:20]); print('--', q, '→', app(), [t[:60] for t in textos(ancho=60)][:12], '| manos libres:', hay('hands-free-end', id=True)); 
    if hay('Permitir') or hay('ALLOW') or hay('Allow'): print('   permiso:', permisos()); time.sleep(4); foto('permiso'); print('   ', hay('hands-free-end', id=True), textos(ancho=60)[:12])
    tocaid('hands-free-end', calla=True); mata() if q == NOMBRES[0] else None; sh('input', 'keyevent', '3'); time.sleep(2)
    for k in range(3):
        if [n for n in dump() if n['t'] == q]: break
        sh('input', 'swipe', str(int(W*.8)), str(H//2), str(int(W*.2)), str(H//2), '300'); time.sleep(1.5)
if NOMBRES:
    Y = [n for n in dump() if n['t'] == NOMBRES[0]]
    if Y: pulsa(*centro(Y[0]['b']), e=9); foto('en-frio'); print('en frío:', app(), textos(ancho=60)[:12], hay('hands-free-end', id=True))
