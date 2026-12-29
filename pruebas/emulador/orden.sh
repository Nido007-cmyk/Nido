# e2-charla2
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
subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True)
def todo(ancho=150,hasta=1560): return textos(desde=0,hasta=hasta,ancho=ancho)
sh('am','force-stop','team.nido.app')
def sin_ideas():
    # La hoja de ideas sale al abrir en frío sobre un chat vacío: se quita para siempre.
    for _ in range(8):
        d=[x['t'] for x in dump()]
        if 'Ideas para preguntar' in d:
            toca('No mostrar de nuevo',calla=True,espera=1); toca('Cerrar',calla=True,espera=1.5); return
        time.sleep(1.5)
sh('wm','size','720x1560'); sh('wm','density','280'); time.sleep(3); vuelve(); sin_ideas()
for q in('Ahora no','Entendido'): toca(q,calla=True,espera=1)
toca('Historial de chats y atajos',espera=2.5); print(todo(50)); toca('Traductor cara a cara',True,espera=3); foto('30-traductor'); print(todo(120))
# Una charla entera con «Conversar»: voz sintética al micrófono, video de la pantalla y sonido del altavoz.
MARCA='charla'
import base64, json, re, threading
def todo(ancho=150,hasta=1560): return textos(desde=0,hasta=hasta,ancho=ancho)
R=lambda c,t=300: (lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
P='https://huggingface.co/rhasspy/piper-voices/resolve/97f2183611472245675bc257b5849a85ad0e853e'
if not os.path.exists('/tmp/piper'): print(R('python3 -m pip install -q --target /tmp/piper piper-tts==1.9.2')[-300:])
VOZ={'es':'es/es_MX/claude/high/es_MX-claude-high','en':'en/en_US/ljspeech/medium/en_US-ljspeech-medium'}
for v in VOZ.values():
    f='/tmp/'+v.split('/')[-1]+'.onnx'
    if not os.path.exists(f): R(f'curl -fsSL --retry 5 -o {f} {P}/{v}.onnx && curl -fsSL --retry 5 -o {f}.json {P}/{v}.onnx.json')
CHARLA=[('es','Buenos días. Me duele el pecho desde hace dos horas.'),('en','Are you taking any medicine right now?'),('es','Sí, tomo una pastilla para la presión todas las mañanas.'),('en','Please sit down here. The doctor will see you in ten minutes.'),('es','¿Cuánto cuesta la consulta? No tengo seguro.'),('en','It costs forty dollars, but you can pay next week.')]
for i,(l,t) in enumerate(CHARLA):
    w=f'/tmp/c{i}.wav'
    if not os.path.exists(w):
        subprocess.run(['python3','-m','piper','-m','/tmp/'+VOZ[l].split('/')[-1]+'.onnx','-f','/tmp/_v.wav'],input=t,capture_output=True,text=True,env={**os.environ,'PYTHONPATH':'/tmp/piper'})
        R(f'ffmpeg -y -v error -i /tmp/_v.wav -af volume=-3dB -ar 48000 -ac 2 {w}')
    print(i,os.path.getsize(w) if os.path.exists(w) else 'SIN VOZ')
def altavoz_calla(f,seg=1.6,tope=90):
    """Espera a que la tablet hable y vuelva a callar, mirando lo que se graba del altavoz."""
    t0=time.time(); sonó=None; quieto=0; pos=os.path.getsize(f)
    while time.time()-t0<tope:
        time.sleep(.2); n=os.path.getsize(f)
        with open(f,'rb') as h: h.seek(pos); b=h.read(n-pos)
        pos=n; m=max((abs(int.from_bytes(b[k:k+2],'little',signed=True)) for k in range(0,len(b)-1,64)),default=0)
        if m>500: sonó=sonó or time.time(); quieto=time.time()
        elif sonó and time.time()-quieto>seg: return sonó-t0,quieto-t0
    return (sonó-t0 if sonó else None),None
print(todo(60))
R('adb logcat -c'); alt='/tmp/alt.wav'; R('rm -f '+alt)
g=subprocess.Popen(['parecord','--device=altavoz.monitor','--rate=48000','--channels=1','--format=s16le','--file-format=wav',alt]); ga=time.time(); time.sleep(.5)
gv=subprocess.Popen(['adb','shell','screenrecord --bit-rate 3000000 --size 720x1560 --time-limit 175 /sdcard/charla.mp4']); vt=time.time(); time.sleep(1.5)
mic=[]
assert toca('Conversar',espera=2.5), 'sin Conversar'
for i,(l,t) in enumerate(CHARLA):
    # Sin mirar la pantalla: con el micrófono animado, leerla tarda más que el turno.
    time.sleep(1.6 if i==0 else .9)
    mic.append((time.time(),i)); subprocess.run(['paplay','--device=voz',f'/tmp/c{i}.wav']); fin=time.time()
    a,b=altavoz_calla(alt); print(f'{i} {l} «{t}»: la voz empezó a los {a and round(a,1)} s y acabó a los {b and round(b,1)} s',flush=True)
    foto(f'c{i}-'+('mudo' if a is None else 'turno'))
toca('Parar',calla=True,espera=2); foto('charla-final'); print(todo(300))
gv.terminate(); R("adb shell pkill -2 screenrecord"); time.sleep(3); g.terminate(); g.wait()
print(R("adb logcat -d | grep -E 'traductor|whisper|ReactNativeJS' | cut -c1-260 | tail -80"))
R('adb pull /sdcard/charla.mp4 /tmp/charla.mp4')
# Junta pantalla, voz de la tablet y las voces de las dos personas, cada cosa en su sitio.
ent=['-i','/tmp/charla.mp4','-ss',str(round(vt-ga,2)),'-i',alt]; fil='[1:a]volume=1[a0];'; et='[a0]'
for t,i in mic: ent+=['-i',f'/tmp/c{i}.wav']; d=int(max(0,t-vt)*1000); k=len(mic) and mic.index((t,i))+2; fil+=f'[{k}:a]adelay={d}|{d}[a{k}];'; et+=f'[a{k}]'
fil+=f'{et}amix=inputs={len(mic)+1}:normalize=0[o]'
r=subprocess.run(['ffmpeg','-y','-v','error',*ent,'-filter_complex',fil,'-map','0:v','-map','[o]','-vf','fps=12,scale=480:-2','-c:v','libx264','-crf','30','-preset','slow','-pix_fmt','yuv420p','-c:a','aac','-b:a','48k','-shortest','-movflags','+faststart','/tmp/charla-lista.mp4'],capture_output=True,text=True); print(r.stderr[-600:])
b=base64.b64encode(open('/tmp/charla-lista.mp4','rb').read()).decode(); N=60000; T=[b[k:k+N] for k in range(0,len(b),N)]; print('video',len(b)*3//4,'bytes en',len(T),'trozos')
for k,x in enumerate(T):
    c={"name":f"VIDEO{MARCA}#{k:03d}/{len(T)}","head_sha":os.environ['GITHUB_SHA'],"status":"completed","conclusion":"neutral","output":{"title":"video","summary":"trozo","text":x}}
    for _ in range(4):
        if subprocess.run(['gh','api','-X','POST',f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs",'--input','-'],input=json.dumps(c),capture_output=True,text=True).returncode==0: break
        time.sleep(2)
def dilo(n,lado,texto,pre):
    B=[x for x in dump() if x['t']=='Escribir en vez de hablar' or 'instead' in x['t'].lower() or 'vez de falar' in x['t'].lower()]
    if not B: print('  sin botón de escribir',[x['t'] for x in dump() if x['c']]); return
    pulsa(*centro(sorted(B,key=lambda x:x['b'][1])[lado]['b']),e=2)
    c=caja()
    if not c: print('  sin caja'); return
    pulsa(*centro(c['b']),e=.6); sh('input','text',"'"+texto.replace(' ','%s').replace("'","")+"'"); time.sleep(1); foto(pre+'-escribe')
    t0=time.time()
    if not (toca('Traducir',calla=True,espera=1) or toca('Translate',calla=True,espera=1)): print('  sin Traducir',todo(60))
    while time.time()-t0<120:
        T=[x['t'] for x in dump()]
        if T and not any(x.startswith(('Traduciendo','Translating')) for x in T): break
        time.sleep(1)
    print(n,round(time.time()-t0),'s:',todo(200)); foto(pre)
dilo('es→en',-1,'Me duele el pecho desde hace 2 horas','31')
dilo('en→es',0,'Take one pill every 8 hours and do not drive','32')
dilo('es→en',-1,'Cuanto cuesta la consulta?','33')
toca('Frases',espera=2); foto('34-frases'); print(todo(60)); toca('Mi salud',calla=True,espera=1.5); foto('35-salud'); print(todo(60))
T=[x for x in dump() if x['c'] and 'alerg' in x['t'].lower()]
if T: pulsa(*centro(T[0]['b']),e=3); foto('36-frase'); print(todo(200))
toca('Estamos cara a cara',calla=True,espera=2) or toca('Estamos del mismo lado',calla=True,espera=2); foto('37-mismo-lado')
errores()
errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 1450 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('e2-charla2')" 2>&1 | tail -3
