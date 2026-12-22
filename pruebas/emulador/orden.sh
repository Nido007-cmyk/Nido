# pico1-150751
[ "$GITHUB_SHA" = "bc8cb02fcd55df8942a1815afb4e9fb307e7156a" ] || { echo 'orden de otra tablet'; exit 0; }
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
PYLIB
cat > /tmp/a.py <<'PYORD'
import sys; sys.path.insert(0,'/tmp'); from lib import *
import glob
R=lambda c,t=900: (lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
node=os.path.dirname(sorted(glob.glob('/opt/hostedtoolcache/node/2[2-9]*/x64/bin/node'))[-1]); os.environ['PATH']=node+':'+os.environ['PATH']; t0=time.time()
print(R('''mkdir -p /tmp/v; cd /tmp/v; [ -d nido ] || git clone -q --depth 1 -b biblioteca/esenciales https://github.com/Nido007-cmyk/Nido nido; rm -rf emu; git clone -q --depth 1 -b pruebas/emulador https://github.com/Nido007-cmyk/Nido emu
[ -d node_modules/node-llama-cpp ] || (npm init -y > /dev/null; npm i --silent node-llama-cpp@3.22.4); python3 -c "import numpy" 2>/dev/null || python3 -m pip install -q --break-system-packages numpy pillow 2>&1 | tail -2
[ -s e5.gguf ] || curl -fsSL --retry 5 -o e5.gguf https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v2/multilingual-e5-small-q8_0.gguf
[ -s bge.gguf ] || curl -fsSL --retry 5 -o bge.gguf https://huggingface.co/CompendiumLabs/bge-small-en-v1.5-gguf/resolve/d32f8c040ea3b516330eeb75b72bcc2d3a780ab7/bge-small-en-v1.5-q8_0.gguf
sha256sum e5.gguf bge.gguf | cut -c1-20'''),round(time.time()-t0),'s')
open('/tmp/v/a.mjs','w').write('''import { readFileSync, writeFileSync } from "node:fs"; import { getLlama } from "node-llama-cpp";
const Q = JSON.parse(readFileSync("/tmp/v/emu/pruebas/textos.json", "utf8")); const llama = await getLlama({ gpu: false, logLevel: "error" });
for (const [k, prefix, langs] of [["e5", "query: ", null], ["bge", "", ["en"]]]) {
  const m = await llama.loadModel({ modelPath: `/tmp/v/${k}.gguf` }); const c = await m.createEmbeddingContext({ contextSize: 512 });
  const sel = Q.filter((q) => !langs || langs.includes(q[0])); const out = new Float32Array(sel.length * 384); let n = 0;
  for (const q of sel) { const { vector } = await c.getEmbeddingFor(prefix + q[2]); out.set(vector, 384 * n++); }
  writeFileSync(`/tmp/v/q-${k}.f32`, Buffer.from(out.buffer)); console.log(k, n);
}
process.exit(0);
''')
print(R('cd /tmp/v && node a.mjs'),round(time.time()-t0),'s')

print(sys.executable)
import json,sqlite3,collections,re,os
import numpy as np
D='/tmp/v/nido/assets/'
Q=json.load(open('/tmp/v/emu/pruebas/textos.json')); nz=lambda V:V/np.linalg.norm(V,axis=1,keepdims=True)
E=nz(np.fromfile('/tmp/v/q-e5.f32',np.float32).reshape(-1,384)); B=nz(np.fromfile('/tmp/v/q-bge.f32',np.float32).reshape(-1,384))
bi={i:k for k,i in enumerate([i for i,q in enumerate(Q) if q[0]=='en'])}
def pack(n):
    c=sqlite3.connect(D+f'bundled-packs/{n}.sqlite'); r=c.execute('select ch.id,ch.title,ch.vec,ch.guide,g.lang,ch.body from chunks ch left join guides g on g.id=ch.guide').fetchall(); return r,nz(np.stack([np.frombuffer(x[2],np.int8) for x in r]).astype(np.float32))
def ess(l,k):
    d=json.load(open(D+f'essentials/{l}.json')); return d,nz(np.fromfile(D+f'essentials/vectors/{l}.{k}.i8',np.int8).reshape(-1,384).astype(np.float32))
GP=('nido-esencial','nido-ninos'); P5={n:pack(n+'-e5') for n in GP}; PB={n:pack(n) for n in GP}
X5={l:ess(l,'e5') for l in('es','en','pt')}; XB={'en':ess('en','bge')}
def mejor(i,modelo='e5'):
    l=Q[i][0]; q=E[i] if modelo=='e5' else B[bi[i]]; P,X=(P5,X5) if modelo=='e5' else (PB,XB); b=None
    for n,(r,V) in P.items():
        s=V@q; k=int(s.argmax())
        if b is None or s[k]>b[0]: b=(float(s[k]),n,r[k][1],r[k][3],r[k][4])
    d,V=X[l]; s=V@q; k=int(s.argmax()); return b,(float(s[k]),d[k]['t'])

for modelo in('e5','bge'):
    I=[i for i,q in enumerate(Q) if modelo=='e5' or q[0]=='en']; M={i:mejor(i,modelo) for i in I}
    print('=====',modelo)
    for tipo in('auxilio','clave','tema','suelta'):
        J=[i for i in I if Q[i][1]==tipo and (tipo!='clave' or Q[i][3][0] in('nido-esencial-e5','nido-ninos-e5'))]; d=[M[i][1][0]-M[i][0][0] for i in J]
        print(tipo,len(J),'| guía ≥0,8:',sum(M[i][0][0]>=.8 for i in J),'| el artículo le gana:',sum(x>0 for x in d),'| por más de 0,01/0,02/0,03/0,05:',*(sum(x>u for x in d) for u in(.01,.02,.03,.05)))
    for i in I:
        if Q[i][1]=='auxilio' and M[i][1][0]>M[i][0][0]: g,a=M[i]; print(f'  {Q[i][0]} {Q[i][2]} | guía {g[0]:.3f} {g[2][:46]} ({g[4]}) | artículo {a[0]:.3f} {a[1]}')

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 700 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('pico1-150751')" 2>&1 | tail -3
