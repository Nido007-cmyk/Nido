# tab160-203024
[ "$GITHUB_SHA" = "4bfa3ebbaae5699a741e2fdd091000fac46e9b2f" ] || { echo 'orden de otra tablet'; exit 0; }
cat > /tmp/lib.py <<'PYLIB'
import subprocess,re,time,sys,html,os
BOTON=('Buena respuesta','Mala respuesta','Reportar','Escuchar','Copiar respuesta','Ir al final','Esta respuesta','Good response','Bad response','Report','Listen','Copy','Go to the end','This answer','Boa resposta','Resposta ruim','Denunciar','Ouvir','Copiar','Ir para o fim','Esta resposta')
def sh(*a,t=90):
    try: return subprocess.run(['adb','shell',*a],capture_output=True,text=True,timeout=t).stdout
    except Exception as e: return ''
def dump():
    x=''
    for _ in range(5):
        sh('rm','-f','/sdcard/u.xml'); sh('uiautomator','dump','/sdcard/u.xml'); x=sh('cat','/sdcard/u.xml')
        if '<node' in x: break
        time.sleep(1)
    r=[]
    for m in re.finditer(r'<node ([^>]*)>',x):
        # Con comillas dentro del texto, el volcado pone el atributo entre comillas simples.
        a={k:(u or v) for k,u,v in re.findall(r"""([\w-]+)=(?:"([^"]*)"|'([^']*)')""",m[1])}; b=[int(v) for v in re.findall(r'-?\d+',a.get('bounds','[0,0][0,0]'))]
        r.append(dict(t=html.unescape(a.get('text') or a.get('content-desc') or ''),d=html.unescape(a.get('content-desc') or ''),b=b,c=a.get('clickable')=='true',cls=a.get('class','').split('.')[-1],en=a.get('enabled')=='true',sel=a.get('selected')=='true',ck=a.get('checked')=='true',sc=a.get('scrollable')=='true',f=a.get('focused')=='true'))
    return r
def centro(b): return (b[0]+b[2])//2,(b[1]+b[3])//2
def busca(t,parte=False,d=None):
    N=[x for x in (d or dump()) if x['t'] and (t.lower() in x['t'].lower() if parte else x['t']==t)]
    return [x for x in N if x['c']] or N
def toca(t,parte=False,n=0,espera=1.5,calla=False):
    N=busca(t,parte)
    if len(N)<=n:
        if not calla: print('  (no está: '+t+')')
        return False
    x,y=centro(N[n]['b']); sh('input','tap',str(x),str(y)); time.sleep(espera); return True
def pulsa(x,y,e=1.2): sh('input','tap',str(x),str(y)); time.sleep(e)
def desliza(y1,y2,x=600,ms=350,e=1.2): sh('input','swipe',str(x),str(y1),str(x),str(y2),str(ms)); time.sleep(e)
def atras(e=1.5): sh('input','keyevent','4'); time.sleep(e)
def textos(d=None,desde=130,hasta=1700,ancho=260):
    v=[]
    for x in (d or dump()):
        s=x['t'].strip().replace('\n',' / ')
        if s and desde<=x['b'][1]<hasta and s not in v: v.append(s)
    v=[q for q in v if not any(q!=o and q in o for o in v)]
    return [s[:ancho] for s in v]
def teclado(): return 'mInputShown=true' in sh('dumpsys','input_method')
def pestana(n):
    if teclado(): sh('input','keyevent','111'); time.sleep(1)
    pulsa({'chat':120,'emergencia':360,'biblioteca':600,'nido':840,'ajustes':1080}[n],1812,2.2)
def norm(s): return re.sub(r'[^a-z0-9]+',' ',s.lower().translate(str.maketrans('áéíóúüñ','aeiouun'))).strip()
def caja():
    E=[x for x in dump() if x['cls']=='EditText' and x['en']]
    return max(E,key=lambda x:x['b'][1]) if E else None
def escribe(s,c=None):
    """Escribe en la caja y comprueba que quedó lo escrito (adb no teclea acentos)."""
    s=s.translate(str.maketrans('áéíóúüñÁÉÍÓÚÑ¿¡','aeiouunAEIOUN  ')).strip()
    for k in range(3):
        c=caja()
        if not c: return False
        pulsa(*centro(c['b']),e=.4)
        for _ in range(12):
            if teclado(): break
            time.sleep(.4)
        time.sleep(.5); sh('input','keycombination','113','29'); sh('input','keyevent','67'); time.sleep(.3)
        sh('input','text',"'"+s.replace("'","").replace(' ','%s')+"'"); time.sleep(.7)
        c=caja()
        if c and norm(c['t'])==norm(s): return True
    print('  (la caja quedó en: '+(c['t'][:80] if c else '-')+')'); return False
def espera_respuesta(tope=170):
    t0=time.time(); quieto=0; antes=None; d=[]
    while time.time()-t0<tope:
        d=dump(); gen=not d or any(x['t'].startswith(('Detener la gen','Pensando','Stop gen','Thinking','Parar a ger','Pensando')) for x in d); f=[x['t'] for x in d]
        quieto=quieto+1 if (not gen and f==antes) else 0; antes=f
        if quieto>=1: break
        time.sleep(.5)
    else:
        print('  (cortada a los',tope,'s)'); para(); d=dump()
    return d,time.time()-t0
def di(s,tope=170,muestra=True,ancho=420,n=8):
    if not caja(): pestana('chat')
    if not escribe(s): print('▶',s,'  SIN CAJA:',textos()[:5]); return []
    if not any(toca(q,espera=.6,calla=True) for q in('Enviar mensaje','Send message','Enviar mensagem','Enviar como emergencia','Send as emergency','Enviar como emergência')): print('  sin botón de enviar'); return []
    d,seg=espera_respuesta(tope)
    if dialogo(d):
        r=[x['t'].replace('\n',' / ') for x in d if x['t'].strip()]; r=r[-9:]
        if muestra: print(f'▶ {s}  [{seg:.0f} s]  DIÁLOGO:',r)
        return r
    if teclado(): sh('input','keyevent','111'); time.sleep(.8); d=dump()
    K=[k for k,x in enumerate(d) if norm(x['t']) and norm(s)[:40]==norm(x['t'])[:40]]; i=K[-1] if K else -1; r=[]
    for x in d[i+1:]:
        q=x['t'].strip().replace('\n',' / ')
        if q and 100<x['b'][1]<1530 and q not in r and not q.startswith(BOTON): r.append(q)
    r=[q for q in r if not any(q!=o and q in o for o in r)]
    if muestra:
        print(f'▶ {s}  [{seg:.0f} s]'+('' if K else '  (pregunta fuera de la vista)')); [print('    ',q[:ancho]) for q in r[:n]]
    return r
def dialogo(d):
    T=[x['t'].strip().lower() for x in d if x['c']]
    return any(t in ('cancelar','no','ahora no','cancel','no permitir','no cerrar') for t in T)
def para():
    """Corta lo que esté generando (con la animación en marcha no hay volcado: se toca a ciegas)."""
    d=dump()
    if any('Detener la gen' in x['t'] for x in d): toca('Detener la generación',espera=3); return
    if not d: pulsa(1123,1297 if teclado() else 1670,3)
def nuevo():
    para(); pestana('chat')
    if not any(toca(q,calla=True,espera=2) for q in('Nuevo chat','New chat','Novo chat')): print('  (sin Nuevo chat)')
    for q in('Cerrar','Close','Fechar'):
        if toca(q,calla=True): break
_n=[0]
def foto(n=None):
    _n[0]+=1; n=n or f'{_n[0]:02d}'
    os.makedirs('/tmp/fs',exist_ok=True); subprocess.run(['bash','/tmp/foto.sh'],capture_output=True); subprocess.run(['cp','captura.png',f'/tmp/fs/{n}.png'])
def limpia():
    subprocess.run('rm -f /tmp/fs/*',shell=True); subprocess.run(['adb','logcat','-c'])
def mosaico(): subprocess.run(['python3','/tmp/mosaico.py'])
def errores():
    o=subprocess.run(['adb','logcat','-d'],capture_output=True,text=True,errors='replace').stdout; v=[]
    for l in o.split('\n'):
        if re.search(r' [EW] ReactNativeJS|FATAL EXCEPTION|ANR in|nido-notify|AndroidRuntime.* E |CrashGuard|Fatal signal',l) and not re.search('deprecated|extracted',l):
            q=re.sub(r'^\S+ \S+ +\d+ +\d+ ','',l)[:240]
            if q not in v: v.append(q)
    for q in v[-14:]: print('  !',q)
    if not v: print('  (registro limpio)')
def sube(orden):
    """Cada foto va en su propio check, a buen tamaño (WebP por debajo del tope)."""
    import base64,glob,json
    from PIL import Image
    for f in sorted(glob.glob('/tmp/fs/*.png')):
        im=Image.open(f).convert('RGB')
        for an,ca in ((900,70),(900,55),(800,50),(720,45),(600,40)):
            i=im.resize((an,round(im.height*an/im.width))) if im.width>an else im
            i.save('/tmp/s.webp',quality=ca,method=4); b=base64.b64encode(open('/tmp/s.webp','rb').read()).decode()
            if len(b)<65000: break
        n=orden+'#'+os.path.basename(f)[:-4]
        c={"name":n,"head_sha":os.environ['GITHUB_SHA'],"status":"completed","conclusion":"neutral","output":{"title":n,"summary":"foto","text":b}}
        for _ in range(3):
            r=subprocess.run(['gh','api','-X','POST',f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs",'--input','-'],input=json.dumps(c),capture_output=True,text=True)
            if r.returncode==0: break
            time.sleep(2)

def si(espera=2):
    """Toca el botón afirmativo del diálogo que haya."""
    d=dump(); B=[x for x in d if x['c'] and x['t']]
    if not dialogo(d): print('   (no hay diálogo; a la vista:',[x['t'][:30] for x in B][-4:],')'); return None
    for x in B[::-1]:
        if re.match(r'(?i)(s[ií]\b|borrar|olvidar|eliminar|confirmar|aceptar|permitir|mientras|solo esta|crear|abrir|llamar|enviar|guardar|continuar|ok$)',x['t'].strip()) and x['b'][1]<1750:
            pulsa(*centro(x['b']),e=espera); return x['t']
    print('   (sin botón afirmativo:',[x['t'] for x in B][-4:],')'); return None
def app(): 
    o=sh('dumpsys','window'); m=re.search(r'mCurrentFocus=.*? (\S+?)\}',o); return m[1] if m else '?'
def vuelve():
    sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(2.5)
    for _ in range(12):
        d=dump(); T=[x['t'] for x in d]
        for q in('Abrir NIDO','Open NIDO','Abrir o NIDO','Continuar sin puerta','Continue without gate','Continuar sem proteção','Continuar sem bloqueio','Continuar sem porta'):
            if q in T: toca(q,espera=2.5); return
        if any(x['cls']=='EditText' for x in d): return
        time.sleep(1)
def recorre(maxi=9,fotos=True,ancho=170):
    """Baja por la pantalla entera: textos nuevos de cada tramo y una foto por tramo."""
    visto=set(); prev=None
    for i in range(maxi):
        d=dump(); T=textos(d,hasta=1760,ancho=ancho); nuevos=[t for t in T if t not in visto]
        if i and not nuevos: break
        visto|=set(T)
        if fotos: foto()
        print(f'  ·{i+1}· '+' | '.join(nuevos)); desliza(1500,560,e=1.6)
def arriba(n=7):
    for _ in range(n): desliza(560,1650,ms=140,e=.5)
PYLIB
cat > /tmp/a.py <<'PYORD'
import sys; sys.path.insert(0,'/tmp'); from lib import *
# Pruebas de tableta: giro, tamaño tableta, media pantalla, foto adjunta y voz (main 498e571, inglés)
def tab(n):
    if teclado(): sh('input','keyevent','111'); time.sleep(1)
    for q in n:
        N=[x for x in dump() if x['t'].split(',')[0]==q and x['c']]
        if N: pulsa(*centro(N[-1]['b']),e=2.2); return True
    print('  (sin pestaña',n,')'); return False
def vista(et):
    d=dump(); F=app(); W=[x for x in d if x['t']]
    xs=[x['b'][2] for x in W]; ys=[x['b'][3] for x in W]
    print(f'  [{et}] foco={F} textos={len(W)} maxX={max(xs) if xs else 0} maxY={max(ys) if ys else 0} :: '+' | '.join(textos(d,desde=0,hasta=4000,ancho=60)[:10]))
    foto(et)
print('sdk',sh('getprop','ro.build.version.sdk').strip(),'| tamaño',sh('wm','size').strip().replace('\n',' '),'| densidad',sh('wm','density').strip().replace('\n',' '))
print('target',re.findall(r'targetSdk=\d+',sh('dumpsys','package','team.nido.app'))[:1])
vuelve(); time.sleep(2)
# capturas permitidas
tab(('Settings','Ajustes')); arriba(3); escribe('screenshots'); time.sleep(1.2)
if teclado(): sh('input','keyevent','111'); time.sleep(1)
N=[x for x in dump() if x['cls']=='Switch' and 'screenshots' in x['t'].lower()]
if N and not N[-1]['ck']: pulsa(*centro(N[-1]['b']),e=2)
print('capturas:',[x['ck'] for x in dump() if x['cls']=='Switch' and 'screenshots' in x['t'].lower()]); toca('Clear search',calla=True); tab(('Chat',))
print('SECURE',sh('dumpsys','window','windows').count('SECURE'))
# 1) giro con tamaño de teléfono
sh('settings','put','system','accelerometer_rotation','0')
for r in ('1','0'):
    sh('settings','put','system','user_rotation',r); time.sleep(4)
    print('rotación',r,re.findall(r'mCurrentRotation=\S+|mRotation=\S+',sh('dumpsys','display'))[:2], re.findall(r'(?:mLastOrientation|mCurrentAppOrientation)=\S+',sh('dumpsys','window','displays'))[:2])
    vista(f'giro{r}-chat')
# 2) tamaño tableta 1600x2560 a 320 dpi (sw800)
sh('wm','size','1600x2560'); sh('wm','density','320'); time.sleep(6); vuelve(); time.sleep(3)
for p,nm in ((('Chat',),'chat'),(('Emergency',),'emerg'),(('Library',),'bibl'),(('Settings',),'ajustes')):
    tab(p); time.sleep(1.5); vista('tab-'+nm)
tab(('Chat',))
for r in ('1','0'):
    sh('settings','put','system','user_rotation',r); time.sleep(5); vista(f'tabgiro{r}')
r=di('How do I purify water?',tope=120,n=3); vista('tab-respuesta')
# 3) media pantalla (como pantalla dividida de un teléfono): 1080x1170 a 420 dpi
sh('wm','size','1080x1170'); sh('wm','density','420'); time.sleep(6); vuelve(); time.sleep(3); vista('media-chat')
tab(('Emergency',)); vista('media-emerg'); tab(('Settings',)); vista('media-ajustes'); tab(('Chat',))
sh('wm','size','reset'); sh('wm','density','reset'); time.sleep(6); vuelve(); time.sleep(3); vista('normal')
# 4) foto adjunta
subprocess.run('adb shell mkdir -p /sdcard/Pictures; adb exec-out screencap -p > /tmp/p.png; adb push /tmp/p.png /sdcard/Pictures/prueba.png; adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/prueba.png',shell=True,capture_output=True)
c=[x for x in dump() if x['t'] in ('Attach','Adjuntar','Add attachment','Attach file','Add') or 'ttach' in x['d']]
print('botón +:',[(x['t'],x['d'],x['b']) for x in dump() if x['c'] and x['b'][1]>1500][:8])
if not c: c=[x for x in dump() if x['c'] and x['b'][1]>1500 and x['b'][0]<120]
if c:
    pulsa(*centro(c[-1]['b']),e=2.5); vista('mas-menu')
    for q in ('Photo','Photos','Image','Gallery','Choose photo','Attach photo'):
        if toca(q,calla=True,espera=4): break
    vista('selector'); time.sleep(2)
    print('  foco tras elegir:',app())
    for _ in range(3): atras()
    vuelve()
# 5) voz: escuchar una respuesta y dictado
r=di('What is the capital of France?',tope=120,n=2)
L=busca('Listen')
if L:
    pulsa(*centro(L[-1]['b']),e=3); vista('escuchando')
    print('  tts:',re.findall(r'(?i)tts|speech|kokoro|piper|sherpa',subprocess.run(['adb','logcat','-d','-t','300'],capture_output=True,text=True,errors='replace').stdout)[:6])
    L=busca('Stop') or busca('Stop reading')
    if L: pulsa(*centro(L[-1]['b']),e=1.5)
M=[x for x in dump() if x['c'] and ('ictat' in x['t'] or 'Voice' in x['t'] or 'mic' in x['t'].lower())]
print('mic:',[(x['t'][:40],x['b']) for x in M][:4])
if M: pulsa(*centro(M[0]['b']),e=4); vista('dictado'); atras(); 
print('foco final',app())

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 1000 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('tab160-203024')" 2>&1 | tail -3
