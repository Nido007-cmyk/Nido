"""Manejo de la app por la pantalla, con cualquier tamaño y en cualquiera de sus tres idiomas."""
import html, json, os, re, subprocess, sys, time
P = 'team.nido.app'; A = P + '/.MainActivity'
AP = os.environ.get('APARATO', 'es'); LANG = AP if AP in ('es', 'en', 'pt') else 'es'
I = {l: json.load(open(f'/tmp/i18n-{l}.json')) for l in ('es', 'en', 'pt')}
def T(k, l=None, **v):
    """El texto de la app para una clave, en el idioma del aparato."""
    x = I[l or LANG]
    for p in k.split('.'): x = x[int(p)] if isinstance(x, list) else x[p]
    for a, b in v.items(): x = x.replace('{{' + a + '}}', str(b))
    return x
def sh(*a, t=90):
    try: return subprocess.run(['adb', 'shell', *a], capture_output=True, text=True, timeout=t, errors='replace').stdout
    except Exception: return ''
def raiz(): subprocess.run('adb root >/dev/null 2>&1; sleep 2; adb wait-for-device', shell=True)
_m = re.findall(r'(\d+)x(\d+)', sh('wm', 'size')); W, H = (int(_m[-1][0]), int(_m[-1][1])) if _m else (720, 1560)
_q = re.findall(r'density: (\d+)', sh('wm', 'density')); DP = (int(_q[-1]) if _q else 280) / 160
SDK = int(sh('getprop', 'ro.build.version.sdk').strip() or 35)
def dump(veces=5):
    x = ''
    for _ in range(veces):
        sh('rm', '-f', '/sdcard/u.xml'); sh('uiautomator', 'dump', '/sdcard/u.xml'); x = sh('cat', '/sdcard/u.xml')
        if '<node' in x: break
        time.sleep(.8)
    r = []
    for m in re.finditer(r'<node ([^>]*)>', x):
        a = {k: html.unescape(u or v) for k, u, v in re.findall(r"""([\w-]+)=(?:"([^"]*)"|'([^']*)')""", m[1])}
        b = [int(v) for v in re.findall(r'-?\d+', a.get('bounds', '[0,0][0,0]'))]
        s = lambda k: a.get(k) == 'true'
        r.append(dict(t=a.get('text') or a.get('content-desc') or '', tx=a.get('text', ''), d=a.get('content-desc', ''), id=a.get('resource-id', ''), b=b, c=s('clickable'),
                      cls=a.get('class', '').split('.')[-1], en=s('enabled'), sel=s('selected'), ck=s('checked'), sc=s('scrollable'), f=s('focused'), pk=a.get('package', '')))
    return r
def centro(b): return (b[0] + b[2]) // 2, (b[1] + b[3]) // 2
def pulsa(x, y, e=1.0): sh('input', 'tap', str(x), str(y)); time.sleep(e)
def busca(t, parte=False, d=None, id=False):
    d = dump() if d is None else d
    if id: N = [x for x in d if x['id'] == t or x['id'].endswith('/' + t)]
    else: N = [x for x in d if x['t'] and (t.lower() in x['t'].lower() if parte else x['t'].strip().lower() == t.strip().lower())]
    return [x for x in N if x['c']] or N
def toca(t, parte=False, n=0, espera=1.3, calla=False, id=False):
    N = busca(t, parte, id=id)
    if len(N) <= n:
        if not calla: print('  (NO ESTÁ: ' + t + ')')
        return False
    pulsa(*centro(N[n]['b']), e=espera); return True
def tocaid(i, n=0, espera=1.3, calla=False): return toca(i, n=n, espera=espera, calla=calla, id=True)
def hay(t, parte=False, id=False, d=None): return bool(busca(t, parte, d=d, id=id))
def esperar(cond, tope=60, paso=1.5):
    t0 = time.time()
    while time.time() - t0 < tope:
        r = cond()
        if r: return r
        time.sleep(paso)
    return None
def desliza(a=.75, b=.3, x=.5, ms=400, e=1.1): sh('input', 'swipe', str(int(W * x)), str(int(H * a)), str(int(W * x)), str(int(H * b)), str(ms)); time.sleep(e)
def arriba(n=6):
    for _ in range(n): desliza(.3, .85, ms=130, e=.35)
    time.sleep(.6)
def atras(e=1.3): sh('input', 'keyevent', '4'); time.sleep(e)
def teclado(): return bool(re.search(r'mInputShown=true' if SDK < 28 else r'mInputShown=true|mIsInputViewShown=true', sh('dumpsys', 'input_method')))
def sinteclado():
    if teclado(): sh('input', 'keyevent', '111' if SDK >= 28 else '4'); time.sleep(.8)
    if SDK >= 28 and 'mInputShown=true' in sh('dumpsys', 'input_method'): sh('input', 'keyevent', '4'); time.sleep(.8)
def textos(d=None, ancho=220, todo=False):
    v = []
    for x in (dump() if d is None else d):
        s = x['t'].strip().replace('\n', ' / ')
        if s and (todo or 0 <= x['b'][1] < H) and s not in v: v.append(s)
    v = [q for q in v if not any(q != o and q in o for o in v)]
    return [s[:ancho] for s in v]
def ve(ancho=160, n=60): print('   ', ' | '.join(textos(ancho=ancho)[:n]))
_f = [0]
def foto(n=None):
    n = n and re.sub(r'\s+', '-', n)
    _f[0] += 1; n = f'{_f[0]:02d}' + ('-' + n if n else '')
    os.makedirs('/tmp/fs', exist_ok=True)
    with open(f'/tmp/fs/{n}.png', 'wb') as o: subprocess.run(['adb', 'exec-out', 'screencap', '-p'], stdout=o, timeout=60)
def app():
    m = re.search(r'mCurrentFocus=.*? (\S+?)\}', sh('dumpsys', 'window')); return m[1] if m else '?'
def quita_avisos():
    for l in ('No mostrar de nuevo', "Don't show again", 'Não mostrar novamente', 'Não mostrar de novo', "No mostrar más", "Don't show again", "Não mostrar mais", 'Cerrar', 'Close', 'Fechar', 'Ahora no', 'Not now', 'Agora não', 'Entendido', 'Got it', 'Entendi', 'No mostrar de nuevo'):
        if toca(l, calla=True, espera=1): return True
    return False
def permisos():
    for q in ('POST_NOTIFICATIONS', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'RECORD_AUDIO', 'BLUETOOTH_CONNECT', 'BLUETOOTH_SCAN', 'BLUETOOTH_ADVERTISE', 'NEARBY_WIFI_DEVICES', 'READ_CONTACTS', 'READ_CALENDAR', 'WRITE_CALENDAR'):
        sh('pm', 'grant', P, 'android.permission.' + q)
def abre(espera=3):
    sh('am', 'start', '-n', A); time.sleep(espera)
    for _ in range(12):
        T_ = [x['t'] for x in dump()]
        for q in ('Abrir NIDO', 'Open NIDO', 'Abrir o NIDO', 'Continuar sin puerta', 'Continue without gate', 'Continuar sem proteção', 'Continuar sem bloqueio', 'Continuar sem porta'):
            if q in T_: toca(q, espera=2.5); return
        if T('tabs.library') in T_ or T('tabs.chat') in T_: return
        time.sleep(1)
def entra():
    """Pasa la puerta de «tu teléfono no tiene bloqueo», si está."""
    for q in ('Abrir NIDO', 'Open NIDO', 'Abrir o NIDO'):
        if toca(q, calla=True, espera=2.5): return True
    return False
def mata(): sh('am', 'force-stop', P); time.sleep(1)
def pestana(k, espera=2):
    sinteclado()
    for i in range(4):
        N = [x for x in busca(T('tabs.' + k)) if x['b'][1] > H * .8]
        if N: break
        if not entra() and not quita_avisos(): atras(1)
        if P not in app(): abre(2)
    if not N: print('  (sin pestaña ' + k + ')'); return False
    pulsa(*centro(N[-1]['b']), e=espera); return True
def norm(s): return re.sub(r'[^a-z0-9]+', ' ', s.lower().translate(str.maketrans('áàâãéêíóôõúüñç', 'aaaaeeiooouunc'))).strip()
def caja(i=None):
    E = [x for x in dump() if x['cls'] == 'EditText' and x['en'] and (i is None or x['id'].endswith(i))]
    return max(E, key=lambda x: x['b'][1]) if E else None
def teclea(s):
    s = s.translate(str.maketrans('áàâãéêíóôõúüñçÁÉÍÓÚÑÇ¿¡«»', 'aaaaeeiooouuncAEIOUNC    ')).replace("'", '').strip()
    for k in range(0, len(s), 90): sh('input', 'text', "'" + s[k:k + 90].replace(' ', '%s') + "'")
    time.sleep(.6); return s
def escribe(s, i=None):
    """Escribe en la caja y comprueba que quedó (adb no teclea acentos)."""
    for _ in range(3):
        c = caja(i)
        if not c: return False
        pulsa(*centro(c['b']), e=.8)
        if c['tx']:
            if SDK >= 31: sh('input', 'keycombination', '113', '29'); sh('input', 'keyevent', '67')
            else: sh('input', 'keyevent', '123'); sh('input', 'keyevent', *(['67'] * min(120, len(c['tx']) + 3)))
        q = teclea(s); c = caja(i)
        if c and norm(q) in norm(c['tx']): return True
    print('  (la caja quedó en: ' + (c['t'][:80] if c else '-') + ')'); return False
GEN = ('Detener la gen', 'Stop gen', 'Parar a ger', 'Pensando', 'Thinking')
def espera_respuesta(tope=170):
    t0 = time.time(); quieto = 0; antes = None; d = []
    while time.time() - t0 < tope:
        d = dump(); gen = not d or any(x['t'].startswith(GEN) for x in d); f = [x['t'] for x in d]
        quieto = quieto + 1 if (not gen and f == antes) else 0; antes = f
        if quieto >= 1: return d, time.time() - t0
        time.sleep(.4)
    print('  (sin terminar a los', tope, 's)'); return d, time.time() - t0
BOTON = ('Buena respuesta', 'Mala respuesta', 'Reportar', 'Escuchar', 'Copiar', 'Ir al final', 'Esta respuesta', 'Good response', 'Bad response', 'Report', 'Listen', 'Copy', 'Go to the end', 'This answer', 'Boa resposta', 'Resposta ruim', 'Denunciar', 'Ouvir', 'Ir para o fim', 'Esta resposta')
def di(s, tope=170, ancho=420, n=9, calla=False):
    if not caja(): pestana('chat')
    if not escribe(s): print('▶', s, '  SIN CAJA:', textos()[:5]); return []
    if not any(toca(q, espera=.6, calla=True) for q in ('Enviar mensaje', 'Send message', 'Enviar mensagem', 'Enviar como emergencia', 'Send as emergency', 'Enviar como emergência')): print('  sin botón de enviar'); return []
    d, seg = espera_respuesta(tope)
    pide = any(x['c'] and x['t'].strip() in ('Cancelar', 'Cancel', 'No', 'Não') for x in d)
    if pide: print('   (pide confirmar)')
    if teclado() and not pide: sinteclado(); d = dump()
    K = [k for k, x in enumerate(d) if norm(x['t']) and norm(s)[:40] == norm(x['t'])[:40]]; i = K[-1] if K else -1; r = []
    for x in d[i + 1:]:
        q = x['t'].strip().replace('\n', ' / ')
        if q and x['b'][1] < H * .87 and q not in r and not q.startswith(BOTON): r.append(q)
    r = [q for q in r if not any(q != o and q in o for o in r)]
    if not calla:
        print(f'▶ {s}  [{seg:.0f} s]' + ('' if K else '  (pregunta fuera de la vista)')); [print('     ', q[:ancho]) for q in r[:n]]
    return r
def nuevo():
    pestana('chat')
    any(toca(q, calla=True, espera=1.8) for q in ('Nuevo chat', 'New chat', 'Novo chat')) or print('  (sin Nuevo chat)')
MALO = re.compile(r'\{\{|\}\}|\bundefined\b|\bnull\b|\bNaN\b|\[object|^[a-z][A-Za-z]+(\.[a-z][A-Za-z0-9]+)+$')
def revisa(d, donde=''):
    """Fallos que se ven solos: claves sin traducir, huecos, botones mudos, textos fuera de la pantalla."""
    v = []
    for x in d:
        if x['pk'] and x['pk'] != P: continue
        if MALO.search(x['t'].strip()): v.append('TEXTO ROTO: ' + x['t'][:80])
        l, a, r, b = x['b']
        if x['c'] and not x['t'].strip() and r - l > 8 and b - a > 8:
            dentro = [y['t'] for y in d if y['t'].strip() and y['b'][0] >= l and y['b'][1] >= a and y['b'][2] <= r and y['b'][3] <= b]
            if not dentro and (r - l) < W * .95: v.append(f"BOTÓN MUDO {x['cls']} {x['id']} {x['b']}")
        if x['c'] and x['en'] and x['cls'] not in ('EditText', 'Switch') and x['t'].strip() and a > 0 and b > a and b < H * .92 and ((b - a) < 34 * DP or (r - l) < 34 * DP): v.append(f"BOTÓN PEQUEÑO {round((r-l)/DP)}x{round((b-a)/DP)} dp: {x['t'][:50]}")
        if x['tx'].strip() and (l < -2 or r > W + 2) : v.append(f"FUERA DE LA PANTALLA: {x['t'][:60]} {x['b']}")
    for q in dict.fromkeys(v): print('  ⚠', donde, q)
def recorre(nombre, maxi=9, ancho=240, fotos=True):
    """Baja por la pantalla entera: textos nuevos y una foto por tramo, y la revisa."""
    print('==', nombre); visto = set()
    for i in range(maxi):
        d = dump(); nuevos = [t for t in textos(d, ancho=ancho) if t not in visto]
        if i and not nuevos: break
        visto |= set(textos(d, ancho=ancho))
        if fotos: foto(nombre)
        revisa(d, nombre); print(f'  ·{i+1}· ' + ' | '.join(nuevos)); desliza()
def limpia(): subprocess.run(['adb', 'logcat', '-c'])
def errores(n=18):
    try: o = subprocess.run(['adb', 'logcat', '-d'], capture_output=True, text=True, errors='replace', timeout=60).stdout
    except Exception: return
    v = []; L = o.split('\n')
    for i, l in enumerate(L):
        if re.search(r' [EW] ReactNativeJS|FATAL EXCEPTION|ANR in|nido-notify|CrashGuard|Fatal signal|Process: team', l) and not re.search('deprecated|extracted', l):
            q = re.sub(r'^\S+ \S+ +\d+ +\d+ ', '', l)[:300]
            if 'FATAL' in q: q += ' || ' + ' || '.join(re.sub(r'^\S+ \S+ +\d+ +\d+ ', '', z)[:160] for z in L[i + 1:i + 7])
            if q not in v: v.append(q)
    for q in v[-n:]: print('  !', q)
    if not v: print('  (registro limpio)')
def pon(ruta):
    """Instala. En Android 7, «adb install» se queda colgado: se copia y se instala con pm."""
    try:
        if SDK >= 26: r = subprocess.run(['adb', 'install', '-r', '-g', ruta], capture_output=True, text=True, timeout=600)
        else:
            subprocess.run(['adb', 'push', ruta, '/data/local/tmp/n.apk'], capture_output=True, text=True, timeout=400)
            r = subprocess.run(['adb', 'shell', 'pm install -r -g /data/local/tmp/n.apk; rm /data/local/tmp/n.apk'], capture_output=True, text=True, timeout=900)
    except subprocess.TimeoutExpired: return 'la instalación no termina'
    return (r.stdout + r.stderr)[-300:].strip()
def monta(idioma=None, apk='nueva'):
    """Instala, pasa el asistente del primer arranque (con la descarga) y llega al chat."""
    idioma = idioma or LANG
    ruta = f'apks/apk-{apk}/app-release.apk'; ruta = ruta if os.path.exists(ruta) else 'apks/app-release.apk'
    ruta = globals().get('ULTIMA') or ruta; print('   apk:', ruta)
    for _ in range(8):
        r = pon(ruta); print(r)
        if 'Success' in r: break
        time.sleep(15)
    raiz(); permisos(); sh('settings', 'put', 'global', 'heads_up_notifications_enabled', '0'); limpia()
    sh('am', 'start', '-n', A); time.sleep(12); N = {'es': 'Español', 'en': 'English', 'pt': 'Português'}[idioma]
    for q in ('Allow', 'Permitir', 'Open NIDO', 'Abrir NIDO', 'Continue without gate', 'Continuar sin puerta'): toca(q, calla=True)
    foto('primer-arranque'); ve()
    for _ in range(5):
        if idioma == 'en' and hay('Continue'): break
        X = [x for x in busca(N) if x['b'][1] < x['b'][3] < H * .72]
        if X: pulsa(*centro(X[0]['b']), e=2); break
        desliza(.42, .2, ms=700)
    fin = esperado = None; t0 = time.time(); tapado = False
    if hay('Ideas para preguntar') and hay('Cerrar'): atras(1.5)
    while time.time() - t0 < 600:
        d = dump(); X = [x for x in d if x['c'] and x['en'] and x['t']]
        if any(x['t'] in [I[l]['tabs']['library'] for l in I] and x['b'][1] > H * .8 for x in d): break
        B = [x for x in X if x['b'][3] > x['b'][1] and re.match(r'(?i)(empezar a chatear|start chatting|come[cç]ar a conversar|empezar descarga|start download|come[cç]ar (o )?download|iniciar|continuar|continue|siguiente|next|pr[oó]ximo|avan[cç]ar|empezar|start|come[cç]ar|reintentar|retry|tentar)', x['t'])]
        sig = [x['t'] for x in B]
        if sig != esperado: print('   asistente:', sig, round(time.time() - t0), 's'); esperado = sig; foto('asistente'); revisa(d, 'asistente')
        pie = min([x['b'][1] for x in d if x['t'] in ('Emergencia', 'Emergency', 'Emergência') and x['b'][1] > H * .6] or [H])
        if any(re.search('Escuchar la guía|Listen to the guide|Ouvir o guia', x['t']) for x in d): atras(1); tapado = True; continue
        if any(re.search('NIDO.*(mano en mano|m[aã]o a m[aã]o|de m[aã]o|Hand to hand)|Wi-Fi de(l otro)?|Join its Wi-Fi|What.s happening|Qué está pasando|que est[aá] acontecendo', x['t'], re.I) for x in d) and not sig: atras(1.5); desliza(.55, .3); continue
        C = [x for x in B if not tapado or centro(x['b'])[1] < pie - 4]
        if tapado and not C and hay('Emergencia'): tapado = False
        if C: pulsa(*centro(C[-1]['b']), e=2.5)
        elif B: desliza(.6, .4); time.sleep(1); tapado = False
        else:
            if not any('%' in x['t'] for x in d): desliza(.42, .2, ms=700)
            time.sleep(4)
    print('listo a los', round(time.time() - t0), 's'); foto('llegada'); ve()
