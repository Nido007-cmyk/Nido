# rv161-g-064208
[ "$GITHUB_SHA" = "dba2bded8b849166df8ae9e3b9277aa2e941941b" ] || { echo 'orden de otra tablet'; exit 0; }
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
ORDEN='rv161-064208'; ARGS='agua auxilios mascota'.split()
# Grabar la app de verdad en la tablet emulada, a tamaño de teléfono
import datetime,json,base64,threading
H0=720; V0=1560
def todo(ancho=150,hasta=1560): return textos(desde=0,hasta=hasta,ancho=ancho)
def geo(lon,lat): subprocess.run(['adb','emu','geo','fix',str(lon),str(lat)])
def hora(h):
    # Hora real del aparato (zona UTC del emulador): el reloj marca 9:41 de verdad y el saludo es el de la mañana.
    sh('date','@'+str(int(datetime.datetime.fromisoformat('2026-12-24T'+h+'+00:00').timestamp()))); sh('am','broadcast','-a','android.intent.action.TIME_SET')
def demo(*a): sh('am','broadcast','-a','com.android.systemui.demo','-e',*a)
def barra(reloj='0941',avion=False):
    """La barra de estado real, sin modo demo (el demo duplicaba la señal de wifi y no pintaba el avión):
    iconos reales de red y de modo avión, batería al 100 % sin cargar y sin avisos del sistema."""
    demo('command','exit'); sh('settings','put','global','sysui_demo_allowed','0')
    sh('dumpsys','battery','set','level','100'); sh('dumpsys','battery','unplug'); sh('dumpsys','battery','set','status','3')
    for pkg in ('team.nido.app','android','com.android.systemui'): sh('service','call','notification','1','s16',pkg,'i32','0')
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
        # Cada toma empieza a las 9:41:00 y dura menos de un minuto: el reloj marca 9:41 en todo el video.
        hora('09:41:00'); sh('rm','-f','/sdcard/rec.mp4'); s.q=subprocess.Popen(['adb','shell','screenrecord','--size',f'{H0}x{V0}','--bit-rate','24000000','--time-limit',str(s.seg),'/sdcard/rec.mp4']); time.sleep(1.6); s.t0=time.time()-1.3; return s
    def t(s): return round(time.time()-s.t0,2)
    def toca(s,q,e=1.0,que=''):
        if not q: return
        s.ev.append(['toca',s.t(),round(q[0]/H0,4),round(q[1]/V0,4),que]); sh('input','tap',str(q[0]),str(q[1])); time.sleep(e)
    def teclea(s,x,trozo=2,e=0.03):
        # Las tildes y la eñe van con teclas muertas del teclado virtual (Alt+E = tilde aguda, Alt+N = virgulilla): adb no las teclea.
        MU={'á':(33,'a'),'é':(33,'e'),'í':(33,'i'),'ó':(33,'o'),'ú':(33,'u'),'ñ':(42,'n')}
        s.ev.append(['escribe',s.t(),x]); C=[]; buf=''
        for ch in x:
            if ch in MU:
                if buf: C.append("input text '"+buf.replace(' ','%s').replace("'","")+"'"); buf=''
                k,b0=MU[ch]; C.append(f'input keycombination 57 {k}'); C.append(f"input text '{b0}'")
            else:
                buf+=ch
                if len(buf)>=trozo: C.append("input text '"+buf.replace(' ','%s').replace("'","")+"'"); buf=''
        if buf: C.append("input text '"+buf.replace(' ','%s').replace("'","")+"'")
        sh('; '.join(c+(f'; sleep {e}' if e else '') for c in C)); s.ev.append(['escrito',s.t()])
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
import json, re, lib
LG='en'
def capturas():
    for k in range(3):
        vuelve(); time.sleep(1.5)
        B=[x for x in dump() if x['t']=='Settings' and x['c'] and x['b'][1]>1500]
        if B: pulsa(*centro(B[0]['b']),e=2.5)
        E=[x for x in dump() if x['cls']=='EditText']
        if not E: continue
        pulsa(*centro(E[0]['b']),e=1); sh('input','text','screenshots'); time.sleep(2)
        if teclado(): sh('input','keyevent','111'); time.sleep(1)
        S=[x for x in dump() if 'screenshot' in x['t'].lower() and x['c']]
        print('   filas:',[x['t'][:40] for x in S][:4])
        if S: pulsa(*centro(S[0]['b']),e=2)
        for q in ('Allow','OK','Continue','Turn on'):
            if toca(q,calla=True,espera=1.5): break
        n=sh('dumpsys','window','windows').count('SECURE'); print('   ventanas seguras:',n)
        if n==0: return True
    return False
print('seguras:',sh('dumpsys','window','windows').count('SECURE'))
subprocess.run('adb root; sleep 3; adb wait-for-device',shell=True)
print(sh('cmd','statusbar','set-tiles','internet,bt,dark,dnd,alarm,airplane,location,battery'))
for c in (['gsm','signal-profile','4'],['gsm','data','home'],['gsm','voice','home']): print(subprocess.run(['adb','emu']+c,capture_output=True,text=True).stdout.strip())
# Ningún wifi ni señal en ningún fotograma (petición de Aldo, 25 dic): sin icono de datos móviles, sin operador, wifi y datos apagados.
sh('settings','put','secure','icon_blacklist','mobile')
sh('cmd','phone','cc','set-value','-p','carrier_name_override_bool','true'); sh('cmd','phone','cc','set-value','-p','carrier_name_string',"' '")
if not ARGS or 'inicio' in ARGS or 'avion' in ARGS:
    sh('cmd','connectivity','airplane-mode','enable'); time.sleep(5); sh('cmd','connectivity','airplane-mode','disable'); sh('svc','wifi','disable'); sh('svc','data','disable'); sh('settings','put','global','wifi_scan_always_enabled','0'); sh('settings','put','global','ble_scan_always_enabled','0'); time.sleep(15)

LANG='en'
# Las tomas del anuncio. ARGS: qué escenas grabar (todas si no se dice)
def quiere(n): return not ARGS or n in ARGS
def limpio():
    """Chat vacío con NIDO en el inicio, sin tarjetas de consejo."""
    sh('cmd','statusbar','collapse')
    if 'team.nido.app' not in app(): vuelve(); time.sleep(3)
    if teclado(): sh('input','keyevent','111'); time.sleep(1)
    tb('Chat') or tb('Chat'); toca('New chat',calla=True,espera=2) or toca('Nuevo chat',calla=True,espera=2)
    for q in("Don't show again",'Close','Not now'): toca(q,calla=True,espera=1)
    # NIDO se duerme si nadie lo toca en un minuto: un toque justo antes de grabar lo despierta (y da su saltito).
    if any(x['t'].startswith(('Dress me up','Good morning')) for x in dump()): pulsa(360,390,e=2.2)
subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True); telefono(); sh('cmd','statusbar','collapse'); sh('input','keyevent','3'); time.sleep(1); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(2); vuelve(); time.sleep(5); [toca(q,calla=True,espera=3) for q in('Open NIDO','Continue without gate')]; toca("Don't show again",calla=True,espera=.6); toca('Close',calla=True,espera=1); hora('09:41:00'); barra('0941',False); limpio(); foto('00-inicio')
CAJA=None; ENVIAR=None
def aprende():
    global CAJA,ENVIAR
    c=caja(); CAJA=centro(c['b']); pulsa(*CAJA,e=.8); sh('input','text','a'); time.sleep(.8); ENVIAR=p('^Send message$'); sh('input','keyevent','67'); time.sleep(.5); print('caja',CAJA,'enviar',ENVIAR)
aprende()
def espera_fin(g,tope):
    """Graba hasta que la respuesta termina de verdad (sale «Good response») o se acaba el tope."""
    t0=time.time(); g.nota('enviada')
    while time.time()-t0<tope:
        d=dump()
        if d and not any(x['t'].startswith(('Stop gen','Thinking','Searching')) for x in d) and any('Good response' in x['t'] for x in d): break
        time.sleep(1.2)
    g.nota('terminada'); print('   respuesta a los',round(time.time()-t0),'s')
def vacia():
    """La caja vacía de verdad: lo que quedara de antes fuera."""
    for _ in range(3):
        pulsa(*CAJA,e=.6); sh('input','keycombination','113','29'); sh('input','keyevent','67'); time.sleep(.5); c=caja()
        if c and c['t'] in ('','Ask anything...','Ask anything…'): break
    sh('input','keyevent','111'); time.sleep(.8); print('   caja:',repr(caja()['t'] if caja() else None))
def pregunta(nombre,frase,antes=None,lento=False):
    """Toma A: escribir y mandar. Sin grabar mientras el modelo lee la pregunta. Toma B: la respuesta saliendo, hasta el final."""
    vacia()
    with Toma(nombre+'A',40) as g:
        if antes: antes(g)
        time.sleep(1.4); g.toca(CAJA,.6,'caja'); g.teclea(frase); time.sleep(.6); g.toca(ENVIAR,.8,'enviar'); sh('input','keyevent','111'); g.nota('enviada'); time.sleep(5)
    t0=time.time()
    while time.time()-t0<480:
        d=dump()
        if d and not any(x['t'].startswith(('Thinking','Searching')) for x in d): break
        time.sleep(.6)
    print('   empieza a contestar a los',round(time.time()-t0+5),'s después de mandar')
    hora('09:41:10')
    with Toma(nombre+'B',120) as g:
        espera_fin(g,110)
        if lento:
            time.sleep(2.4)
            for _ in range(4): g.desliza(1100,800,1500,e=2.2)
        else: time.sleep(1.5); g.desliza(1150,560,900,e=1.4); g.desliza(1150,560,900,e=1.6)
    foto('15-'+nombre); print(todo(300)[:14]); manda(ORDEN,nombre+'A'); manda(ORDEN,nombre+'B')
def tarjeta_mascota():
    tb('Settings'); arriba(4)
    for k in range(8):
        M=p('^(Dress up your mascot|Your mascot)')
        if M: return M
        if k==1:
            N=[x for x in dump() if x['t'].split(',')[0]=='NIDO' and 150<x['b'][1]<700 and x['c']]
            if N: pulsa(*centro(N[0]['b']),e=2); arriba(3); continue
        desliza(1200,600,e=1.2)
    print('   ajustes:',todo(60)[:20]); return None

TXT=dict(
 en=dict(agua='How do I purify water?',cielo='Why is the sky blue?',ideas='Give me three ideas for a rainy day with kids.',r1='Remind me to water the plants at 6 pm',r2='What are my reminders?',doc='When is my rent due?'),
)[LANG]
def barra941(avion=True): hora('09:41:00'); barra('0941',avion)
if quiere('ingles'):
    print('== idioma inglés'); vuelve(); time.sleep(2)
    for l in ('Settings','Ajustes'):
        B=[x for x in dump() if x['t']==l and x['c'] and x['b'][1]>1300]
        if B: pulsa(*centro(B[0]['b']),e=2); break
    arriba(3); escribe('idioma'); time.sleep(1.5)
    if teclado(): sh('input','keyevent','111'); time.sleep(1)
    print('   inglés:',toca('English',parte=True,espera=4,calla=True)); time.sleep(2); toca('Clear the search',calla=True); toca('Borrar la búsqueda',calla=True)
    for l in ('Chat',):
        B=[x for x in dump() if x['t']==l and x['c'] and x['b'][1]>1300]
        if B: pulsa(*centro(B[0]['b']),e=2)
if quiere('limpia'):
    print('== limpia: chats y recordatorios de prueba fuera'); n=0
    for i in range(40):
        vuelve(); toca('Chat history and shortcuts',espera=2,calla=True)
        D=[x for x in dump() if x['t'].startswith(('Delete chat:','Borrar chat:')) and x['c']]
        if not D: break
        pulsa(*centro(D[0]['b']),e=1.2); d=dump(); b=[x for x in d if x['t'].lower() in ('delete','borrar','eliminar') and x['c']]
        if not b: break
        pulsa(*centro(b[-1]['b']),e=1.5); n+=1; sh('input','keyevent','4'); time.sleep(1)
    print('   chats borrados:',n)
    vuelve(); toca('Chat history and shortcuts',espera=2.5,calla=True); (toca('My memory',espera=3,calla=True) or toca('My Memory',espera=3,calla=True)); toca('Reminders',espera=2,calla=True); m=0
    for i in range(10):
        D=[x for x in dump() if x['t']=='Delete' and x['c'] and x['b'][1]>200]
        if not D: break
        pulsa(*centro(D[0]['b']),e=1.2); d=dump(); b=[x for x in d if x['t'].lower()=='delete' and x['c']]
        if b: pulsa(*centro(b[-1]['b']),e=1.5); m+=1
        else: break
    print('   recordatorios borrados:',m); sh('input','keyevent','4'); time.sleep(1.5); vuelve()
if quiere('inicio'):
    print('== inicio'); sh('cmd','connectivity','airplane-mode','disable'); sh('svc','wifi','disable'); sh('svc','data','disable'); time.sleep(15); print('   wifi:',sh('cmd','wifi','status').split('\n')[0]); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(2); vuelve(); time.sleep(4); barra941(False); limpio(); time.sleep(1)
    foto('barra-inicio')
    with Toma('inicio',9) as g: time.sleep(8)
    manda(ORDEN,'inicio')
if quiere('avion'):
    print('== avion'); sh('cmd','connectivity','airplane-mode','disable'); sh('svc','wifi','disable'); sh('svc','data','disable'); time.sleep(15); barra941(False); limpio()
    sh('cmd','statusbar','expand-settings'); time.sleep(2.5); A=p('(?i)^airplane|^modo avi'); sh('cmd','statusbar','collapse'); time.sleep(2)
    sh('cmd','statusbar','expand-settings'); time.sleep(3.0)
    with Toma('avion',14) as g:
        g.nota('ajustes'); time.sleep(2.2)
        if A: g.toca(A,0.25,'avion')
        else: sh('cmd','connectivity','airplane-mode','enable')
        barra941(True); time.sleep(4.5); sh('cmd','statusbar','collapse'); g.nota('cerrado'); time.sleep(2.5)
    print('   avión:',sh('settings','get','global','airplane_mode_on').strip()); manda(ORDEN,'avion')
for nombre,clave in (('agua','agua'),('cielo','cielo'),('ideas','ideas')):
    if quiere(nombre):
        print('==',nombre); sh('cmd','connectivity','airplane-mode','enable'); time.sleep(1.5); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(2); vuelve(); time.sleep(4); barra941(True); limpio(); pregunta(nombre,TXT[clave],lento=(nombre=='agua'))
if quiere('auxilios'):
    print('== auxilios'); barra941(True); limpio(); tb('Emergency') or tb('Emergencia'); arriba(3); C=p('^(CPR|RCP)$'); E_=[x for x in dump() if x['t'].split(',')[0] in ('Emergency','Emergencia') and x['b'][1]>1340]; T=centro(E_[-1]['b']) if E_ else None; tb('Chat'); limpio(); print(T,C)
    with Toma('auxilios',40) as g:
        time.sleep(1.6); g.toca(T,2.0,'pestaña'); g.toca(C,1,'cpr'); espera_fin(g,25); time.sleep(2); g.desliza(1150,560,900,e=2.4); g.desliza(1150,560,900,e=2.4); g.desliza(1150,560,900,e=2.4)
    foto('20-auxilios'); print(todo(120)[:12]); manda(ORDEN,'auxilios')
if quiere('mascota'):
    print('== mascota'); barra941(True); limpio(); M=tarjeta_mascota(); print('   tarjeta',M)
    if M:
        pulsa(*M,e=3)
        for _ in range(10):
            if busca('Surprise me') or busca('Sorpréndeme'): break
            time.sleep(1)
        toca('Back to original',calla=True,espera=1.5); toca('Volver al original',calla=True,espera=1.5)
        D=dump(); TAB={x['t']:centro(x['b']) for x in D if x['c'] and x['t'] in ('Outfits','Clothes','Hat','In hand','Face','Conjuntos','Ropa','Sombrero','En la mano','Cara')}; print('   pestañas',TAB)
        def celdas():
            return [centro(x['b']) for x in dump() if x['c'] and 780<x['b'][1]<1300 and x['b'][2]-x['b'][0]<300 and x['b'][3]-x['b'][1]>120]
        plan=[]
        for tab in (('Outfits','Conjuntos'),('Hat','Sombrero'),('Face','Cara'),('Clothes','Ropa')):
            t=next((TAB[x] for x in tab if x in TAB),None)
            if not t: continue
            pulsa(*t,e=1.5); C=celdas(); plan.append((t,C[1:4])); print('   ',tab[0],len(C))
        pulsa(*plan[0][0],e=1.2) if plan else None
        SW=[x for x in dump() if x['cls']=='Switch' and ('Hide NIDO' in x['t'] or x['b'][1]>1000)]; H=centro(SW[-1]['b']) if SW else None; print('   ocultar NIDO:',[(x['t'][:30],x['b'],x['ck']) for x in SW][:3])
        atras(2.5); M=tarjeta_mascota(); time.sleep(1.5)
        with Toma('mascota',45) as g:
            time.sleep(1.6); g.toca(M,1.0,'abrir')
            for _ in range(12):
                if busca('Surprise me') or busca('Sorpréndeme'): break
                time.sleep(.5)
            g.nota('abierto'); time.sleep(.8)
            for t,C in plan:
                g.toca(t,1.2,'pestaña')
                for c in C[:2]: g.toca(c,1.6,'elige')
            if H:
                g.toca(H,2.4,'ocultar'); foto('81-oculta'); g.toca(H,2.4,'mostrar')
        foto('80-mascota'); toca('Back to original',calla=True,espera=1); toca('Volver al original',calla=True,espera=1); atras(2); manda(ORDEN,'mascota')
def abre_mapa():
    for k in range(3):
        limpio(); toca('Chat history and shortcuts',espera=2.5,calla=True) or toca('Historial de chats y atajos',espera=2.5,calla=True)
        for _ in range(8):
            if toca('Map and compass',espera=5,calla=True) or toca('Mapa y brújula',espera=5,calla=True): return True
            desliza(1300,500,x=200,e=1.0)
        sh('input','keyevent','4'); time.sleep(1.5)
    return False
if quiere('mapas'):
    print('== mapas'); barra941(True); geo(-110.9747,32.2217); print('   mapa abierto:',abre_mapa()); geo(-110.9747,32.2217); time.sleep(4); arriba(4)
    D=[x for x in dump() if x['t'].startswith(('Map of','Mapa de'))]; b=D[0]['b'] if D else [0,600,720,1300]; cx,cy=(b[0]+b[2])//2,(b[1]+b[3])//2; print('   mapa',b)
    with Toma('mapas',24) as g:
        time.sleep(2.0)
        g.toca((cx,cy),0.12,'zoom'); g.toca((cx,cy),2.4,'zoom'); g.toca((cx,cy),0.12,'zoom'); g.toca((cx,cy),2.4,'zoom')
        g.desliza(cy+120,cy-160,ms=1100,x=cx-60,e=1.8); g.desliza(cy-80,cy+140,ms=1100,x=cx+80,e=1.8); time.sleep(1.5)
    foto('40-mapas'); manda(ORDEN,'mapas'); sh('input','keyevent','4'); time.sleep(2)
if quiere('memoria'):
    print('== memoria'); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(2); vuelve(); time.sleep(4); barra941(True); limpio(); vacia()
    with Toma('memoria',60) as g:
        time.sleep(1.4); g.toca(CAJA,.6,'caja'); g.teclea(TXT['r1']); time.sleep(.6); g.toca(ENVIAR,.8,'enviar'); sh('input','keyevent','111'); espera_fin(g,20); time.sleep(2.5)
        vacia() if False else None
        g.toca(CAJA,.6,'caja'); g.teclea(TXT['r2']); time.sleep(.6); g.toca(ENVIAR,.8,'enviar'); sh('input','keyevent','111'); espera_fin(g,20); time.sleep(3.5)
    foto('50-memoria'); print(todo(200)[:14]); manda(ORDEN,'memoria')
if quiere('acerca'):
    print('== acerca'); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(2); vuelve(); time.sleep(4); barra941(True); limpio()
    MEN=p('^Chat history and shortcuts$'); pulsa(*MEN,e=2.5); AB=None; n=0
    for n in range(6):
        AB=p('^About NIDO')
        if AB and AB[1]<1280: break
        AB=None
        desliza(1100,400,x=270,ms=500,e=1.2)
    print('   menú',MEN,'acerca',AB,'deslizar',n); sh('input','keyevent','4'); time.sleep(1.5); limpio()
    with Toma('acerca',16) as g:
        time.sleep(1.4); g.toca(MEN,1.4,'menu')
        for _ in range(n): g.desliza(1100,400,ms=500,x=270,e=1.0)
        g.toca(AB,1.0,'acerca'); g.nota('abierta'); time.sleep(5.5)
    foto('90-acerca'); print('   versión:',[t for t in todo(200) if t.startswith('v0.')][:2]); manda(ORDEN,'acerca'); sh('input','keyevent','4'); time.sleep(2)
if quiere('documentos'):
    print('== documentos'); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(2); vuelve(); time.sleep(4); barra941(True); limpio(); pregunta('documentos',TXT['doc'])

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 1400 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('rv161-g-064208')" 2>&1 | tail -3
