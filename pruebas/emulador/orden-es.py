# letra2 | tope=3300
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

subprocess.run('adb install -r -g apks/app-release.apk', shell=True); raiz(); permisos(); monta('es')
sh('settings', 'put', 'system', 'font_scale', '1.0'); time.sleep(3); mata(); abre(8); entra(); time.sleep(2); cierra(); capturas()
def idiomas(cual):
    ajuste('idioma'); time.sleep(1)
    for _ in range(12):
        X = [x for x in busca('English') if H * .15 < x['b'][1] < x['b'][3] < H * .84]
        if X: break
        desliza(.6, .45)
    foto(cual); print(cual, bool(X)); revisa(dump(), cual)
idiomas('ajustes-1'); sh('settings', 'put', 'system', 'font_scale', '2.0'); time.sleep(4); mata(); abre(8); entra(); time.sleep(2); cierra(); idiomas('ajustes-2'); mata()
sh("for f in $(find /data/data/" + P + "/files -iname '*qwen*.gguf'); do mv $f /data/local/tmp/; done")
def uno(l, cual):
    for _ in range(9):
        X = [x for x in busca(N[l]) if H * .15 < x['b'][1] < x['b'][3] < H * .7]
        Y = [x for x in busca('Português') if H * .15 < x['b'][1] < x['b'][3] < H * .72]
        if X and Y: pulsa(*centro(X[0]['b']), e=2.5); break
        desliza(.5, .35)
    foto(cual); revisa(dump(), cual)
for escala in ('1.0', '1.15', '1.3', '2.0'):
    sh('settings', 'put', 'system', 'font_scale', escala); time.sleep(4); mata(); sh('am', 'start', '-n', A); time.sleep(9); entra()
    uno('pt', escala + '-uno')
    if escala == '1.0': uno('en', '1.0-uno-en')
uno('es', '2.0-uno-es')
for _ in range(5):
    if toca(T('setupWizard.step1.continue'), calla=True, espera=2): break
    desliza()
foto('2.0-dos'); toca(T('setupWizard.step2.startDownload'), espera=4); foto('2.0-tres')
for k in range(4): desliza(.62, .35); foto('2.0-tres-' + str(k))
esperar(lambda: hay(T('setupWizard.step4.startChatting')) or hay(T('tabs.library')), 400, 5); foto('2.0-cuatro'); ve(); revisa(dump(), 'cuatro')
for k in range(2): desliza(.62, .35); foto('2.0-cuatro-' + str(k))
sh('settings', 'put', 'system', 'font_scale', '1.0')
