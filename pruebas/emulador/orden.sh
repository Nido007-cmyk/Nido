# cap80-g-135809
[ "$GITHUB_SHA" = "5d565293ef64f1f96a116c898b8b75b23a0ac327" ] || { echo 'orden de otra tablet'; exit 0; }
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
ORDEN='cap80-135809'; ARGS='en'.split()
# Grabar la app de verdad en la tablet emulada, a tamaño de teléfono
import datetime,json,base64,threading
H0=720; V0=1560
def todo(ancho=150,hasta=1560): return textos(desde=0,hasta=hasta,ancho=ancho)
def geo(lon,lat): subprocess.run(['adb','emu','geo','fix',str(lon),str(lat)])
def hora(h):
    sh('date','@'+str(int(datetime.datetime.fromisoformat('2026-12-23T'+h+'-08:00').timestamp()))); sh('am','broadcast','-a','android.intent.action.TIME_SET')
def demo(*a): sh('am','broadcast','-a','com.android.systemui.demo','-e',*a)
def barra(reloj='0941',avion=False):
    sh('settings','put','global','sysui_demo_allowed','1'); demo('command','enter'); demo('command','clock','-e','hhmm',reloj); demo('command','battery','-e','level','100','-e','plugged','false'); demo('command','notifications','-e','visible','false')
    demo('command','network','-e','airplane','show' if avion else 'hide','-e','wifi','hide' if avion else 'show','-e','level','4','-e','mobile','hide' if avion else 'show','-e','datatype','none','-e','fully','true')
def telefono():
    sh('wm','size',f'{H0}x{V0}'); sh('wm','density','280'); sh('settings','put','secure','show_ime_with_hard_keyboard','0'); time.sleep(4)
def tb(n,e=2):
    D=dump(); N=[x for x in D if x['t'].split(',')[0]==n and x['b'][1]>1340]
    if N: pulsa(*centro(N[-1]['b']),e=e); return True
    print('  sin pestaña',n,todo(40)[-8:]); return False
def p(rx,n=0,todos=False,cls=None):
    """Centro de lo que case, para tocarlo luego sin volcar la pantalla."""
    N=[x for x in dump() if (cls and x['cls']==cls) or (not cls and x['t'] and re.search(rx,x['t']))]; N=[x for x in N if x['c']] or N
    if not N: print('  (sin posición para',rx,')'); return None
    return [centro(x['b']) for x in N] if todos else centro(N[n]['b'])
def avisos_():
    o=sh('dumpsys','notification','--noredact'); return re.findall(r'android\.(?:title|text)=\S+ \(([^)]*)\)',o)[:8]
class Toma:
    def __init__(s,n,seg): s.n=n; s.seg=seg; s.ev=[]
    def __enter__(s):
        sh('rm','-f','/sdcard/rec.mp4'); s.q=subprocess.Popen(['adb','shell','screenrecord','--size',f'{H0}x{V0}','--bit-rate','24000000','--time-limit',str(s.seg),'/sdcard/rec.mp4']); time.sleep(1.6); s.t0=time.time()-1.3; return s
    def t(s): return round(time.time()-s.t0,2)
    def toca(s,q,e=1.0,que=''):
        if not q: return
        s.ev.append(['toca',s.t(),round(q[0]/H0,4),round(q[1]/V0,4),que]); sh('input','tap',str(q[0]),str(q[1])); time.sleep(e)
    def teclea(s,x,trozo=2,e=0.03):
        s.ev.append(['escribe',s.t(),x]); T=[x[i:i+trozo] for i in range(0,len(x),trozo)]
        sh('; '.join("input text '"+k.replace(' ','%s').replace("'","")+"'"+(f'; sleep {e}' if e else '') for k in T)); s.ev.append(['escrito',s.t()])
    def desliza(s,y1,y2,ms=600,x=360,e=.8): s.ev.append(['desliza',s.t()]); sh('input','swipe',str(x),str(y1),str(x),str(y2),str(ms)); time.sleep(e)
    def nota(s,q): s.ev.append([q,s.t()])
    def corta(s): sh('pkill','-INT','screenrecord')
    def __exit__(s,*a):
        if s.t()<s.seg: s.corta()
        try: s.q.wait(timeout=25)
        except Exception: s.q.kill()
        time.sleep(1.5); os.makedirs('/tmp/rec',exist_ok=True); subprocess.run(['adb','pull','/sdcard/rec.mp4',f'/tmp/rec/{s.n}.crudo.mp4'],capture_output=True)
        o=subprocess.run(['ffprobe','-v','error','-count_frames','-select_streams','v:0','-show_entries','stream=nb_read_frames,duration,width,height','-of','csv=p=0',f'/tmp/rec/{s.n}.crudo.mp4'],capture_output=True,text=True).stdout.strip(); print('  toma',s.n,'|',o); json.dump(s.ev,open(f'/tmp/rec/{s.n}.json','w')); print('   ',json.dumps(s.ev)[:900])
def manda(orden,n):
    """El video, vuelto a comprimir, sube en trozos (cada uno en su check)."""
    f=f'/tmp/rec/{n}.mp4'; subprocess.run(['ffmpeg','-v','error','-y','-i',f'/tmp/rec/{n}.crudo.mp4','-vf','fps=30','-c:v','libx264','-preset','slow','-crf','20','-pix_fmt','yuv420p','-an',f]); b=base64.b64encode(open(f,'rb').read()).decode(); T=[b[i:i+62000] for i in range(0,len(b),62000)]
    print('  sube',n,round(len(b)*.75/1e6,2),'MB en',len(T),'trozos'); 
    for i,x in enumerate(T):
        c={"name":f"{orden}#{n}.{i:03d}de{len(T)}","head_sha":os.environ['GITHUB_SHA'],"status":"completed","conclusion":"neutral","output":{"title":n,"summary":"video","text":x}}
        for _ in range(4):
            r=subprocess.run(['gh','api','-X','POST',f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs",'--input','-'],input=json.dumps(c),capture_output=True,text=True)
            if r.returncode==0: break
            time.sleep(6)
        else: print('   no subió el trozo',i,r.stderr[:160])
        time.sleep(.55)
# Preparar la tablet para grabar el anuncio: app en inglés desde cero, mapa San Diego–Tijuana, un documento y los avisos
import json
W=dict(lang='English',go='Continue',dl='Start download',done='Start chatting',nxt='Next',start='Start')
def todo(ancho=150,hasta=1900): return textos(desde=0,hasta=hasta,ancho=ancho)
def geo(lon,lat): subprocess.run(['adb','emu','geo','fix',str(lon),str(lat)])
def asistente():
    sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(14)
    for q in('Allow','Permitir','Open NIDO','Abrir NIDO','Continue without gate','Continuar sin puerta'): toca(q,calla=True)
    time.sleep(2)
    for _ in range(3):
        if toca(W['lang'],calla=True,espera=2.5): break
        desliza(1500,600)
    arriba(3); desliza(1500,600)
    for _ in range(4):
        if toca(W['go'],calla=True,espera=2.5): break
        desliza(1500,600)
    desliza(1500,600); t0=time.time(); toca(W['dl'],calla=True,espera=5)
    while time.time()-t0<1200:
        if W['done'] in [x['t'] for x in dump()]: break
        time.sleep(5)
    print('listo a los',round(time.time()-t0),'s'); toca(W['done'],espera=6)
    for k in range(3):
        if not toca(W['nxt'],calla=True,espera=2): break
    toca(W['start'],calla=True,espera=2)
sh('wm','size','reset'); sh('wm','density','reset'); subprocess.run('adb shell am force-stop team.nido.app; adb shell pm clear team.nido.app',shell=True); time.sleep(2)
for q in('POST_NOTIFICATIONS','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION','RECORD_AUDIO','BLUETOOTH_CONNECT','BLUETOOTH_SCAN','BLUETOOTH_ADVERTISE','NEARBY_WIFI_DEVICES'): sh('pm','grant','team.nido.app','android.permission.'+q)
asistente(); foto('a1-inicio'); print(todo(60)[:14])
# Capturas de verdad para la portada del README, a tamaño de teléfono. ARGS: es | en
from PIL import Image
L=dict(es=dict(chat='Chat',sos='Emergencia',nuevo='Nuevo chat',ropa='Vestir a tu mascota',guia='Atragantamiento',enviar='Enviar mensaje',biblio='Biblioteca',conj='Explorador',orig='Como de fábrica',cierra=('No mostrar de nuevo','Cerrar','Ahora no','Entendido')),
       en=dict(chat='Chat',sos='Emergency',nuevo='New chat',ropa='Dress up your mascot',guia='Choking',enviar='Send message',biblio='Library',conj='Explorer',orig='Back to original',cierra=("Don't show again",'Close','Not now','Got it')))[ARGS[0]]
G=ARGS[0]
def tbz(n,e=2.2):
    D=dump(); H=max([x['b'][3] for x in D] or [2340]); N=[x for x in D if x['t'].split(',')[0]==n and x['b'][1]>H*.86]
    if N: pulsa(*centro(N[-1]['b']),e=e); return True
    print('  sin pestaña',n,[x['t'][:20] for x in D][-8:]); return False
def alta(n):
    n=f'cap{G}_{n}'; time.sleep(.8); sh('screencap','-p','/sdcard/c.png'); subprocess.run(['adb','pull','/sdcard/c.png','/tmp/c.png'],capture_output=True); im=Image.open('/tmp/c.png').convert('RGB'); im.save('/tmp/c.webp',quality=94,method=6)
    b=base64.b64encode(open('/tmp/c.webp','rb').read()).decode(); T=[b[i:i+62000] for i in range(0,len(b),62000)]; print('  alta',n,im.size,round(len(b)*.75/1e3),'KB en',len(T))
    for i,x in enumerate(T):
        c={"name":f"{ORDEN}#{n}.{i:03d}de{len(T)}","head_sha":os.environ['GITHUB_SHA'],"status":"completed","conclusion":"neutral","output":{"title":n,"summary":"captura","text":x}}
        for _ in range(4):
            r=subprocess.run(['gh','api','-X','POST',f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs",'--input','-'],input=json.dumps(c),capture_output=True,text=True)
            if r.returncode==0: break
            time.sleep(6)
        time.sleep(.5)
def limpia():
    tbz(L['chat']); toca(L['nuevo'],calla=True,espera=2)
    for q in L['cierra']: toca(q,calla=True,espera=.8)
subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device; adb shell am force-stop com.google.android.dialer',shell=True)
sh('settings','put','global','auto_time','0'); sh('settings','put','global','auto_time_zone','0'); sh('cmd','alarm','set-timezone','America/Los_Angeles')
sh('wm','size','1080x2340'); sh('wm','density','420'); sh('settings','put','secure','show_ime_with_hard_keyboard','0'); time.sleep(3); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(2); vuelve(); time.sleep(5); [toca(q,calla=True,espera=3) for q in('Abrir NIDO','Open NIDO','Continuar sin puerta','Continue without gate')]; hora('09:41:00'); barra('0941',False); demo('command','network','-e','mobile','hide'); time.sleep(2); [toca(q,calla=True,espera=3) for q in('Abrir NIDO','Open NIDO')]
limpia(); sh('input','keyevent','111') if teclado() else None; time.sleep(4); alta('inicio'); print(todo(50,2340)[:12])
tbz(L['sos']); alta('emergencia'); tbz(L['biblio']); alta('biblioteca')
limpia(); tbz(L['sos']); toca(L['guia'],espera=9); alta('respuesta'); print(todo(80,2340)[:10])
tbz('Settings' if G=='en' else 'Ajustes'); arriba(3); toca('Your mascot' if G=='en' else 'Tu mascota',parte=True,espera=3.5); N=[x for x in dump() if x['t'].endswith(': '+L['conj'])]; print('conjunto:',[x['t'] for x in N][:2]); (pulsa(*centro(N[0]['b']),e=2.5) if N else None); alta('armario'); toca(L['orig'],calla=True,espera=1.5); atras(2)
sh('cmd','uimode','night','yes'); time.sleep(3.5); limpia(); time.sleep(2); alta('oscuro'); sh('cmd','uimode','night','no'); time.sleep(2)
demo('command','exit'); sh('wm','size','reset'); sh('wm','density','reset'); time.sleep(3); print('delante:',app())

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 1500 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('cap80-g-135809')" 2>&1 | tail -3
