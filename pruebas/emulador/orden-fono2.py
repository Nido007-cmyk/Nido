# menu-mascota | tope=1100
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
monta('es')
capturas()
for q in ('hola', 'cuanto es 245 * 38', 'que hago con una quemadura?', 'que hora es'): di(q, 60, n=2, calla=True); nuevo()
M = {'es': 'Historial de chats y atajos', 'en': 'Chat history and shortcuts', 'pt': 'Histórico de conversas e atalhos'}[LANG]
def txt(): return [(n['t'][:20], n['b'][1]) for n in dump() if n['t'] and n['b'][1] > 150][:14]
def prueba(escala):
    sh('settings', 'put', 'system', 'font_scale', escala); time.sleep(3); mata(); abre(); entra(); quita_avisos(); pestana('chat')
    c = [n['b'] for n in dump() if n['cls'].endswith('EditText')]; print('== letra', escala, 'caja', c)
    toca(M, espera=2.5)
    b = c[-1]; x, y = (b[0]+b[2])//2, (b[1]+b[3])//2
    antes = txt(); sh('input', 'swipe', str(x), str(y), str(x), str(y - 400), '350'); time.sleep(1.2)
    print('  desde encima de la caja', x, y, 'BAJÓ' if antes != txt() else 'NADA'); foto('l' + escala)
prueba('1.0'); 
prueba('1.3'); sh('settings', 'put', 'system', 'font_scale', '1.0')
print('== atajos con el dedo abajo'); cajon(T('chatScreen.drawerItems.memory')); foto('mi-memoria'); ve(60); atras()
print('== mascota'); pestana('chat'); nuevo(); foto('portada'); V = {'es': 'Vísteme', 'en': 'Dress me up', 'pt': 'Me vista'}[LANG]
if not toca(V, calla=True, espera=3): toca(T('chatHome.dress') if 'dress' in I[LANG].get('chatHome', {}) else V, espera=3)
foto('editor'); ve(80, 70); revisa(dump(), 'editor')
PEST = [n for n in dump() if n['c'] and n['cls'] in ('Button', 'ToggleButton', 'RadioButton', 'View', 'ViewGroup') and n['t']]
print('   piezas:', [n['t'][:24] for n in PEST][:60])
recorre('mascota', 5)
arriba(5); n = 0
for x in PEST:
    if x['t'] in ('Atrás', 'Back', 'Voltar', 'Guardar', 'Save'): continue
    if n >= 10: break
    if toca(x['t'], calla=True, espera=.9): n += 1; foto('toque-' + re.sub(r'\W+', '-', x['t'])[:18])
print('   tocadas', n); ve(80, 40); atras(1.5); foto('portada-vestida'); print('   en:', app(), textos(ancho=60)[:8])
