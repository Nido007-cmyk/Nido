# fin81-g-140121
[ "$GITHUB_SHA" = "fcf1aecdc8e15d24c52ad6d52553e19966c91c69" ] || { echo 'orden de otra tablet'; exit 0; }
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
ORDEN='fin81-140121'; ARGS=''.split()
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
# Guardar un respaldo en una carpeta y restaurarlo en el mismo teléfono: el de ahora y uno sin huella (como hasta la 0.1.156)
import json,re
LG='es'
W=dict(es=dict(lang='Español',go='Continuar',dl='Iniciar descarga',done='Empezar a chatear',nxt='Siguiente',start='Empezar'))[LG]
def asistente(ya=False):
    if not ya: sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(14)
    for q in('Allow','Permitir','Continue without gate','Continuar sin puerta','Abrir NIDO','Open NIDO'): toca(q,calla=True)
    time.sleep(2)
    for _ in range(3):
        if toca(W['lang'],calla=True,espera=2.5): break
        desliza(1500,600)
    arriba(3); desliza(1500,600)
    for _ in range(4):
        if toca(W['go'],calla=True,espera=2.5): break
        desliza(1500,600)
    desliza(1500,600); t0=time.time(); toca(W['dl'],calla=True,espera=5)
    while time.time()-t0<3300:
        T=[x['t'] for x in dump()]
        if W['done'] in T or any(t in('Saltar','Skip') or t.startswith('Pregunta lo que') for t in T): break
        time.sleep(5)
    print('listo a los',round(time.time()-t0),'s'); toca(W['done'],espera=6)
    for k in range(3):
        if not toca(W['nxt'],calla=True,espera=2): break
    toca(W['start'],calla=True,espera=2)
def foco():
    o=sh('dumpsys','window'); m=re.search(r'mCurrentFocus=(.*)',o); return m[1].strip()[-90:] if m else ''
def mete():
    time.sleep(2.5); f=foco()
    if 'Biometric' in f or 'Confirm' in f: sh('input','text','1234'); time.sleep(.8); sh('input','keyevent','66'); time.sleep(3.5); return True
    return False
def dentro(): return any(x['t'] in('Chat','Ajustes','Settings') for x in dump())
def abre():
    sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(5); mete()
    for k in range(3):
        if dentro(): return True
        toca('Reintentar',espera=.5,calla=True); mete()
    return dentro()
def sin_consejo():
    if any('Prueba preguntar' in t for t in todo()):
        toca('No mostrar de nuevo',calla=True,espera=1); toca('Cerrar',calla=True,espera=2)
    print('   consejo a la vista:', any('Prueba preguntar' in t for t in todo()))
def reabre(): subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(1); r=abre(); toca('Ahora no',calla=True); return r
def ajustes(q):
    pestana('ajustes'); arriba(3); escribe(q); time.sleep(1.2)
    if teclado(): sh('input','keyevent','111'); time.sleep(1)
def capturas(palabra,titulo):
    ajustes(palabra); N=[x for x in dump() if x['cls']=='Switch' and x['t'].startswith(titulo) and x['b'][2]-x['b'][0]>300]
    if N and not N[0]['ck']: pulsa(*centro(N[0]['b']),e=2)
def elige(cual,previa='z'):
    """En el selector del sistema, el archivo que contenga ese texto; espera a la pregunta y dice cuánto tardó."""
    if not [x for x in dump() if x['t'].startswith(cual)]:
        toca('Show roots',espera=1.5,calla=True); toca('Documents',espera=2.5,calla=True) or toca('sdk_gphone64_x86_64',espera=2.5,calla=True); toca('Documents',espera=2.5,calla=True)
    f=[x for x in dump() if x['t'].startswith(cual)]; print('   en el selector:',[x['t'] for x in f][:3])
    if not f: foto(previa+'-selector'); return False
    t0=time.time(); pulsa(*centro(f[0]['b']),e=1); foto(previa+'-comprobando')
    for _ in range(60):
        D=dump(); q=[x['t'] for x in D if 'eemplazar' in x['t'] or 'no es un respaldo' in x['t'] or 'No se pudo' in x['t'] or 'no abre' in x['t']]
        if q: break
        time.sleep(1)
    print('   a los',round(time.time()-t0),'s:',q[0][:330] if q else textos(desde=0,hasta=1900,ancho=200)[:5]); foto(previa+'-pregunta'); return bool(q) and 'eemplazar' in q[0]
def acepta(previa='z'):
    R=[x for x in dump() if x['t']=='Restaurar' and x['c']]
    if not R: print('   sin botón Restaurar'); return
    t0=time.time(); pulsa(*centro(R[-1]['b']),e=1.5); print('   pidió el PIN:',mete())
    for _ in range(80):
        T=textos(desde=0,hasta=1900,ancho=300)
        if any(re.search('Restaurado|Error|no quedó bien|No se pudo',t) for t in T): break
        time.sleep(1)
    print('   fin a los',round(time.time()-t0),'s:',[t for t in T if re.search('estaur|Error|pudo',t)][:4]); foto(previa+'-fin'); toca('OK',calla=True) or toca('Entendido',calla=True); time.sleep(1)
def borra():
    nuevo(); di('borra la nota del garaje',tope=40,n=2); toca('Borrar nota',n=1,calla=True) or toca('Borrar nota',calla=True); time.sleep(2); di('lee la nota del garaje',tope=40,n=2); di('olvida que mi perro se llama Bruno',tope=40,n=2); toca('Olvidar',calla=True); time.sleep(1); di('como se llama mi perro',tope=60,n=2)
def comprueba(): nuevo(); a=di('lee la nota del garaje',tope=40,n=2); b=di('como se llama mi perro',tope=60,n=2); print('   ¿VUELVE LA NOTA?','verde' in ' '.join(a),' ¿Y EL PERRO?','Bruno' in ' '.join(b))
def guarda():
    toca('Entendido',espera=2); toca('Guardar en una carpeta',espera=4)
    for q in('USE THIS FOLDER','Use this folder','USAR ESTA CARPETA','Usar esta carpeta'):
        if toca(q,espera=2.5,calla=True): break
    for q in('ALLOW','Allow','PERMITIR','Permitir'):
        if toca(q,espera=3,calla=True): break
    for _ in range(40):
        T=textos(desde=0,hasta=1900,ancho=200)
        if any('Guardado' in t or 'Error' in t for t in T): break
        time.sleep(1)
    print('tras guardar:',T[:4]); toca('Entendido',calla=True) or toca('OK',calla=True)


def teclea(s,quien):
    """Escribe por trozos en la caja cuyo texto empieza por «quien» y comprueba lo escrito."""
    for v in range(4):
        E=[x for x in dump() if x['cls']=='EditText' and (x['t'].startswith(quien) or (v and x['t'][:6]==s[:6]))]
        if not E: print('   sin la caja',quien); return False
        pulsa(*centro(E[0]['b']),e=.8); sh('input','keycombination','113','29'); sh('input','keyevent','67'); time.sleep(.4)
        for k in range(0,len(s),8): sh('input','text',s[k:k+8]); time.sleep(.25+.15*v)
        time.sleep(.8)
        if any(x['t']==s for x in dump() if x['cls']=='EditText'): sh('input','keyevent','111'); time.sleep(1); return True
    print('   la caja no quedó igual:',[(len(x['t'])) for x in dump() if x['cls']=='EditText']); return False

def caidas(): return subprocess.run('adb logcat -b crash -d | grep -c "Fatal signal"',shell=True,capture_output=True,text=True).stdout.strip()
def busca_guias(): nuevo(); di('como curo una quemadura',tope=60,n=1,ancho=90); di('que es la fotosintesis',tope=60,n=1,ancho=90)
def estado(q): print('   ['+q+'] caídas nativas:',caidas(),'| delante:',app().split('/')[0])

def disco(q):
    print('   ['+q+'] en el disco:'); subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True)
    print(subprocess.run("adb shell 'cd /data/data/team.nido.app && find . -type f -size +0 | grep -v shared_prefs | xargs ls -la'",shell=True,capture_output=True,text=True).stdout[:1800])
def fin_borrado(q,tope=90):
    t0=time.time()
    for k in range(int(tope/2.5)):
        T=textos(desde=0,hasta=1900,ancho=90)
        if k<3 or k%6==0: print('  ',round(time.time()-t0),'s:',T[:4])
        if any('dispositivo' in t or 'Idioma' in t or 'Your device' in t or 'Paso 1' in t or 'Tu dispositivo' in t or 'Language' in t for t in T) and not any('Confirmar rest' in t or 'Ajustes'==t for t in T): break
        time.sleep(1)
    print('   ['+q+'] a los',round(time.time()-t0),'s:',T[:8]); foto(q); estado(q)
def permisos():
    for q in('Allow','Permitir','While using the app','Mientras se usa la app','Ahora no'): toca(q,calla=True,espera=1)
def version(): return re.findall(r'versionName=(\S+)',sh('dumpsys','package','team.nido.app'))[:1]
def alarmas():
    o=sh('dumpsys','alarm'); v=[l.strip()[:150] for l in o.split('\n') if 'team.nido.app' in l and ('RTC' in l or 'tag=' in l or 'Alarm{' in l)]; return len(v),v[:4]
def avisos(): 
    o=sh('dumpsys','notification','--noredact'); return re.findall(r'android\.(?:title|text)=\S+ \(([^)]*)\)',o)[:10]
def geo(lon,lat): subprocess.run(['adb','emu','geo','fix',str(lon),str(lat)])
def todo(ancho=150,hasta=1900): return textos(desde=0,hasta=hasta,ancho=ancho)
def al_mapa(lon=-117.1611,lat=32.7157):
    geo(lon,lat); pestana('chat'); toca('Historial de chats y atajos',espera=3); toca('Mapa y brújula',espera=5); permisos(); geo(lon,lat); time.sleep(3)
def lee_mapa(tit,vueltas=5):
    v=[]
    for _ in range(vueltas):
        for t in todo(220):
            if t not in v: v.append(t)
        desliza(1500,500)
    print('--- '+tit); print('\n'.join('   '+t for t in v)); return v
def boton(rx,vueltas=7,arr=True):
    """Baja hasta ver un botón que case y lo devuelve."""
    if arr: arriba(4)
    for _ in range(vueltas):
        N=[x for x in dump() if x['c'] and re.search(rx,x['t']) and 200<centro(x['b'])[1]<1720]
        if N: return N[0]
        desliza(1400,700)
    return None
def baja_mapa(rx,tope=900):
    b=boton(rx)
    if not b: print('   no está el botón',rx); return False
    print('   botón:',b['t']); t0=time.time(); pulsa(*centro(b['b']),e=3); foto('bajando'); ult=''
    while time.time()-t0<tope:
        T=' | '.join(todo(120)); m=re.search(r'Descargando: \d+ %|Comprobando[^|]*|Verificando[^|]*|Instalando[^|]*|La descarga falló[^|]*',T)
        q=m[0] if m else ''
        if q and q!=ult and (int(re.sub(r'\D','',q) or 0)%20==0 or 'Descargando' not in q): print('  ',round(time.time()-t0),'s:',q[:120]); 
        ult=q
        if not q and time.time()-t0>12: break
        if 'falló' in q: return False
        time.sleep(3)
    print('   terminó a los',round(time.time()-t0),'s'); return True
def busca_lugar(q,lon=-117.1611,lat=32.7157):
    arriba(5); geo(lon,lat); E=[x for x in dump() if x['cls']=='EditText']
    if not E:
        b=boton('Buscar un lugar|Buscar',3); 
        if b: pulsa(*centro(b['b']),e=2)
    t=escribe(q); time.sleep(2.5); 
    if teclado(): sh('input','keyevent','111'); time.sleep(1)
    R=[x for x in dump() if x['c'] and re.search(r'\d (km|m|mi|ft)\b',x['t'])]
    print('   «'+q+'»:',[x['t'].replace('\n',' / ')[:110] for x in R][:4]); return R
def ruta(q,**k):
    R=busca_lugar(q,**k)
    if not R: foto('sin-'+norm(q).replace(' ','-')); return
    t0=time.time(); pulsa(*centro(R[0]['b']),e=2)
    for _ in range(40):
        T=todo(170)
        if any(re.search(r'\d+ min|\d+ h|Cómo llegar|Empezar|No hay',t) for t in T): break
        time.sleep(1)
    print('   ruta a los',round(time.time()-t0,1),'s:',[t for t in T if re.search(r'\d|ruta|Empez',t)][:14]); foto('ruta-'+norm(q).replace(' ','-')[:24])
def tirones(q):
    sh('dumpsys','gfxinfo','team.nido.app','reset')
    for a,b,c,d in((600,900,300,900),(300,900,800,900),(600,1100,600,700),(600,700,600,1100),(800,900,300,700)): sh('input','swipe',str(a),str(b),str(c),str(d),'260'); time.sleep(.5)
    o=sh('dumpsys','gfxinfo','team.nido.app'); print('   ['+q+'] cuadros:',re.findall(r'Total frames rendered: (\d+)',o)[:1],'| peor 99%:',re.findall(r'99th percentile: (\d+)ms',o)[:1],'| mitad:',re.findall(r'50th percentile: (\d+)ms',o)[:1])

def puerta():
    for _ in range(6):
        if toca('Abrir NIDO',calla=True,espera=2.5) or toca('Continuar sin puerta',calla=True,espera=2.5): break
        if dentro(): break
        time.sleep(1)
def reabre(): subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(1); sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(6); puerta(); toca('Ahora no',calla=True); sin_consejo(); print('   dentro:',dentro()); return dentro()

def tam(w,h,d,n):
    sh('wm','size',f'{w}x{h}'); sh('wm','density',str(d)); time.sleep(3.5); print(f'== {n} ({round(w*160/d)}x{round(h*160/d)} dp)')
def tab(n,y0=.86):
    D=dump(); H=max([x['b'][3] for x in D] or [1900]); N=[x for x in D if x['t'].split(',')[0]==n and x['b'][1]>H*y0]
    if N: pulsa(*centro(N[-1]['b']),e=2); return True
    print('  sin pestaña',n); return False
def cuadros(q,f=None,s=4):
    sh('dumpsys','gfxinfo','team.nido.app','reset'); (f() if f else None); time.sleep(s); o=sh('dumpsys','gfxinfo','team.nido.app')
    print('   ['+q+'] cuadros en',s,'s:',re.findall(r'Total frames rendered: (\d+)',o)[:1],'| mitad',re.findall(r'50th percentile: (\d+)',o)[:1],'ms | 95%',re.findall(r'95th percentile: (\d+)',o)[:1],'ms')
def memoria(q): o=sh('dumpsys','meminfo','team.nido.app'); print('   ['+q+'] memoria:',re.findall(r'TOTAL PSS:\s+(\d+)',o)[:1],'KB | gráficos',re.findall(r'Graphics:\s+(\d+)',o)[:1])
def mascota_guardada(): return subprocess.run("adb root >/dev/null 2>&1; sleep 1; adb wait-for-device; adb shell cat /data/data/team.nido.app/files/settings.json | grep -o '\"mascotLook\":{[^}]*}'",shell=True,capture_output=True,text=True).stdout.strip()[:330]

def eventos(q,seg=8):
    o=subprocess.run(f'adb shell "timeout {seg} uiautomator events"',shell=True,capture_output=True,text=True).stdout; t0=time.time(); d=subprocess.run('adb shell "rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml"',shell=True,capture_output=True,text=True); print('   ['+q+'] avisos de accesibilidad en',seg,'s:',o.count('EventType:'),'| volcado en',round(time.time()-t0,1),'s:',(d.stdout+d.stderr).strip()[:60])
def dentro_app(): return 'team.nido.app' in app()
def ve(q,espera=1.6,**k): r=toca(q,espera=espera,**k); print('  ',q,'→',r); return r
def ideas_fuera():
    if any('Prueba preguntar' in t for t in todo()): foto('ideas-al-abrir'); toca('No mostrar de nuevo',calla=True,espera=.6); toca('Cerrar',calla=True,espera=1.5)

def al_frente():
    """NIDO delante de verdad: sin el marcador ni un diálogo del sistema encima."""
    subprocess.run('adb shell am force-stop com.google.android.dialer',shell=True)
    for k in range(8):
        a=app()
        if 'permissioncontroller' in a: toca('Don’t allow',calla=True,espera=2) or toca("Don't allow",calla=True,espera=2) or atras(1.5)
        elif 'team.nido.app' in a:
            if toca('Abrir NIDO',calla=True,espera=3) or toca('Continuar sin puerta',calla=True,espera=3): continue
            return True
        else: sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(4)
    print('   NIDO NO ESTÁ DELANTE:',app()); foto('no-delante'); return False

MAL=[]
def bien(q,ok,extra=''):
    print(('   ✓ ' if ok else '   ✗ MAL ')+q,extra); (None if ok else MAL.append(q)); return ok
def alto(): D=dump(); return max([x['b'][3] for x in D] or [1900])
def guia_arriba(q,palabra):
    """La guía de esa palabra, con su cabecera a la vista cerca de arriba."""
    D=dump(); H=max([x['b'][3] for x in D] or [1900]); N=[x for x in D if x['t'].startswith(('Guía «','Leer la guía entera, Guía «')) or 'Guía «' in x['t'][:60]]
    M=[x for x in N if palabra.lower() in x['t'][:120].lower()]; y=M[0]['b'][1] if M else None
    r=bien('['+q+'] empieza arriba',y is not None and y<H*.42,f'y={y} de {H} | a la vista: {[x["t"][:60] for x in N][:2]}'); foto('g-'+norm(q).replace(' ','-')[:24]); return r
def pt(n):
    D=dump(); H=max([x['b'][3] for x in D] or [1700]); N=[x for x in D if x['t'].split(',')[0]==n and x['b'][1]>H*.8]
    if N: pulsa(*centro(N[-1]['b']),e=2.2); return True
    al_frente(); D=dump(); H=max([x['b'][3] for x in D] or [1700]); N=[x for x in D if x['t'].split(',')[0]==n and x['b'][1]>H*.8]
    if N: pulsa(*centro(N[-1]['b']),e=2.2); return True
    print('  sin pestaña',n,app()); return False
def nuevo_():
    pt('Chat'); D=dump(); N=[x for x in D if x['t']=='Nuevo chat' and x['b'][0]>200]; (pulsa(*centro(N[-1]['b']),e=2) if N else print('  sin Nuevo chat'))
    for q in('Cerrar','Ahora no','Entendido'): toca(q,calla=True,espera=.6)
def pregunta(s,espera=7,cierra=True):
    c=caja(); pulsa(*centro(c['b']),e=.9); sh('input','text',s.replace(' ','%s')); time.sleep(.9)
    if cierra and teclado(): sh('input','keyevent','111'); time.sleep(1.2)
    return toca('Enviar mensaje',calla=True,espera=espera) or toca('Enviar como emergencia',espera=espera)
def vista(): return [x['t'].replace('\n',' / ')[:60] for x in sorted(dump(),key=lambda x:x['b'][1]) if x['t'].strip() and 150<x['b'][1]<alto()*.72 and len(x['t'])>6][:3]
def guias(tit):
    print('== '+tit+': seis guías seguidas desde Emergencia')
    for q,p in(('Atragantamiento','Atragantamiento'),('RCP','RCP'),('Hemorragia','Hemorragia'),('Quemaduras','Quemaduras'),('Terremoto','Terremoto'),('Huracán','Hurac')): pt('Emergencia'); toca(q,espera=6); guia_arriba(tit+' '+q,p)
def chat(tit):
    print('== '+tit+': en el chat'); nuevo_(); bien(tit+' chat nuevo con NIDO',any('Vestir a tu mascota' in x['t'] for x in dump()))
    pregunta('que hago si alguien se atraganta'); guia_arriba(tit+' primera','Atragantamiento'); pregunta('como curo una quemadura',cierra=False); guia_arriba(tit+' segunda, con el teclado','Quemaduras'); (sh('input','keyevent','111') if teclado() else None); time.sleep(1.5); guia_arriba(tit+' al cerrar el teclado','Quemaduras')
    H=alto(); sh('input','swipe','400',str(int(H*.62)),'400',str(int(H*.3)),'500'); time.sleep(1.6); a=vista(); pt('Biblioteca'); pt('Chat'); time.sleep(1.5); b=vista(); bien(tit+' al volver, donde estaba',a==b,f'{a} → {b}'); foto('v-'+norm(tit).replace(' ','-'))
    nuevo_(); bien(tit+' chat nuevo con NIDO, tras el teclado',any('Vestir a tu mascota' in x['t'] for x in dump())); foto('n-'+norm(tit).replace(' ','-'))
for q in('BLUETOOTH_CONNECT','BLUETOOTH_SCAN','BLUETOOTH_ADVERTISE','NEARBY_WIFI_DEVICES','POST_NOTIFICATIONS'): sh('pm','grant','team.nido.app','android.permission.'+q)
asistente(); al_frente(); ideas_fuera(); capturas('capturas','Permitir capturas de pantalla'); pt('NIDO'); toca('Entiendo y acepto',calla=True,espera=3)

import base64
def letras(p):
    for n in('Chat','Emergencia','Biblioteca','NIDO','Ajustes'): pt(n); foto(p+'-'+norm(n))
    pt('Chat'); toca('Historial de chats y atajos',espera=2.5); foto(p+'-cajon'); atras(1.5)

print('== a tamaño de teléfono, con el código que se publica'); telefono(); al_frente(); subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True)
def quieta():
    a=None
    for _ in range(8):
        b=vista()
        if a==b: return b
        a=b; time.sleep(1)
    return a
FL='Ir al final del chat'
def flecha(tit):
    """La flecha de ir al final no toca ningún texto de la conversación."""
    D=dump(); F=[x for x in D if x['c'] and re.search('final|último mensaje',x['t']) and x['b'][2]-x['b'][0]<220]
    if not F: print('   (sin flecha:',tit,')'); return
    f=F[0]['b']; E=[x for x in D if x['cls']=='EditText']; tope=E[0]['b'][1] if E else 9999
    T=[x for x in D if x['cls']=='TextView' and x['t'].strip() and x['b'][3]>f[1] and x['b'][1]<f[3] and x['b'][2]>f[0] and x['b'][0]<f[2] and x['b'][1]<tope]
    bien(tit+' la flecha no tapa texto',not T,f'flecha {f} | {[ (x["t"][:40],x["b"]) for x in T][:3]}')
def una_vez(tit):
    T=[x['t'] for x in dump()]; bien(tit+' sin tarjeta repetida',not any('Fuente principal' in t for t in T)); 
SEIS=[('Atragantamiento','Atragantamiento'),('RCP','RCP'),('Hemorragia','Hemorragia'),('Quemaduras','Quemaduras'),('Terremoto','Terremoto'),('Huracán','Hurac')]
def tanda(tit,L):
    print('== '+tit)
    for q,p_ in L: pt('Emergencia'); toca(q,espera=6); guia_arriba(tit+' '+q,p_); flecha(tit+' '+q); una_vez(tit+' '+q)
tanda('teléfono',SEIS); nuevo_(); tanda('del revés, en un chat nuevo',SEIS[::-1])
print('== volver al chat'); H=alto()
for k,(y1,y2) in enumerate(((.62,.3),(.7,.35),(.35,.7),(.6,.4))):
    sh('input','swipe','400',str(int(H*y1)),'400',str(int(H*y2)),'500'); time.sleep(1); a=quieta(); flecha(f'corrido {k+1}'); pt(('Biblioteca','NIDO','Emergencia','Ajustes')[k]); pt('Chat'); time.sleep(1.5); b=quieta(); bien(f'al volver {k+1}, donde estaba',a==b,f'{a} → {b}')
chat('teléfono')
print('== el brazo y los toques'); hora('09:41:00'); barra('0941',False); demo('command','network','-e','mobile','hide')
pt('Chat'); pregunta('que hago si alguien se atraganta'); D=dump(); N=[x for x in D if x['t']=='Nuevo chat' and x['b'][0]>200]; NC=centro(N[-1]['b'])
with Toma('saludo',7) as g: time.sleep(.6); g.toca(NC,4.6,'nuevo chat')
foto('saludo-fin'); manda(ORDEN,'saludo')
V=p('Vestir a tu mascota'); pulsa(*V,e=2.5); O={k:p('^Conjuntos: '+k) for k in('Explorador','Invierno','Rescate','Lector')}; S=p('^Sorpréndeme$'); atras(2)
with Toma('vestir',16) as g:
    time.sleep(.8); g.toca(V,3.6,'abrir')
    for k in('Rescate','Invierno'): g.toca(O[k],2.0,k)
    for k in range(2): g.toca(S,1.8,'sorpresa')
foto('vestir-fin'); toca('Como de fábrica',calla=True,espera=1.5); atras(2); manda(ORDEN,'vestir')
nuevo_(); D=dump(); Q=lambda t:[centro(x['b']) for x in D if x['t'].split(',')[0]==t and x['c']]; TQ=[('nota',Q('Guarda una nota')),('sos',[centro(x['b']) for x in D if x['c'] and 'Abrir Emergencia' in x['t']]),('chat',Q('Chat')),('bib',Q('Biblioteca')),('nido',Q('NIDO')),('aju',Q('Ajustes'))]; print([ (a,len(b)) for a,b in TQ])
with Toma('toques',16) as g:
    time.sleep(.6)
    for a,b in TQ:
        if b: g.toca(b[-1],2.1,a)
manda(ORDEN,'toques'); demo('command','exit')
print('== todas las pestañas, con la letra a 1, 1,3 y 2')
def cinco(p_):
    for n in('Chat','Emergencia','Biblioteca','NIDO','Ajustes'): pt(n); foto(p_+'-'+norm(n))
    pt('Chat'); toca('Historial de chats y atajos',espera=2); foto(p_+'-cajon'); atras(1.2)
for fs,n in(('1.0','f1'),('1.3','f13'),('2.0','f2')):
    sh('settings','put','system','font_scale',fs); time.sleep(4); al_frente(); nuevo_(); cinco(n)
sh('settings','put','system','font_scale','1.0'); time.sleep(3)
sh('wm','size','reset'); sh('wm','density','reset'); time.sleep(3); al_frente(); memoria('al final'); print('MAL:',MAL or 'nada')

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 2700 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('fin81-g-140121')" 2>&1 | tail -3
