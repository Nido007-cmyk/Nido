# e2-charla10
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
def todo(ancho=150,hasta=1560): return textos(desde=0,hasta=hasta,ancho=ancho)
_R=lambda c,t=400: (lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
if not os.path.exists('/tmp/apk4/app-release.apk'): print(_R('mkdir -p /tmp/apk4; cd /tmp/apk4 && gh run download 52621622732 -R "$GITHUB_REPOSITORY" -n apk-x86_64; ls -la /tmp/apk4'))
print('instala',_R('adb root >/dev/null; sleep 3; adb wait-for-device; adb install -r /tmp/apk4/app-release.apk')[-200:]); vuelve(); time.sleep(6)
subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True)
def sin_ideas():
    # La hoja de ideas sale al abrir en frío sobre un chat vacío: se quita para siempre.
    for _ in range(8):
        d=[x['t'] for x in dump()]
        if 'Ideas para preguntar' in d:
            toca('No mostrar de nuevo',calla=True,espera=1); toca('Cerrar',calla=True,espera=1.5); return
        time.sleep(1.5)
sh('wm','size','720x1560'); sh('wm','density','280'); time.sleep(3); vuelve(); sin_ideas()
for q in('Ahora no','Entendido'): toca(q,calla=True,espera=1)
import base64, json, re, threading, socket, wave, struct
R=lambda c,t=300: (lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
def escucha():
    with socket.socket() as s: s.settimeout(1); return s.connect_ex(('127.0.0.1',8554))==0
if not escucha() or R('pgrep strace'):
    R('pkill -9 strace; pkill -9 -f qemu-system; sleep 3; rm -f $HOME/.android/avd/tablet.avd/*.lock')
    subprocess.Popen('nohup $ANDROID_HOME/emulator/emulator -avd tablet -no-window -allow-host-audio -no-boot-anim -gpu swiftshader_indirect -no-snapshot -camera-back emulated -camera-front none -grpc 8554 > /tmp/em9.log 2>&1 &',shell=True)
    print(R('timeout 240 adb wait-for-device shell \'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done\'; adb root; sleep 3; adb wait-for-device; adb devices',260)); time.sleep(15)
if not os.path.exists('/tmp/grpcpy/emulator_controller_pb2_grpc.py'):
    print(R('python3 -m pip install -q --target /tmp/grpcpy grpcio-tools==1.76.0 2>&1 | tail -2; cd /tmp/grpcpy && cp $ANDROID_HOME/emulator/lib/emulator_controller.proto . && PYTHONPATH=/tmp/grpcpy python3 -m grpc_tools.protoc -I. --python_out=. --grpc_python_out=. emulator_controller.proto; ls /tmp/grpcpy | grep emulator'))
sys.path.insert(0,'/tmp/grpcpy')
import grpc, emulator_controller_pb2 as pb, emulator_controller_pb2_grpc as rpc
canal=grpc.insecure_channel('127.0.0.1:8554',options=[('grpc.max_receive_message_length',50000000)]); emu=rpc.EmulatorControllerStub(canal)
FMT=pb.AudioFormat(samplingRate=44100,channels=pb.AudioFormat.Mono,format=pb.AudioFormat.AUD_FMT_S16)
class Altavoz(threading.Thread):
    """Lo que dice la tablet, con la hora a la que sonó."""
    def __init__(s): super().__init__(daemon=True); s.t=[]; s.fuerte=0; s.primero=None
    def run(s):
        try:
            for p in emu.streamAudio(FMT):
                a=p.audio; now=time.time(); s.t.append((now,a)); m=max((abs(x) for x in struct.unpack(f'<{len(a)//2}h',a[:len(a)//2*2])[::16]),default=0)
                if m>500: s.fuerte=now
        except Exception as e: print('altavoz',str(e)[:200])
def abierto():
    """¿Está la app grabando ahora? Lo dice el propio Android."""
    L=[x for x in R('adb shell dumpsys audio | grep -E "rec (start|update|stop) riid.*team.nido.app" | tail -1').splitlines() if 'rec ' in x]
    return bool(L) and ' stop ' not in L[-1]
def micro(tope=60):
    t0=time.time()
    while time.time()-t0<tope:
        if abierto(): return round(time.time()-t0,1)
        time.sleep(.1)
    return None
def habla(f,antes=.9,despues=2.2):
    """Una voz al micrófono, en tiempo real y sin huecos: silencio, la voz y silencio. Dice cuándo empezó y acabó la voz."""
    w=wave.open(f); v=w.readframes(w.getnframes()); Z=lambda s: bytes(2*int(44100*s)); d=Z(antes)+v+Z(despues); n=44100*2//50; ini=time.time()
    def trozos():
        for k in range(0,len(d),n):
            yield pb.AudioPacket(format=FMT,timestamp=int(time.time()*1e6),audio=d[k:k+n]); time.sleep(max(0,ini+(k//n+1)*.02-time.time()-.1))
    try: emu.injectAudio(trozos())
    except Exception as e: print('inject',str(e)[:200])
    return ini+antes, ini+antes+len(v)/88200
P='https://huggingface.co/rhasspy/piper-voices/resolve/97f2183611472245675bc257b5849a85ad0e853e'
if not os.path.exists('/tmp/piper'): print(R('python3 -m pip install -q --target /tmp/piper piper-tts==1.9.2')[-300:])
VOZ={'es':'es/es_MX/claude/high/es_MX-claude-high','en':'en/en_US/ljspeech/medium/en_US-ljspeech-medium'}
for v in VOZ.values():
    f='/tmp/'+v.split('/')[-1]+'.onnx'
    if not os.path.exists(f): R(f'curl -fsSL --retry 5 -o {f} {P}/{v}.onnx && curl -fsSL --retry 5 -o {f}.json {P}/{v}.onnx.json')
CHARLA=[('es','Buenos días. Me duele el pecho desde hace dos horas.'),('en','Are you taking any medicine right now?'),('es','Sí, tomo una pastilla para la presión todas las mañanas.'),('en','Please sit down here. The doctor will see you in ten minutes.'),('es','¿Cuánto cuesta la consulta? No tengo seguro.'),('en','It costs forty dollars, but you can pay next week.')]
for i,(l,t) in enumerate(CHARLA):
    w=f'/tmp/g{i}.wav'
    if not os.path.exists(w):
        subprocess.run(['python3','-m','piper','-m','/tmp/'+VOZ[l].split('/')[-1]+'.onnx','-f','/tmp/_v.wav'],input=t,capture_output=True,text=True,env={**os.environ,'PYTHONPATH':'/tmp/piper'})
        R(f'ffmpeg -y -v error -i /tmp/_v.wav -af volume=-3dB -ar 44100 -ac 1 {w}')
    print(i,os.path.getsize(w) if os.path.exists(w) else 'SIN VOZ')
MARCA='charla10'; N_TURNOS=4

PK='ggml-parakeet-tdt-0.6b-v3-q4_0.bin'
print(R(f'[ -f /tmp/{PK} ] || curl -fsSL --retry 5 -o /tmp/{PK} https://huggingface.co/ggml-org/parakeet-GGUF/resolve/35156454d1a39de06863303dd209fd2bed6ee079/{PK}; sha256sum /tmp/{PK}',600))
R('adb root; sleep 3; adb wait-for-device'); sh('am','force-stop','team.nido.app'); M='/data/data/team.nido.app/files/models'
U=R(f'adb shell stat -c %U {M}'); print(U); print(R(f'adb push /tmp/{PK} /data/local/tmp/b.bin | tail -1; adb shell "cp /data/local/tmp/b.bin {M}/{PK}; chown {U}:{U} {M}/{PK}; restorecon {M}/{PK} 2>/dev/null; rm -f {M}/whisper-*.bin /data/local/tmp/b.bin; ls {M}"',300))
sh('wm','size','720x1560'); sh('wm','density','280'); time.sleep(2); vuelve(); time.sleep(4)
print(R('adb shell ls -la /data/data/team.nido.app/files/models | cut -c20-120'))
toca('Historial de chats y atajos',espera=2.5); toca('Traductor cara a cara',True,espera=3)
A=Altavoz(); A.start(); time.sleep(1); R('adb logcat -c')
caja=lambda: next((x for x in dump() if x['cls']=='EditText'),None)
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
dilo('es→en',-1,'Buenas tardes, gracias por esperar','31')
# screenrecord para a los tres minutos: se graba en tramos seguidos.
va=[]; fin_v=threading.Event()
def graba():
    k=0
    while not fin_v.is_set():
        va.append((time.time(),k)); R(f'adb shell screenrecord --bit-rate 3000000 --size 720x1560 --time-limit 170 /sdcard/v{k}.mp4',200); k+=1
gv=threading.Thread(target=graba); gv.start(); vt=time.time(); time.sleep(2)
mic=[]; assert toca('Conversar',espera=0)
tramos=[]
for i,(l,t) in enumerate(CHARLA[:N_TURNOS]):
    son=None
    for otra in range(7):
        _m=micro(90)
        if _m is None: print('sin micro'); foto(f'c{i}-sinmicro'); print(textos(desde=0)[:20]); break
        a0,fin=habla(f'/tmp/g{i}.wav',antes=.35,despues=1.6)
        # Si la oyó, cierra el micrófono y no lo abre hasta haber contestado. Si no, lo abre otra vez al momento.
        t0=time.time(); dur=[]
        while abierto() and time.time()-t0<12: time.sleep(.1)
        cierre=time.time(); time.sleep(1.6)
        oida=not abierto(); print(f'  intento {otra}: micro a los {_m} s, cierra {round(cierre-fin,1)} s tras la voz, oída {oida}',flush=True)
        if not oida: continue
        t0=time.time()
        while time.time()-t0<260:
            time.sleep(.1)
            if A.fuerte>fin+1:
                son=son or time.time()
                if time.time()-A.fuerte>1.5: break
        if son: mic.append((a0,i)); tramos.append((a0,fin,son,A.fuerte)); break
    print(f'{i} {l} «{t}»: del silencio a la voz {son and round(son-fin,1)} s; acaba a los {round(A.fuerte-fin,1) if A.fuerte else None} s',flush=True)
    foto(f'c{i}-'+('turno' if son else 'mudo')); print(textos(desde=0,hasta=1560)[:20])
    if not son: break
toca('Parar',calla=True,espera=2); foto('charla-final'); print(textos(desde=0,hasta=1560)[:30])
fin_v.set(); R('adb shell pkill -2 screenrecord'); gv.join(); time.sleep(2)
print(R("adb logcat -d | grep -E 'traductor|hisper|arakeet|ReactNativeJS' | cut -c1-230 | tail -60"))

if not mic: raise SystemExit('nada que montar')
for t0,k in va: R(f'adb pull /sdcard/v{k}.mp4 /tmp/v{k}.mp4')
t0=va[0][0]+.4; largo=int((A.t[-1][0]-t0)*44100) if A.t else 0
pista=bytearray(2*max(largo,1)); pos=0
for now,a in A.t:
    p=max(int((now-t0)*44100)-len(a)//2,pos) if abs(int((now-t0)*44100)-len(a)//2-pos)>8820 else pos
    if p>=0 and 2*p+len(a)<=len(pista): pista[2*p:2*p+len(a)]=a
    pos=p+len(a)//2
w=wave.open('/tmp/alt.wav','w'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100); w.writeframes(bytes(pista)); w.close()
ent=[]; f=''; 
for j,(t,k) in enumerate(va): ent+=['-i',f'/tmp/v{k}.mp4']; f+=f'[{j}:v]fps=12,scale=480:-2,tpad=stop_mode=clone:stop_duration=600,trim=duration={(va[j+1][0]-t) if j+1<len(va) else 600},setpts=PTS-STARTPTS[v{j}];'
n=len(va); ent+=['-i','/tmp/alt.wav']; f+=''.join(f'[v{j}]' for j in range(n))+f'concat=n={n}:v=1:a=0[v];'; et=f'[{n}:a]'
for j,(t,i) in enumerate(mic): ent+=['-i',f'/tmp/g{i}.wav']; d=int(max(0,t-t0)*1000); f+=f'[{n+1+j}:a]adelay={d}|{d}[a{j}];'; et+=f'[a{j}]'
f+=f'{et}amix=inputs={len(mic)+1}:normalize=0[o]'
r=subprocess.run(['ffmpeg','-y','-v','error',*ent,'-filter_complex',f,'-map','[v]','-map','[o]','-t',str(round(time.time()*0+(mic[-1][0]-t0)+(A.fuerte-mic[-1][0] if A.fuerte>mic[-1][0] else 5)+3,1)),'-c:v','libx264','-crf','30','-preset','slow','-pix_fmt','yuv420p','-c:a','aac','-b:a','48k','-movflags','+faststart','/tmp/entera.mp4'],capture_output=True,text=True); print(r.stderr[-600:])

# Lo que espera el simulador se acelera, y el video lo dice.
F='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; P=[]; pos=max(0,tramos[0][0]-t0-2.5)
for a,fin,son,ac in tramos:
    a,fin,son,ac=[x-t0 for x in(a,fin,son,ac)]
    P.append((pos,fin+.8,1)); q=max(fin+.8,son-1.2); P.append((fin+.8,q,max(1,(q-fin-.8)/3))); P.append((q,ac+1.2,1)); pos=ac+1.2
P=[p for p in P if p[1]-p[0]>.15]; f=''; 
for k,(x,y,v) in enumerate(P):
    letra=f",drawbox=y=ih-64:h=64:color=black@0.75:t=fill,drawtext=fontfile={F}:text='Espera acelerada\\: {round(y-x)} s en el simulador':fontcolor=white:fontsize=17:x=(w-tw)/2:y=h-42" if v>1 else ''
    f+=f'[0:v]trim={x}:{y},setpts=(PTS-STARTPTS)/{v},fps=12{letra}[v{k}];'+(f'[0:a]atrim={x}:{y},asetpts=PTS-STARTPTS[a{k}];' if v==1 else f'anullsrc=r=44100:cl=mono,atrim=0:{(y-x)/v}[a{k}];')
f+=''.join(f'[v{k}][a{k}]' for k in range(len(P)))+f'concat=n={len(P)}:v=1:a=1[v][a]'
r=subprocess.run(['ffmpeg','-y','-v','error','-i','/tmp/entera.mp4','-filter_complex',f,'-map','[v]','-map','[a]','-c:v','libx264','-crf','29','-preset','slow','-pix_fmt','yuv420p','-c:a','aac','-b:a','64k','-movflags','+faststart','/tmp/charla-lista.mp4'],capture_output=True,text=True); print(r.stderr[-900:],P)
b=base64.b64encode(open('/tmp/charla-lista.mp4','rb').read()).decode(); N=60000; T=[b[k:k+N] for k in range(0,len(b),N)]; print('video',len(b)*3//4,'bytes en',len(T),'trozos')
for k,x in enumerate(T):
    c={"name":f"VIDEO{MARCA}#{k:03d}/{len(T)}","head_sha":os.environ['GITHUB_SHA'],"status":"completed","conclusion":"neutral","output":{"title":"video","summary":"trozo","text":x}}
    for _ in range(4):
        if subprocess.run(['gh','api','-X','POST',f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs",'--input','-'],input=json.dumps(c),capture_output=True,text=True).returncode==0: break
        time.sleep(2)
errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 2400 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('e2-charla10')" 2>&1 | tail -3
