# final41-224131
[ "$GITHUB_SHA" = "210f73769078c39e4c4e917de0fa37662736f957" ] || { echo 'orden de otra tablet'; exit 0; }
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
        for q in('Continuar sin puerta','Continue without gate','Continuar sem proteção','Continuar sem bloqueio','Continuar sem porta'):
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
# Primer día en la tablet nueva: cada paso del asistente con su foto (LG: es, en o pt)
LG='es'
W=dict(es=dict(lang='Español',go='Continuar',dl='Iniciar descarga',done='Empezar a chatear',nxt='Siguiente',start='Empezar'),en=dict(lang='English',go='Continue',dl='Start download',done='Start chatting',nxt='Next',start='Start'),pt=dict(lang='Português',go='Continuar',dl='Iniciar transferência',done='Começar a conversar',nxt='Próximo',start='Começar'))[LG]
sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(14)
for q in('Allow','Permitir','Continue without gate','Continuar sin puerta'): toca(q,calla=True)
time.sleep(2); foto('a-inicio'); print('inicio',textos(hasta=1900)[:20])
for _ in range(3):
    if toca(W['lang'],calla=True,espera=2.5): break
    desliza(1500,600)
arriba(3); foto('b-paso1'); print('paso1',textos(hasta=1900)[:20]); desliza(1500,600); foto('c-paso1b')
for _ in range(4):
    if toca(W['go'],calla=True,espera=2.5): break
    desliza(1500,600)
foto('d-paso2'); print('paso2',textos(hasta=1900)); desliza(1500,600); foto('e-paso2b'); print('paso2b',textos(hasta=1900))
B=[x['t'] for x in dump() if x['c'] and x['t']]; print('botones',B[-6:])
t0=time.time(); 
if not toca(W['dl'],calla=True,espera=5): print('sin botón de descarga',B)
foto('f-paso3'); print('paso3',textos(hasta=1900))
while time.time()-t0<900:
    T=[x['t'] for x in dump()]
    if W['done'] in T: break
    time.sleep(5)
print('listo a los',round(time.time()-t0),'s'); foto('g-paso4'); print('paso4',textos(hasta=1900)[:12]); toca(W['done'],espera=6)
for k in range(3):
    foto(f'h-consejo{k+1}'); print('consejo',textos(hasta=1900)[:12]); 
    if not toca(W['nxt'],calla=True,espera=2): break
toca(W['start'],calla=True,espera=2); foto('i-chat'); print('chat',textos(hasta=1900)[:16])

def foco():
    o=sh('dumpsys','window'); m=re.search(r'mCurrentFocus=(.*)',o); return m[1].strip()[-90:] if m else ''
def mete():
    time.sleep(2.5); f=foco(); print('   foco:',f)
    if 'Biometric' in f or 'Confirm' in f: sh('input','text','1234'); time.sleep(.8); sh('input','keyevent','66'); time.sleep(3.5)
def dentro(): return any(x['t'] in('Chat','Ajustes','Settings') for x in dump())
def abre():
    sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(5); mete()
    for k in range(3):
        if dentro(): return True
        toca('Reintentar',espera=.5,calla=True); mete()
    return dentro()
def ajustes(q):
    pestana('ajustes'); arriba(3); escribe(q); time.sleep(1.2)
    if teclado(): sh('input','keyevent','111'); time.sleep(1)
def seg():
    o=sh('dumpsys','window','windows'); v=[]
    for b in o.split('Window #')[1:]:
        if 'team.nido.app' in b.split('\n')[0]:
            m=re.search(r'fl=([^\n]*)',b); v.append(('SECURE' if 'SECURE' in (m[1] if m else '') else 'libre'))
    return v
def capturas(palabra,titulo):
    ajustes(palabra); N=[x for x in dump() if x['cls']=='Switch' and x['t'].startswith(titulo) and x['b'][2]-x['b'][0]>300]
    if N and not N[0]['ck']: pulsa(*centro(N[0]['b']),e=2)
    print('capturas:',seg())

capturas('capturas','Permitir capturas de pantalla')
nuevo(); di('nota: el codigo del garaje es verde',tope=40,n=2); di('recuerda que mi perro se llama Bruno',tope=40,n=2)
sh('locksettings','set-pin','1234'); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(1); print('con PIN, dentro:',abre())
ajustes('respaldo'); toca('Crear respaldo',espera=1); mete(); time.sleep(4); T=textos(desde=0,hasta=1900,ancho=500); print('tras crear:',T[:7]); foto('r1')
C=[re.search(r'[0-9a-f]{64}',t) for t in T]; CLAVE=next((m[0] for m in C if m),''); print('clave de prueba:',len(CLAVE))
toca('Entendido',espera=2); toca('Guardar en una carpeta',espera=4); print('carpeta:',textos(desde=0,hasta=1900,ancho=60)[-6:]); foto('r2')
for q in('USE THIS FOLDER','Use this folder','USAR ESTA CARPETA','Usar esta carpeta'):
    if toca(q,espera=2.5,calla=True): break
for q in('ALLOW','Allow','PERMITIR','Permitir'):
    if toca(q,espera=8,calla=True): break
print('tras guardar:',textos(desde=0,hasta=1900,ancho=200)[:6]); foto('r3'); print(sh('ls','-la','/sdcard/Documents/'))
import json,base64,hashlib,glob
subprocess.run('rm -rf /tmp/doc; adb pull /sdcard/Documents /tmp/doc',shell=True,capture_output=True)
for f in glob.glob('/tmp/doc/*nidobackup*'):
    b=json.load(open(f)); M=b['manifest']; db=base64.b64decode(b['db']); k=base64.b64decode(b['knowledge']) if b.get('knowledge') else b''
    H={n:hashlib.sha256(x).hexdigest() for n,x in(('db',db),('knowledge',k))}; print('  el fichero se lee entero:',os.path.getsize(f),'bytes; base',len(db),'documentos',len(k)); print('  huellas en la ficha:',{n:(h in json.dumps(M)) for n,h in H.items()},list(M)[:14])
toca('Entendido',calla=True) or toca('OK',calla=True)
if not dentro(): print('de vuelta:',abre())
nuevo(); di('borra la nota del garaje',tope=40,n=3); print('si:',toca('Borrar nota',n=1,calla=True) or toca('Borrar nota',calla=True)); time.sleep(2); di('lee la nota del garaje',tope=40,n=3); di('olvida como se llama mi perro',tope=40,n=3); toca('Olvidar',calla=True); time.sleep(1)
ajustes('respaldo'); toca('Restaurar con la clave del respaldo',espera=3); E=[x for x in dump() if x['cls']=='EditText' and x['t'].startswith('Clave del respaldo')]
if E:
    pulsa(*centro(E[0]['b']),e=1); sh('input','text',CLAVE); time.sleep(1); sh('input','keyevent','111'); time.sleep(1); toca('Elegir archivo',espera=4); foto('r4')
    if not [x for x in dump() if x['t'].startswith('nido-backup')]:
        toca('Show roots',espera=1.5,calla=True); toca('Documents',espera=2.5,calla=True) or toca('sdk_gphone64_x86_64',espera=2.5,calla=True); toca('Documents',espera=2.5,calla=True)
    f=[x for x in dump() if x['t'].startswith('nido-backup')]; print('en el selector:',[x['t'] for x in f][:3])
    if f: pulsa(*centro(f[0]['b']),e=8)
    print('tras elegir:',textos(desde=0,hasta=1900,ancho=300)[:6]); foto('r5'); print('si:',toca('Restaurar',n=0,calla=True)); time.sleep(12); mete(); print('tras restaurar:',textos(desde=0,hasta=1900,ancho=300)[:5]); foto('r6'); toca('Entendido',calla=True) or toca('OK',calla=True)
    subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(1); print('abre:',abre()); nuevo(); di('lee la nota del garaje',tope=40,n=3); di('como se llama mi perro',tope=60,n=3); foto('r7')

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 1300 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('final41-224131')" 2>&1 | tail -3
