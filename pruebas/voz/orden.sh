# v25-081258
cat > /tmp/lib.py <<'PYLIB'
import subprocess,re,time,sys,html,os
BOTON=('Buena respuesta','Mala respuesta','Reportar','Escuchar','Copiar respuesta','Ir al final','Esta respuesta')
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
        a=dict(re.findall(r'([\w-]+)="([^"]*)"',m[1])); b=[int(v) for v in re.findall(r'-?\d+',a.get('bounds','[0,0][0,0]'))]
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
        d=dump(); gen=not d or any(x['t'].startswith(('Detener la gen','Pensando')) for x in d); f=[x['t'] for x in d]
        quieto=quieto+1 if (not gen and f==antes) else 0; antes=f
        if quieto>=1: break
        time.sleep(.5)
    else:
        print('  (cortada a los',tope,'s)'); para(); d=dump()
    return d,time.time()-t0
def di(s,tope=170,muestra=True,ancho=420,n=8):
    if not caja(): pestana('chat')
    if not escribe(s): print('▶',s,'  SIN CAJA:',textos()[:5]); return []
    if not toca('Enviar mensaje',espera=.6,calla=True) and not toca('Enviar como emergencia',espera=.6,calla=True): print('  sin botón de enviar'); return []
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
    if not toca('Nuevo chat',calla=True,espera=2): print('  (sin Nuevo chat)')
    if busca('Cerrar'): toca('Cerrar',calla=True)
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
    if busca('Continuar sin puerta'): toca('Continuar sin puerta',espera=2.5)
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

VOCES={'es':'es_MX-claude-high','en':'en_US-lessac-medium','pt':'pt_BR-faber-medium'}
def graba_voz(texto,l='es',f='/tmp/voz.wav'):
    m=os.path.expanduser('~/voces/'+VOCES[l]+'.onnx')
    r=subprocess.run(['python3','-m','piper','-m',m,'-f',f],input=texto,capture_output=True,text=True)
    if r.returncode!=0: print('piper:',r.stderr[-400:])
    return f
def habla(texto,l='es',antes=.6):
    """Una voz sintética suena en el micrófono de la tablet."""
    f=graba_voz(texto,l); time.sleep(antes); subprocess.run(['paplay','--device=voz',f],capture_output=True)
def dura(f):
    o=subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f],capture_output=True,text=True).stdout.strip(); return float(o or 0)
_oido=None
def transcribe(f,l='es'):
    global _oido
    if _oido is None:
        from faster_whisper import WhisperModel
        _oido=WhisperModel('small',device='cpu',compute_type='int8')
    import numpy as np
    raw=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout
    seg,_=_oido.transcribe(np.frombuffer(raw,np.float32),language=l); return ' '.join(s.text.strip() for s in seg)
class Escucha:
    """Graba lo que sale por el altavoz de la tablet."""
    def __init__(s,f='/tmp/alt.wav'): s.f=f
    def __enter__(s): s.p=subprocess.Popen(['parecord','--device=altavoz.monitor','--file-format=wav',s.f]); time.sleep(.3); return s
    def __exit__(s,*a): s.p.terminate(); s.p.wait()
def volumen(f):
    o=subprocess.run(['ffmpeg','-i',f,'-af','volumedetect','-f','null','-'],capture_output=True,text=True).stderr
    m=re.search(r'max_volume: (\S+) dB',o); return m[1] if m else '?'
def _emu():
    """El servicio del emulador, con su ficha de acceso."""
    import grpc; sys.path.insert(0,'/tmp/pb')
    import emulator_controller_pb2 as pb, emulator_controller_pb2_grpc as rpc
    d=subprocess.run(['adb','emu','avd','discoverypath'],capture_output=True,text=True).stdout.splitlines()[0]
    ini=dict(l.strip().split('=',1) for l in open(d) if '=' in l)
    canal=grpc.insecure_channel('localhost:'+ini.get('grpc.port','8554')); tok=ini.get('grpc.token')
    return pb,rpc.EmulatorControllerStub(canal),([('authorization','Bearer '+tok)] if tok else [])
def al_micro(f,cola=.6):
    """Mete un WAV en el micrófono de la tablet, a su velocidad."""
    pb,st,meta=_emu(); rate=16000; n=rate//50*2
    raw=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(rate),'-f','s16le','-'],capture_output=True).stdout+b'\0'*int(rate*2*cola)
    def trozos():
        fmt=pb.AudioFormat(samplingRate=rate,channels=pb.AudioFormat.Mono,format=pb.AudioFormat.AUD_FMT_S16); t0=time.time()
        for i in range(0,len(raw),n):
            yield pb.AudioPacket(format=fmt,timestamp=int(i/2/rate*1e6),audio=raw[i:i+n])
            d=t0+(i+n)/2/rate-time.time()-.1
            if d>0: time.sleep(d)
    st.injectAudio(trozos(),metadata=meta)
PYLIB
cat > /tmp/foto.sh <<'FS'
adb exec-out screencap -p > captura.png
FS
cat > /tmp/a.py <<'PYORD'
import sys; sys.path.insert(0,'/tmp'); from lib import *
R=lambda c,t=60: (lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
sh('sync'); print(R('adb emu kill',20)[:100]); time.sleep(8)
print(R("sudo pkill -9 strace; sudo pkill -9 -f '/emulator/'; sudo pkill -9 qemu-system; sleep 2; pgrep -af 'qemu|emulator' | cut -c1-120"))
R('rm -rf ~/.android/avd/tablet.avd/*.lock'); print(R('pgrep -af Xvfb') or 'sin pantalla'); 
if not R('pgrep Xvfb'): subprocess.Popen(['Xvfb',':7','-screen','0','1280x2000x24'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True); time.sleep(2)
env=dict(os.environ,DISPLAY=':7',PULSE_SERVER='unix:/run/user/1001/pulse/native',ANDROID_AVD_HOME=os.path.expanduser('~/.android/avd'),XDG_RUNTIME_DIR='/run/user/1001')
log=open('/tmp/emu7.log','w')
subprocess.Popen([os.environ['ANDROID_HOME']+'/emulator/emulator','-avd','tablet','-audio','pa','-allow-host-audio','-no-boot-anim','-gpu','swiftshader_indirect','-no-snapshot','-camera-back','none','-camera-front','none','-no-metrics','-feature','-VirtioSndCard'],stdout=log,stderr=log,env=env,start_new_session=True)
print(R("timeout 240 adb wait-for-device shell 'while [ \"$(getprop sys.boot_completed)\" != 1 ]; do sleep 2; done; echo arrancada'",260))
print(R('grep -iE "audio driver|error|fatal|xcb|audio" /tmp/emu7.log | head; tail -3 /tmp/emu7.log; pgrep -af qemu-system | cut -c1-150; pactl list short clients; pactl list short sink-inputs; pactl list short source-outputs'))
time.sleep(15); sh('settings','put','global','window_animation_scale','0'); sh('settings','put','global','transition_animation_scale','0'); sh('settings','put','global','animator_duration_scale','0')
sh('monkey','-p','team.nido.app','-c','android.intent.category.LAUNCHER','1'); time.sleep(25); print(textos(desde=0,hasta=1900)[:20])
toca('Continuar sin puerta',calla=True,espera=10); R('adb root'); time.sleep(3); R('adb wait-for-device'); print('micro',R('adb emu avd hostmicon'))
if busca('Prueba preguntar'): toca('Descartar',calla=True)
f=graba_voz('Recuérdame llamar a mamá mañana a las cinco de la tarde','es','/tmp/d.wav')
def prueba(como):
    N=[x for x in dump() if x['t']=='Dictar por voz']; b=centro(N[0]['b']) if N else (158,1670); R('adb logcat -c')
    sh('input','tap',str(b[0]),str(b[1])); time.sleep(1.2)
    if como=='pulse': subprocess.run(['paplay','--device=voz',f])
    else: al_micro(f)
    time.sleep(.3); R("adb shell 'cp /data/data/team.nido.app/cache/dictation-*.wav /sdcard/copia.wav'"); R('rm -f /tmp/copia.wav; adb pull /sdcard/copia.wav /tmp/copia.wav'); sh('input','tap',str(b[0]),str(b[1])); t0=time.time(); r=''
    R('ffmpeg -y -v error -f s16le -ar 16000 -ac 1 -i /tmp/copia.wav /tmp/copia2.wav'); print(como,'lo grabado', volumen('/tmp/copia2.wav'), dura('/tmp/copia2.wav'), transcribe('/tmp/copia2.wav'))
    while time.time()-t0<60:
        c=caja(); r=c['t'] if c else ''
        if r and not r.startswith(('Pregunta','Ask','Pergunte')): break
        time.sleep(.4)
    print('NIDO escribió a los',round(time.time()-t0,1),repr(r))
prueba('pulse'); foto('a'); prueba('grpc')
print(R("adb logcat -d -v time | grep -iE 'ranchu|goldfish|audio_hw' | tail -5 | cut -c1-200"))

errores()
PYORD
mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 420 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('v25-081258')" 2>&1 | tail -3
