# letra3 | tope=3300
import sys; sys.path.insert(0, "/tmp/t")
from lib import *
N = {'es': 'Español', 'en': 'English', 'pt': 'Português'}
def paso2(l, cual):
    """Del paso 1 al 2 en un idioma, y baja hasta la recomendación."""
    for _ in range(8):
        X = [x for x in busca(N[l]) if H * .06 < x['b'][1] < x['b'][3] < H * .72]
        if X: pulsa(*centro(X[0]['b']), e=2.5); break
        desliza(.55, .35)
    for _ in range(5):
        if toca(T('setupWizard.step1.continue', l), calla=True, espera=2): break
        desliza()
    foto(cual + '-paso2'); q = T('setupWizard.step2.modelRecommendedForDevice', l)
    for _ in range(9):
        X = [x for x in busca(T('recommendedModel.why', l)) if x['b'][1] < x['b'][3] < H * .88]
        if X: break
        desliza(.62, .4)
    foto(cual); d = dump(); print(cual, bool(X), [t for t in textos(d) if 'Gemma' in t or 'Qwen' in t]); revisa(d, cual)
    for _ in range(3): desliza(.62, .4)
    foto(cual + '-abajo'); toca(T('setupWizard.step2.back', l), calla=True, espera=2) or (arriba(4), toca(T('setupWizard.step2.back', l)))
    arriba(5)
def ajuste(palabra, clave=None):
    """Va a Ajustes, busca y deja a la vista."""
    pestana('settings'); arriba(2)
    c = caja()
    if c and escribe(palabra): sh('input', 'keyevent', '111'); time.sleep(2)
def interruptor(titulo, quiero=True):
    sinteclado(); time.sleep(.8)
    for _ in range(6):
        N = [x for x in dump() if titulo.lower() in x['t'].lower() and x['b'][3] < H * .84]
        if N: break
        desliza(.7, .45)
    else: print('  (sin interruptor: ' + titulo + ')'); return None
    fila = N[0]['b']; S = [x for x in N if x['c']] or [x for x in dump() if x['cls'] == 'Switch' and x['b'][1] < fila[3] and x['b'][3] > fila[1]] or N
    antes = S[0]['ck']
    for i in range(3):
        S = [x for x in busca(titulo, True) if x['c'] and x['b'][3] < H * .86]
        if not S or S[0]['ck'] == quiero: break
        pulsa(*centro(S[0]['b']), e=2.5)
    print('   toques:', i, 'quedó:', S[0]['ck'] if S else '?', S[0]['b'] if S else '', 'teclado:', teclado()); return antes
def capturas():
    """La app no deja hacer capturas mientras no se permita: se permite para poder verla."""
    ajuste(norm(T('settings.screenCaptureTitle')).split()[1]); print('capturas antes:', interruptor(T('settings.screenCaptureTitle')))
    d = dump(); print('   diálogo:', textos(d, 120)[-6:])
    B = [x for x in d if x['c'] and re.match(r'(?i)(permitir|allow|activar|turn on|ativar|s[ií]\b|yes|sim|confirm|aceptar|ok$)', x['t']) and x['cls'] == 'Button']
    if B: pulsa(*centro(B[-1]['b']), e=2)
    foto('capturas'); pestana('chat')

def cierra():
    """El cartel de ideas tapa las pestañas: se cierra con su botón."""
    for _ in range(4):
        if not any(toca(q, calla=True, espera=1.5) for q in ('Cerrar', 'Close', 'Fechar')): break

sh('settings', 'put', 'system', 'font_scale', '2.0'); time.sleep(3); mata(); sh('am', 'start', '-n', A); time.sleep(10); entra()
for _ in range(9):
    X = [x for x in busca(T('setupWizard.step1.continue')) if x['c'] and H * .15 < x['b'][1] < x['b'][3] < H * .72]
    if X: pulsa(*centro(X[0]['b']), e=3); break
    desliza(.6, .35)
foto('dos'); ve(60); print(toca(T('setupWizard.step2.startDownload'), espera=4)); foto('tres')
for k in range(4): desliza(.62, .35); foto('tres-' + str(k)); revisa(dump(), 'tres')
fin = esperar(lambda: hay(T('setupWizard.step4.startChatting')) or hay(T('tabs.library')), 420, 5); foto('cuatro'); ve(); revisa(dump(), 'cuatro')
for k in range(2): desliza(.62, .35); foto('cuatro-' + str(k))
sh('settings', 'put', 'system', 'font_scale', '1.0')
