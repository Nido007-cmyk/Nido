# c10-recibe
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
# «NIDO de mano en mano»: la página que ve el otro teléfono, y recibir de verdad desde otra dirección.
subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True)
import json, http.server, threading
R=lambda c,t=120: (lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
def menu(q):
    vuelve(); toca('Historial de chats y atajos',espera=2.5)
    for _ in range(5):
        F=[x for x in dump() if x['t']==q and x['b'][3]<1365 and x['b'][0]<300]
        if F: pulsa(*centro(F[0]['b']),e=3); return
        sh('input','swipe','200','1150','200','500','400'); time.sleep(1)
    print('sin',q)
sh('am','force-stop','com.android.chrome')
menu('Pasar NIDO a otro teléfono'); toca('Pasar NIDO',calla=True,espera=2); toca('Ya estamos en la misma Wi-Fi',espera=3); toca('Continuar',calla=True,espera=2); print(textos(desde=0,hasta=1560)[:12])
os.makedirs('/tmp/mm',exist_ok=True)
IP=next(x['t'] for x in dump() if x['t'].startswith('http://')).split('//')[1].rstrip('/').split(':')
def baja(ruta,f,al='es-US'):
    """Lo pide desde dentro de la tablet, a la dirección que enseña la pantalla, como lo pediría el otro teléfono."""
    pide=f"printf 'GET /{ruta} HTTP/1.1\\r\\nHost: {IP[0]}\\r\\nAccept-Language: {al}\\r\\n\\r\\n' | toybox nc -w 20 {IP[0]} {IP[1]}"
    with open('/tmp/mm/_r','wb') as h: subprocess.run(['adb','exec-out',pide],stdout=h,timeout=400)
    d=open('/tmp/mm/_r','rb').read(); k=d.find(b'\r\n\r\n'); open(f,'wb').write(d[k+4:]); return d[:max(k,0)].decode('latin1').split('\r\n')[0]+f' {len(d)-k-4}'
nav=R('which google-chrome chromium chromium-browser | head -1')
for l,al in (('es','es-US'),('en','en-US'),('pt','pt-BR')):
    print(baja('',f'/tmp/mm/p-{l}.html',al))
    R(f"{nav} --headless=new --no-sandbox --hide-scrollbars --force-device-scale-factor=2 --window-size=500,900 --screenshot=/tmp/mm/p-{l}.png file:///tmp/mm/p-{l}.html",60)
    R(f"python3 -c \"from PIL import Image; Image.open('/tmp/mm/p-{l}.png').convert('RGB').save('/tmp/fs/60-pagina-{l}.webp',quality=80)\"")
print(nav,R('ls -la /tmp/mm /tmp/fs | tail -12'))
print(baja('nido-index','/tmp/mm/nido-index')); IND=open('/tmp/mm/nido-index').read()
o=json.loads(IND); print(o['version'],[(f['name'],f['size']) for f in o['files']])
# La app entera, bajada como la bajaría el otro teléfono, es la misma que está instalada.
print(baja(o['app']['name'],'/tmp/mm/'+o['app']['name'])); print(R("sha256sum /tmp/mm/*.apk; adb shell 'sha256sum $(pm path team.nido.app | cut -d: -f2)'",200))
chicos=[f for f in o['files'] if f['size']<200e6]
for f in chicos: print(f['name'],baja(f['name'],'/tmp/mm/'+f['name']))
print(R('ls -la /tmp/mm | tail -20'))
foto('61-enviado')

vuelve()
# Ahora este teléfono recibe: se le quitan dos cosas pequeñas y se las da un «otro NIDO» en la máquina.
D=R("adb shell 'find /data/data/team.nido.app/files -size +200k -type f' | head -60"); print(D)
quita=[f for f in sorted(chicos,key=lambda f:f['size'])][:3]
sh('am','force-stop','team.nido.app')
for f in quita:
    for r in D.split():
        if r.endswith(f['name']): print('quito',r); R(f"adb shell rm -f '{r}'")
os.chdir('/tmp/mm')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): print('GET',s.path,s.headers.get('Range'),flush=True)
s=http.server.ThreadingHTTPServer(('0.0.0.0',8765),H); threading.Thread(target=s.serve_forever,daemon=True).start()
json.dump(o,open('nido-index','w'))
menu('Pasar NIDO a otro teléfono'); foto('62-elige')
toca('Recibir',calla=True,espera=2.5) or toca('Recibir de otro NIDO',espera=2.5); foto('63-recibir'); print(textos(desde=0,hasta=1560)[:20])
F=[x for x in dump() if x['cls']=='EditText']
if F: pulsa(*centro(F[0]['b']),e=1.5)
sh('input','text','10.0.2.2'); time.sleep(1); foto('64-direccion'); sh('input','keyevent','111'); time.sleep(1)
toca('Buscar',True,espera=6); foto('65-lista'); print(textos(desde=0,hasta=1560)[:30])
toca('Recibir ',True,espera=2); foto('66-recibiendo'); time.sleep(25); foto('67-listo'); print(textos(desde=0,hasta=1560)[:30])
errores()
errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 900 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('c10-recibe')" 2>&1 | tail -3
