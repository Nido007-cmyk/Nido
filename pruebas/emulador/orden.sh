# gve2-164521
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
open('/tmp/gv/scripts/guide-vs-encyclopedia.mjs','wb').write(base64.b64decode("IyEvdXNyL2Jpbi9lbnYgbm9kZQovKioKICogTUlUIExpY2Vuc2UKICogQ29weXJpZ2h0IChjKSAyMDI2IE5JRE8gY29udHJpYnV0b3JzCiAqIFNlZSBMSUNFTlNFIGZpbGUgZm9yIGRldGFpbHMuCiAqLwoKLy8gUmVoYWNlIHNyYy9yYWcvX19maXh0dXJlc19fL2d1aWFzWUFydGljdWxvcy5qc29uOiBwYXJhIGNhZGEgcHJlZ3VudGEgcXVlIHlhCi8vIHRpZW5lLCBsYXMgdHJlcyBndcOtYXMgZGUgcHJpbWVyb3MgYXV4aWxpb3MsIGxvcyBkb3MgYXJ0w61jdWxvcyBkZSBsYQovLyBlbmNpY2xvcGVkaWEgeSBsYXMgZG9zIGRlIGxhcyBkZW3DoXMgZ3XDrWFzIGRlIE5JRE8gcXVlIG3DoXMgc2UgbGUgcGFyZWNlbiwgeQovLyBjdcOhbnRvIGRlc3RhY2EgZWwgbWVqb3IgZGUgY2FkYSBwYXF1ZXRlLCBjb24gZWwgbW9kZWxvIG11bHRpbGluZ8O8ZSBkZSBsYSBhcHAuCi8vIExvIGxlZSBzcmMvcmFnL2d1aWRlT3ZlckFydGljbGUudGVzdC50cy4gSGF5IHF1ZSBjb3JyZXJsbyBzaSBjYW1iaWFuIGxhcyBndcOtYXMsCi8vIGxhIGVuY2ljbG9wZWRpYSBvIGVsIG1vZGVsby4KLy8KLy8gICBub2RlIHNjcmlwdHMvZ3VpZGUtdnMtZW5jeWNsb3BlZGlhLm1qcyBtdWx0aWxpbmd1YWwtZTUtc21hbGwtcThfMC5nZ3VmCmltcG9ydCB7IGNyZWF0ZUhhc2ggfSBmcm9tICJub2RlOmNyeXB0byI7CmltcG9ydCB7IHJlYWRGaWxlU3luYywgd3JpdGVGaWxlU3luYyB9IGZyb20gIm5vZGU6ZnMiOwppbXBvcnQgcGF0aCBmcm9tICJub2RlOnBhdGgiOwppbXBvcnQgeyBEYXRhYmFzZVN5bmMgfSBmcm9tICJub2RlOnNxbGl0ZSI7CmltcG9ydCB7IGZpbGVVUkxUb1BhdGggfSBmcm9tICJub2RlOnVybCI7Cgpjb25zdCByb290ID0gcGF0aC5yZXNvbHZlKHBhdGguZGlybmFtZShmaWxlVVJMVG9QYXRoKGltcG9ydC5tZXRhLnVybCkpLCAiLi4iKTsKY29uc3QgRklYVFVSRSA9IHBhdGguam9pbihyb290LCAic3JjIiwgInJhZyIsICJfX2ZpeHR1cmVzX18iLCAiZ3VpYXNZQXJ0aWN1bG9zLmpzb24iKTsKY29uc3QgRTUgPSAiODAyYzg2OGY1N2NjZGRkMmUwYzgwNjQ1YzNkYjFjYjk2YTFhYTUwOTg2YTA1N2NiYWVlMjUyNmY2ZTQ3NGNkZSI7CmNvbnN0IERJTVMgPSAzODQ7Cgpjb25zdCBbbW9kZWxQYXRoXSA9IHByb2Nlc3MuYXJndi5zbGljZSgyKTsKaWYgKCFtb2RlbFBhdGggfHwgY3JlYXRlSGFzaCgic2hhMjU2IikudXBkYXRlKHJlYWRGaWxlU3luYyhtb2RlbFBhdGgpKS5kaWdlc3QoImhleCIpICE9PSBFNSkgewogIGNvbnNvbGUuZXJyb3IoIlVzbzogbm9kZSBzY3JpcHRzL2d1aWRlLXZzLWVuY3ljbG9wZWRpYS5tanMgPG11bHRpbGluZ3VhbC1lNS1zbWFsbC1xOF8wLmdndWYgZGVsIGNhdMOhbG9nbz4iKTsKICBwcm9jZXNzLmV4aXQoMik7Cn0KCi8qKiBMb3MgZnJhZ21lbnRvcyBkZSB1biBwYXF1ZXRlLCBjb24gdW5hIGxldHJhIGRlbGFudGU6IGxhIHN1eWEgZW4gZ3VpZGVPdmVyQXJ0aWNsZS50ZXN0LnRzLiAqLwpjb25zdCBwYWNrID0gKFtsZXR0ZXIsIGlkXSkgPT4gewogIGNvbnN0IGRiID0gbmV3IERhdGFiYXNlU3luYyhwYXRoLmpvaW4ocm9vdCwgImFzc2V0cyIsICJidW5kbGVkLXBhY2tzIiwgYCR7aWR9LWU1LnNxbGl0ZWApLCB7IHJlYWRPbmx5OiB0cnVlIH0pOwogIGNvbnN0IHJvd3MgPSBkYi5wcmVwYXJlKCJTRUxFQ1QgaWQsIHZlYyBGUk9NIGNodW5rcyIpLmFsbCgpOwogIGRiLmNsb3NlKCk7CiAgcmV0dXJuIHJvd3MubWFwKChyKSA9PiAoeyBpZDogYCR7bGV0dGVyfSR7ci5pZH1gLCB2ZWM6IG5ldyBJbnQ4QXJyYXkoci52ZWMuYnVmZmVyLCByLnZlYy5ieXRlT2Zmc2V0LCBESU1TKSB9KSk7Cn07CmNvbnN0IGd1aWRlcyA9IFtbImUiLCAibmlkby1lc2VuY2lhbCJdLCBbIm4iLCAibmlkby1uaW5vcyJdXS5mbGF0TWFwKHBhY2spOwpjb25zdCBvdGhlcnMgPSBbWyJjIiwgIm5pZG8tY2FtcG8iXSwgWyJyIiwgIm5pZG8tY3Jpc2lzIl0sIFsiZCIsICJuaWRvLWRlc2FzdHJlcyJdLCBbImgiLCAibmlkby1ob2dhciJdLCBbImwiLCAibmlkby1sb2NhbCJdLCBbInMiLCAibmlkby1zaW4tc2VydmljaW9zIl0sIFsidiIsICJuaWRvLXZpYWplIl1dLmZsYXRNYXAocGFjayk7CmNvbnN0IGFydGljbGVzID0gT2JqZWN0LmZyb21FbnRyaWVzKAogIFsiZXMiLCAiZW4iLCAicHQiXS5tYXAoKGwpID0+IHsKICAgIGNvbnN0IGRvY3MgPSBKU09OLnBhcnNlKHJlYWRGaWxlU3luYyhwYXRoLmpvaW4ocm9vdCwgImFzc2V0cyIsICJlc3NlbnRpYWxzIiwgYCR7bH0uanNvbmApLCAidXRmOCIpKTsKICAgIGNvbnN0IGFsbCA9IG5ldyBJbnQ4QXJyYXkocmVhZEZpbGVTeW5jKHBhdGguam9pbihyb290LCAiYXNzZXRzIiwgImVzc2VudGlhbHMiLCAidmVjdG9ycyIsIGAke2x9LmU1Lmk4YCkpKTsKICAgIHJldHVybiBbbCwgZG9jcy5tYXAoKGQsIGkpID0+ICh7IGlkOiBkLnEsIHZlYzogYWxsLnN1YmFycmF5KGkgKiBESU1TLCAoaSArIDEpICogRElNUykgfSkpXTsKICB9KSwKKTsKY29uc3QgY29zaW5lID0gKGEsIGIpID0+IHsKICBsZXQgYWIgPSAwLCBhYSA9IDAsIGJiID0gMDsKICBmb3IgKGxldCBpID0gMDsgaSA8IERJTVM7IGkrKykgeyBhYiArPSBhW2ldICogYltpXTsgYWEgKz0gYVtpXSAqIGFbaV07IGJiICs9IGJbaV0gKiBiW2ldOyB9CiAgcmV0dXJuIGFiIC8gTWF0aC5zcXJ0KGFhICogYmIpOwp9OwovKiogTG8gcXVlIG1pcmEgZWwgZmlsdHJvIGRlIGRlc3RhY2FyIChwYWNrcy50cyk6IGVsIG1lam9yIGRlIGNhZGEgcGFxdWV0ZSB5IGxhIG1lZGlhIGRlIHN1cyBwdWVzdG9zIDEwIGEgNTAsIGVuIGRpZXptaWzDqXNpbWFzLiAqLwpjb25zdCBmaWVsZCA9IChxdWVyeSwgbGV0dGVyKSA9PiB7CiAgY29uc3QgYWxsID0gWy4uLmd1aWRlcywgLi4ub3RoZXJzXS5maWx0ZXIoKHgpID0+IHguaWRbMF0gPT09IGxldHRlcikubWFwKCh4KSA9PiBbeC5pZCwgY29zaW5lKHF1ZXJ5LCB4LnZlYyldKS5zb3J0KChhLCBiKSA9PiBiWzFdIC0gYVsxXSk7CiAgcmV0dXJuIFthbGxbMF1bMF0sIE1hdGgucm91bmQoYWxsWzBdWzFdICogMWU0KSwgTWF0aC5yb3VuZCgoYWxsLnNsaWNlKDEwLCA1MCkucmVkdWNlKChzdW0sIHgpID0+IHN1bSArIHhbMV0sIDApIC8gNDApICogMWU0KV07Cn07CmNvbnN0IHRvcCA9IChxdWVyeSwgbGlzdCwgbikgPT4gbGlzdC5tYXAoKHgpID0+IFt4LmlkLCBjb3NpbmUocXVlcnksIHgudmVjKV0pLnNvcnQoKGEsIGIpID0+IGJbMV0gLSBhWzFdKS5zbGljZSgwLCBuKS5tYXAoKFtpZCwgY10pID0+IFtpZCwgTWF0aC5yb3VuZChjICogMTAwMCldKTsKCmNvbnN0IHsgZ2V0TGxhbWEgfSA9IGF3YWl0IGltcG9ydCgibm9kZS1sbGFtYS1jcHAiKTsKY29uc3QgbGxhbWEgPSBhd2FpdCBnZXRMbGFtYSh7IGdwdTogZmFsc2UsIGxvZ0xldmVsOiAiZXJyb3IiIH0pOwpjb25zdCBtb2RlbCA9IGF3YWl0IGxsYW1hLmxvYWRNb2RlbCh7IG1vZGVsUGF0aCB9KTsKY29uc3QgY29udGV4dCA9IGF3YWl0IG1vZGVsLmNyZWF0ZUVtYmVkZGluZ0NvbnRleHQoeyBjb250ZXh0U2l6ZTogNTEyIH0pOwpjb25zdCByb3dzID0gW107CmZvciAoY29uc3QgW2xhbmcsIGtpbmQsIHF1ZXN0aW9uXSBvZiBKU09OLnBhcnNlKHJlYWRGaWxlU3luYyhGSVhUVVJFLCAidXRmOCIpKSkgewogIGNvbnN0IHsgdmVjdG9yIH0gPSBhd2FpdCBjb250ZXh0LmdldEVtYmVkZGluZ0ZvcihgcXVlcnk6ICR7cXVlc3Rpb259YCk7CiAgY29uc3Qgc2lzdGVycyA9IHRvcCh2ZWN0b3IsIG90aGVycywgMik7CiAgY29uc3QgbGV0dGVycyA9IG5ldyBTZXQoWyJlIiwgIm4iLCAuLi5zaXN0ZXJzLm1hcCgoW2lkXSkgPT4gaWRbMF0pXSk7CiAgcm93cy5wdXNoKEpTT04uc3RyaW5naWZ5KFtsYW5nLCBraW5kLCBxdWVzdGlvbiwgdG9wKHZlY3RvciwgZ3VpZGVzLCAzKSwgdG9wKHZlY3RvciwgYXJ0aWNsZXNbbGFuZ10sIDIpLCBzaXN0ZXJzLCBbLi4ubGV0dGVyc10ubWFwKChsKSA9PiBmaWVsZCh2ZWN0b3IsIGwpKV0pKTsKfQp3cml0ZUZpbGVTeW5jKEZJWFRVUkUsIGBbXG4ke3Jvd3Muam9pbigiLFxuIil9XG5dXG5gKTsKY29uc29sZS5sb2coYCR7cm93cy5sZW5ndGh9IHByZWd1bnRhc2ApOwphd2FpdCBjb250ZXh0LmRpc3Bvc2UoKTsKYXdhaXQgbW9kZWwuZGlzcG9zZSgpOwpwcm9jZXNzLmV4aXQoMCk7Cg=="))
node=X("ls -d /opt/hostedtoolcache/node/24*/x64/bin/node | tail -1") or 'node'
print(X(f"cd /tmp/gv && {node} scripts/guide-vs-encyclopedia.mjs /tmp/v/e5.gguf 2>&1 | tail -5",700))
d=base64.b64encode(gzip.compress(open('/tmp/gv/src/rag/__fixtures__/guiasYArticulos.json','rb').read(),9)).decode()
for k in range(0,len(d),60000):
    c={"name":f"gve@{int(time.time()//1000)}x#{k//60000:02d}","head_sha":os.environ['GITHUB_SHA'],"status":"completed","conclusion":"neutral","output":{"title":"gve","summary":"muestra de guías","text":d[k:k+60000]}}
    subprocess.run(['gh','api','-X','POST',f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs",'--input','-'],input=json.dumps(c),capture_output=True,text=True)
print('trozos',len(d)//60000+1)

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 700 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('gve2-164521')" 2>&1 | tail -3
