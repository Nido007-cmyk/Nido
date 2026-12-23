# enapp-en-185750
[ "$GITHUB_SHA" = "eca72c15b5c8194bb47e783b03b0d4d1479b7d12" ] || { echo 'orden de otra tablet'; exit 0; }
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
# Deja en marcha la medición dentro de la app (lengua en LG) y vuelve.
LG='en'
open('/tmp/enapp.py','w').write(r'''
import sys,os,json,re,time,subprocess,importlib.util
sys.path.insert(0,'/tmp'); from lib import *
LG=sys.argv[1]; N=int(sys.argv[2]) if len(sys.argv)>2 else 40; OUT=f'/tmp/enapp-{LG}.json'
R=lambda c,t=60: (lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
CACHE='/data/data/team.nido.app/cache'
sp=importlib.util.spec_from_file_location('b','/tmp/dicr/scripts/dictation-bench.py'); B=importlib.util.module_from_spec(sp); sp.loader.exec_module(B)
W='/tmp/nido-dictation-bench'; P=B.people(LG,W)[:N]; K=B.to_nido(LG,W); K=[K[i+40*(i%3)] for i in range(N)]
open('/tmp/dicta.sh','w').write("""#!/system/bin/sh
# dicta.sh X Y : toca; con la grabación abierta, pone otro fichero con la voz en su misma ruta (la app sigue escribiendo en el viejo, ya sin nombre); toca otra vez
C=/data/data/team.nido.app/cache
rm -f $C/dictation-*.wav
input tap $1 $2
n=0; F=
while [ $n -lt 100 ]; do F=$(ls $C/dictation-*.wav 2>/dev/null | head -1); [ -n "$F" ] && break; n=$((n+1)); sleep 0.05; done
[ -n "$F" ] || { echo SIN; exit; }
sleep 1; O=$(stat -c %u:%g $F); rm -f $F; cat /data/local/tmp/h.wav > $F; chown $O $F; chmod 600 $F; restorecon $F
sleep 0.3; input tap $1 $2
k=0; while [ -f $F ] && [ $k -lt 4700 ]; do sleep 0.2; k=$((k+1)); done
[ -f $F ] && echo COLGADA $n $k || echo ya $n $((k*2))
""")
R('adb push /tmp/dicta.sh /data/local/tmp/dicta.sh; adb shell chmod 755 /data/local/tmp/dicta.sh')
def boton_micro():
    N=[x for x in dump() if x['t'] in('Dictar por voz','Dictate by voice','Voice input','Ditar por voz','Voice dictation')]
    return centro(N[0]['b']) if N else None
VACIO=('Pregunta','Ask','Pergunte')
def limpia_caja():
    for _ in range(4):
        c=caja()
        if not c or not c['t'] or c['t'].startswith(VACIO): return True
        sh('input','tap',*map(str,centro(c['b']))); time.sleep(.5); sh('input','keycombination','113','29'); time.sleep(.2); sh('input','keyevent','67'); time.sleep(.3)
        if teclado(): sh('input','keyevent','4'); time.sleep(.5)
    return False
rows=[r for r in (json.load(open(OUT)) if os.path.exists(OUT) else []) if r['seconds']>2 and r['app']]; print('validas',len(rows),flush=True)
# El micrófono de la tableta emulada da silencio, y NIDO no transcribe un micrófono mudo: que oiga un tono.
R('adb shell setprop ro.boot.audio.tinyalsa.simulate_input 1')
hechas={r['file'] for r in rows}; b=None; seguidas=0
for _ in range(6):
    if boton_micro(): break
    time.sleep(3)
for q in('Cerrar','Close','Fechar'):
    if busca(q): toca(q,calla=True); time.sleep(1); break
b=boton_micro(); print('micro',b,flush=True)
for juego,L in (('personas',P),('frases a NIDO',K)):
    for f,t in L:
        k=os.path.basename(f)
        if k in hechas: continue
        R(f'ffmpeg -y -v error -i {f} -ac 1 -ar 16000 -c:a pcm_s16le /tmp/h.wav; adb push /tmp/h.wav /data/local/tmp/h.wav')
        limpia_caja(); b=boton_micro() or b
        o=R(f"adb shell 'sh /data/local/tmp/dicta.sh {b[0]} {b[1]}'",1000).split(); time.sleep(1.2); c=caja(); x=(c or {}).get('t') or ''; x='' if x.startswith(VACIO) else x
        if o[:1]!=['ya']:
            seguidas+=1; print('!',k,o,flush=True)
            if seguidas>3: print('paro',[z['t'][:50] for z in dump() if z['t']][:14]); break
            continue
        seguidas=0; h,s=B.words(x,LG),B.words(t,LG); r=dict(set=juego,file=k,said=t,app=x,errors=B.distance(s,h),words=len(s),seconds=int(o[2])/10); rows.append(r); json.dump(rows,open(OUT,'w'),ensure_ascii=False)
        print(len(rows),juego,k,f"{r['errors']}/{r['words']}",f"{r['seconds']} s",x[:90],flush=True)
for juego in('personas','frases a NIDO'):
    v=[r for r in rows if r['set']==juego]; w=sum(r['words'] for r in v)
    if w: print('TOTAL',LG,juego,len(v),f"{100*sum(r['errors'] for r in v)/w:.1f} % de {w}",flush=True)
''')
for q in('[e]napp.py','[r]uido.wav','[p]aplay'): subprocess.run(['pkill','-f',q])
time.sleep(1); subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(1); vuelve(); time.sleep(8); subprocess.Popen(f'nohup python3 -u /tmp/enapp.py {LG} > /tmp/enapp-{LG}.log 2>&1 &',shell=True,start_new_session=True)
time.sleep(70); print(open(f'/tmp/enapp-{LG}.log').read()[-1500:])

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 200 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('enapp-en-185750')" 2>&1 | tail -3
