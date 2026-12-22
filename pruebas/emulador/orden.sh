# gve2-162659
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

import base64,gzip,json
X=lambda c,t=60:(lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
open('/tmp/gv/scripts/guide-vs-encyclopedia.mjs','wb').write(base64.b64decode("IyEvdXNyL2Jpbi9lbnYgbm9kZQovKioKICogTUlUIExpY2Vuc2UKICogQ29weXJpZ2h0IChjKSAyMDI2IE5JRE8gY29udHJpYnV0b3JzCiAqIFNlZSBMSUNFTlNFIGZpbGUgZm9yIGRldGFpbHMuCiAqLwoKLy8gUmVoYWNlIHNyYy9yYWcvX19maXh0dXJlc19fL2d1aWFzWUFydGljdWxvcy5qc29uOiBwYXJhIGNhZGEgcHJlZ3VudGEgcXVlIHlhCi8vIHRpZW5lLCBsYXMgdHJlcyBndcOtYXMgZGUgcHJpbWVyb3MgYXV4aWxpb3MsIGxvcyBkb3MgYXJ0w61jdWxvcyBkZSBsYQovLyBlbmNpY2xvcGVkaWEgeSBsYXMgZG9zIGRlIGxhcyBkZW3DoXMgZ3XDrWFzIGRlIE5JRE8gcXVlIG3DoXMgc2UgbGUgcGFyZWNlbiwgY29uCi8vIGVsIG1vZGVsbyBkZSBiw7pzcXVlZGEgbXVsdGlsaW5nw7xlIGRlIGxhIGFwcC4gTG8gbGVlIHNyYy9yYWcvZ3VpZGVPdmVyQXJ0aWNsZS50ZXN0LnRzLiBIYXkgcXVlIGNvcnJlcmxvIHNpIGNhbWJpYW4KLy8gbGFzIGd1w61hcywgbGEgZW5jaWNsb3BlZGlhIG8gZWwgbW9kZWxvLgovLwovLyAgIG5vZGUgc2NyaXB0cy9ndWlkZS12cy1lbmN5Y2xvcGVkaWEubWpzIG11bHRpbGluZ3VhbC1lNS1zbWFsbC1xOF8wLmdndWYKaW1wb3J0IHsgY3JlYXRlSGFzaCB9IGZyb20gIm5vZGU6Y3J5cHRvIjsKaW1wb3J0IHsgcmVhZEZpbGVTeW5jLCB3cml0ZUZpbGVTeW5jIH0gZnJvbSAibm9kZTpmcyI7CmltcG9ydCBwYXRoIGZyb20gIm5vZGU6cGF0aCI7CmltcG9ydCB7IERhdGFiYXNlU3luYyB9IGZyb20gIm5vZGU6c3FsaXRlIjsKaW1wb3J0IHsgZmlsZVVSTFRvUGF0aCB9IGZyb20gIm5vZGU6dXJsIjsKCmNvbnN0IHJvb3QgPSBwYXRoLnJlc29sdmUocGF0aC5kaXJuYW1lKGZpbGVVUkxUb1BhdGgoaW1wb3J0Lm1ldGEudXJsKSksICIuLiIpOwpjb25zdCBGSVhUVVJFID0gcGF0aC5qb2luKHJvb3QsICJzcmMiLCAicmFnIiwgIl9fZml4dHVyZXNfXyIsICJndWlhc1lBcnRpY3Vsb3MuanNvbiIpOwpjb25zdCBFNSA9ICI4MDJjODY4ZjU3Y2NkZGQyZTBjODA2NDVjM2RiMWNiOTZhMWFhNTA5ODZhMDU3Y2JhZWUyNTI2ZjZlNDc0Y2RlIjsKY29uc3QgRElNUyA9IDM4NDsKCmNvbnN0IFttb2RlbFBhdGhdID0gcHJvY2Vzcy5hcmd2LnNsaWNlKDIpOwppZiAoIW1vZGVsUGF0aCB8fCBjcmVhdGVIYXNoKCJzaGEyNTYiKS51cGRhdGUocmVhZEZpbGVTeW5jKG1vZGVsUGF0aCkpLmRpZ2VzdCgiaGV4IikgIT09IEU1KSB7CiAgY29uc29sZS5lcnJvcigiVXNvOiBub2RlIHNjcmlwdHMvZ3VpZGUtdnMtZW5jeWNsb3BlZGlhLm1qcyA8bXVsdGlsaW5ndWFsLWU1LXNtYWxsLXE4XzAuZ2d1ZiBkZWwgY2F0w6Fsb2dvPiIpOwogIHByb2Nlc3MuZXhpdCgyKTsKfQoKLyoqIExvcyBmcmFnbWVudG9zIGRlIHVuIHBhcXVldGUsIGNvbiB1bmEgbGV0cmEgZGVsYW50ZTogbGEgc3V5YSBlbiBndWlkZU92ZXJBcnRpY2xlLnRlc3QudHMuICovCmNvbnN0IHBhY2sgPSAoW2xldHRlciwgaWRdKSA9PiB7CiAgY29uc3QgZGIgPSBuZXcgRGF0YWJhc2VTeW5jKHBhdGguam9pbihyb290LCAiYXNzZXRzIiwgImJ1bmRsZWQtcGFja3MiLCBgJHtpZH0tZTUuc3FsaXRlYCksIHsgcmVhZE9ubHk6IHRydWUgfSk7CiAgY29uc3Qgcm93cyA9IGRiLnByZXBhcmUoIlNFTEVDVCBpZCwgdmVjIEZST00gY2h1bmtzIikuYWxsKCk7CiAgZGIuY2xvc2UoKTsKICByZXR1cm4gcm93cy5tYXAoKHIpID0+ICh7IGlkOiBgJHtsZXR0ZXJ9JHtyLmlkfWAsIHZlYzogbmV3IEludDhBcnJheShyLnZlYy5idWZmZXIsIHIudmVjLmJ5dGVPZmZzZXQsIERJTVMpIH0pKTsKfTsKY29uc3QgZ3VpZGVzID0gW1siZSIsICJuaWRvLWVzZW5jaWFsIl0sIFsibiIsICJuaWRvLW5pbm9zIl1dLmZsYXRNYXAocGFjayk7CmNvbnN0IG90aGVycyA9IFtbImMiLCAibmlkby1jYW1wbyJdLCBbInIiLCAibmlkby1jcmlzaXMiXSwgWyJkIiwgIm5pZG8tZGVzYXN0cmVzIl0sIFsiaCIsICJuaWRvLWhvZ2FyIl0sIFsibCIsICJuaWRvLWxvY2FsIl0sIFsicyIsICJuaWRvLXNpbi1zZXJ2aWNpb3MiXSwgWyJ2IiwgIm5pZG8tdmlhamUiXV0uZmxhdE1hcChwYWNrKTsKY29uc3QgYXJ0aWNsZXMgPSBPYmplY3QuZnJvbUVudHJpZXMoCiAgWyJlcyIsICJlbiIsICJwdCJdLm1hcCgobCkgPT4gewogICAgY29uc3QgZG9jcyA9IEpTT04ucGFyc2UocmVhZEZpbGVTeW5jKHBhdGguam9pbihyb290LCAiYXNzZXRzIiwgImVzc2VudGlhbHMiLCBgJHtsfS5qc29uYCksICJ1dGY4IikpOwogICAgY29uc3QgYWxsID0gbmV3IEludDhBcnJheShyZWFkRmlsZVN5bmMocGF0aC5qb2luKHJvb3QsICJhc3NldHMiLCAiZXNzZW50aWFscyIsICJ2ZWN0b3JzIiwgYCR7bH0uZTUuaThgKSkpOwogICAgcmV0dXJuIFtsLCBkb2NzLm1hcCgoZCwgaSkgPT4gKHsgaWQ6IGQucSwgdmVjOiBhbGwuc3ViYXJyYXkoaSAqIERJTVMsIChpICsgMSkgKiBESU1TKSB9KSldOwogIH0pLAopOwpjb25zdCBjb3NpbmUgPSAoYSwgYikgPT4gewogIGxldCBhYiA9IDAsIGFhID0gMCwgYmIgPSAwOwogIGZvciAobGV0IGkgPSAwOyBpIDwgRElNUzsgaSsrKSB7IGFiICs9IGFbaV0gKiBiW2ldOyBhYSArPSBhW2ldICogYVtpXTsgYmIgKz0gYltpXSAqIGJbaV07IH0KICByZXR1cm4gYWIgLyBNYXRoLnNxcnQoYWEgKiBiYik7Cn07CmNvbnN0IHRvcCA9IChxdWVyeSwgbGlzdCwgbikgPT4gbGlzdC5tYXAoKHgpID0+IFt4LmlkLCBjb3NpbmUocXVlcnksIHgudmVjKV0pLnNvcnQoKGEsIGIpID0+IGJbMV0gLSBhWzFdKS5zbGljZSgwLCBuKS5tYXAoKFtpZCwgY10pID0+IFtpZCwgTWF0aC5yb3VuZChjICogMTAwMCldKTsKCmNvbnN0IHsgZ2V0TGxhbWEgfSA9IGF3YWl0IGltcG9ydCgibm9kZS1sbGFtYS1jcHAiKTsKY29uc3QgbGxhbWEgPSBhd2FpdCBnZXRMbGFtYSh7IGdwdTogZmFsc2UsIGxvZ0xldmVsOiAiZXJyb3IiIH0pOwpjb25zdCBtb2RlbCA9IGF3YWl0IGxsYW1hLmxvYWRNb2RlbCh7IG1vZGVsUGF0aCB9KTsKY29uc3QgY29udGV4dCA9IGF3YWl0IG1vZGVsLmNyZWF0ZUVtYmVkZGluZ0NvbnRleHQoeyBjb250ZXh0U2l6ZTogNTEyIH0pOwpjb25zdCByb3dzID0gW107CmZvciAoY29uc3QgW2xhbmcsIGtpbmQsIHF1ZXN0aW9uXSBvZiBKU09OLnBhcnNlKHJlYWRGaWxlU3luYyhGSVhUVVJFLCAidXRmOCIpKSkgewogIGNvbnN0IHsgdmVjdG9yIH0gPSBhd2FpdCBjb250ZXh0LmdldEVtYmVkZGluZ0ZvcihgcXVlcnk6ICR7cXVlc3Rpb259YCk7CiAgcm93cy5wdXNoKEpTT04uc3RyaW5naWZ5KFtsYW5nLCBraW5kLCBxdWVzdGlvbiwgdG9wKHZlY3RvciwgZ3VpZGVzLCAzKSwgdG9wKHZlY3RvciwgYXJ0aWNsZXNbbGFuZ10sIDIpLCB0b3AodmVjdG9yLCBvdGhlcnMsIDIpXSkpOwp9CndyaXRlRmlsZVN5bmMoRklYVFVSRSwgYFtcbiR7cm93cy5qb2luKCIsXG4iKX1cbl1cbmApOwpjb25zb2xlLmxvZyhgJHtyb3dzLmxlbmd0aH0gcHJlZ3VudGFzYCk7CmF3YWl0IGNvbnRleHQuZGlzcG9zZSgpOwphd2FpdCBtb2RlbC5kaXNwb3NlKCk7CnByb2Nlc3MuZXhpdCgwKTsK"))
node=X("ls -d /opt/hostedtoolcache/node/24*/x64/bin/node | tail -1") or 'node'
print(X(f"cd /tmp/gv && {node} scripts/guide-vs-encyclopedia.mjs /tmp/v/e5.gguf 2>&1 | tail -5",700))
d=base64.b64encode(gzip.compress(open('/tmp/gv/src/rag/__fixtures__/guiasYArticulos.json','rb').read(),9)).decode()
for k in range(0,len(d),60000):
    c={"name":f"gve@{int(time.time())}#{k//60000:02d}","head_sha":os.environ['GITHUB_SHA'],"status":"completed","conclusion":"neutral","output":{"title":"gve","summary":"muestra de guías","text":d[k:k+60000]}}
    subprocess.run(['gh','api','-X','POST',f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs",'--input','-'],input=json.dumps(c),capture_output=True,text=True)
print('trozos',len(d)//60000+1)

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 700 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('gve2-162659')" 2>&1 | tail -3
