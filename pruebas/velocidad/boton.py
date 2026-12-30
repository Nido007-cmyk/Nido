"""El botón «Find the fastest way» de Ajustes, Modelos, visto funcionando."""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from medir import cierra, cuenta, di_, vel
monta('en', 'nueva'); abre(2); cierra()
escribe('Dame tres ideas para una tarde de lluvia')
esperar(lambda: any(e['k'] == 'carga' for e in vel()), 90, 2); di_('modelo cargado al escribir, sin enviar:', any(e['k'] == 'carga' for e in vel())); foto('escribiendo')
atras(); pestana('settings', 3); di_('AJUSTES', textos()[:25]); foto('ajustes')
for _ in range(12):
    if busca('AI models') and toca('AI models', n=-1, calla=True): break
    desliza()
for _ in range(40):
    X = busca('Find the fastest way')
    if X and centro(X[0]['b'])[1] < H * .72: break
    desliza(.7, .45 if not X else .58)
di_('BOTÓN', hay('Find the fastest way'), textos()[-25:]); foto('boton'); cuenta('boton')
t0 = time.time(); toca('Find the fastest way'); time.sleep(6); di_('TRABAJA', [x for x in textos() if 'Trying' in x]); foto('probando')
ok = esperar(lambda: hay('wins', parte=True) or hay('holding back', parte=True) or hay('could not', parte=True), 420, 5); time.sleep(1)
if not hay('wins', parte=True): desliza(.7, .5)
di_('RESULTADO', round(time.time() - t0), 's', textos()[-25:]); foto('resultado')
pestana('chat', 3); escribe('Escribe un poema corto sobre el mar'); foto('otra-vez'); errores(); cuenta('final')
