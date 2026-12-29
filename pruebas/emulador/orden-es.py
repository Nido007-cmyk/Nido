# gemma1 | tope=2400
import sys; sys.path.insert(0, "/tmp/t")
from lib import *
N = {'es': 'Español', 'en': 'English', 'pt': 'Português'}
def paso2(l, cual):
    """Del paso 1 al 2 en un idioma, y baja hasta la recomendación."""
    X = esperar(lambda: [x for x in busca(N[l]) if x['b'][1] < x['b'][3] < H * .8], 25) or []
    if X: pulsa(*centro(X[0]['b']), e=2)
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
subprocess.run('adb install -r -g apks/app-release.apk', shell=True); raiz(); permisos()
print(sh('getprop', 'ro.product.model'), sh('cat', '/proc/meminfo').split(chr(10))[0])
sh('am', 'start', '-n', A); time.sleep(12); entra()
for q in ('Allow', 'Permitir'): toca(q, calla=True)
foto('inicio'); ve()
for l in ('es', 'en', 'pt'): paso2(l, 'asistente-' + l)
sh('settings', 'put', 'system', 'font_scale', '2.0'); time.sleep(4); abre(6); paso2('es', 'asistente-doble')
sh('settings', 'put', 'system', 'font_scale', '1.0'); sh('pm', 'clear', P); time.sleep(2); monta('es')
def modelos(l, cual):
    pestana('settings'); arriba(6); G = I[l]['modelSetupScreen']['sections']['models']
    for _ in range(9):
        X = [x for x in busca(G) if 60 < x['b'][1] and x['b'][3] < H * .88]
        if X: break
        desliza(.7, .42)
    if not X: print('sin sección'); foto(cual); return
    pulsa(*centro(X[-1]['b']), e=2)
    for _ in range(14):
        X = [x for x in busca(T('recommendedModel.why', l)) if 100 < x['b'][1] < x['b'][3] < H * .86]
        if X: break
        desliza(.65, .45)
    foto(cual); d = dump(); print(cual, bool(X)); ve(); revisa(d, cual)
modelos('es', 'modelos-es')
sh('settings', 'put', 'system', 'font_scale', '2.0'); time.sleep(4); mata(); abre(); entra(); quita_avisos(); modelos('es', 'modelos-doble'); sh('settings', 'put', 'system', 'font_scale', '1.0')
