"""Dos teléfonos a la vez: se elige cuál con en(). """
import os
from casos import *
import lib
UNO, DOS = 'emulator-5554', 'emulator-5556'
def en(s): os.environ['ANDROID_SERIAL'] = s; print('-- teléfono', 1 if s == UNO else 2)
def aceptar_nido():
    pestana('nido'); time.sleep(2)
    for _ in range(4):
        if toca(T('nido.termsAccept'), calla=True, espera=2.5): break
        desliza(.7, .35)
    ve(200)
def baja_a(t, parte=False, veces=9, id=False):
    for _ in range(veces):
        N = [x for x in busca(t, parte, id=id) if x['b'][3] < H * .9 and x['b'][1] > 60 and x['b'][3] > x['b'][1]]
        if N: return N[-1]
        desliza(.7, .42)
def mi_codigo():
    """Copia el código propio y lo pega en su propia caja para leerlo (y ver el aviso de «ese es tu código»)."""
    toca(T('nido.tabContacts'), espera=2); arriba(3); foto('mi-codigo'); ve(200)
    x = baja_a(T('nido.copyCode'))
    if not x: print('  (sin copiar)'); return ''
    pulsa(*centro(x['b']), e=1.5); foto('copiado'); ve(120, 8)
    baja_a(T('nido.pairButton')); c = caja()
    if not c: print('  (sin caja)'); return ''
    pulsa(*centro(c['b']), e=1); sh('input', 'keyevent', '279'); time.sleep(1.2); cod = (caja() or {}).get('tx', ''); print('   código:', len(cod), cod[:24] + '…')
    sinteclado(); toca(T('nido.pairButton'), espera=3); foto('mi-propio-codigo'); ve(160, 12); return cod
def empareja(cod):
    toca(T('nido.tabContacts'), espera=2); baja_a(T('nido.pairButton')); c = caja(); pulsa(*centro(c['b']), e=1)
    if c['tx']: sh('input', 'keycombination', '113', '29'); sh('input', 'keyevent', '67')
    for k in range(0, len(cod), 80): sh('input', 'text', "'" + cod[k:k + 80] + "'")
    time.sleep(1); print('   pegado igual:', (caja() or {}).get('tx') == cod); sinteclado(); toca(T('nido.pairButton'), espera=5); foto('emparejar'); ve(260, 20)
    if hay(T('nido.pairReplaceAction')):
        toca(T('nido.pairReplaceAction'), espera=2); ve(260, 20); toca(T('nido.pairReplaceAction'), espera=5); print('   REEMPLAZADO'); ve(260, 20)
def manda_mensaje(s):
    c = caja(); 
    if not c: print('  (sin caja de mensaje)', textos(ancho=60)[:8]); return
    escribe(s); d = dump(); B = [x for x in d if x['c'] and x['t'] in (T('nido.sendMessage'),)]
    pulsa(*centro(B[-1]['b']), e=2) if B else print('  (sin enviar)')
def conversa(nombre='NIDO'):
    toca(T('nido.tabChats'), espera=2); X = [x for x in dump() if x['c'] and x['t'].startswith(nombre + ',') and x['b'][3] < H * .95]
    print('   chats:', [(x['t'][:60], x['b']) for x in X]); X and pulsa(*centro(X[0]['b']), e=2)
