# t6-dictado-y-cuentas
rm -f /tmp/fs/*; cat > /tmp/lib.py <<'PYLIB'
import subprocess,re,time,sys,html
def sh(*a,t=60): return subprocess.run(['adb','shell',*a],capture_output=True,text=True,timeout=t).stdout
def dump():
    for _ in range(4):
        sh('uiautomator','dump','/sdcard/u.xml'); x=sh('cat','/sdcard/u.xml')
        if '<node' in x: break
        time.sleep(1)
    r=[]
    for m in re.finditer(r'<node ([^>]*)>',x):
        a=dict(re.findall(r'([\w-]+)="([^"]*)"',m[1])); b=[int(v) for v in re.findall(r'-?\d+',a.get('bounds','[0,0][0,0]'))]
        t=html.unescape(a.get('text') or a.get('content-desc') or '')
        r.append(dict(t=t,b=b,c=a.get('clickable')=='true',cls=a.get('class',''),en=a.get('enabled')=='true',sel=a.get('selected')=='true',ck=a.get('checked')=='true'))
    return r
def centro(b): return (b[0]+b[2])//2,(b[1]+b[3])//2
def toca(t,parte=False,n=0,espera=1.5,calla=False):
    N=[x for x in dump() if x['t'] and (t in x['t'] if parte else x['t']==t)]
    N=[x for x in N if x['c']] or N
    if len(N)<=n:
        if not calla: print('  (no está: '+t+')')
        return False
    x,y=centro(N[n]['b']); sh('input','tap',str(x),str(y)); time.sleep(espera); return True
def pulsa(x,y,e=1): sh('input','tap',str(x),str(y)); time.sleep(e)
def atras(e=1.5): sh('input','keyevent','4'); time.sleep(e)
def textos(d=None,desde=130,hasta=1700,ancho=300):
    v=[]
    for x in (d or dump()):
        if x['t'].strip() and desde<=x['b'][1]<hasta and x['t'] not in v: v.append(x['t'])
    return [s[:ancho].replace('\n',' / ') for s in v]
def escribe(s): sh('input','text',"'"+s.replace(' ','%s').replace("'","")+"'")
def limpia_avisos():
    for t in ('Esperar','Cerrar','CERRAR'): 
        if any(x['t']==t for x in dump()): toca(t,calla=True)
def nuevo(): pulsa(120,1812,1.5); toca('Nuevo chat',calla=True); limpia=[toca('Cerrar',calla=True)] if any(x['t']=='Cerrar' for x in dump()) else 0
def di(s,tope=150,muestra=True):
    """Escribe en el chat, envía y espera la respuesta. Devuelve los textos que salen debajo de la pregunta."""
    if not any('Pregunta lo que sea' in x['t'] for x in dump()): pulsa(120,1812,2)
    if not toca('Pregunta lo que sea…',calla=True): print('  sin caja de texto:',textos()[:6]); return []
    escribe(s); time.sleep(.6); sh('input','keyevent','111'); time.sleep(.6); toca('Enviar mensaje',espera=.5); t0=time.time(); d=[]
    while time.time()-t0<tope:
        time.sleep(1.2); d=dump()
        if not any(x['t'].startswith(('Detener','Parar')) for x in d): break
    i=max([k for k,x in enumerate(d) if s[:28].lower() in x['t'].lower()] or [0]); r=[]
    for x in d[i+1:]:
        if x['t'].strip() and x['b'][1]<1500 and x['t'] not in r and s.lower() not in x['t'].lower(): r.append(x['t'])
    fuera=('Buena respuesta','Mala respuesta','Reportar','Escuchar','Copiar respuesta','Bajar al final')
    r=[q.replace('\n',' / ')[:420] for q in r if not q.startswith(fuera)]
    # Se queda el texto más largo de cada repetido.
    r=[q for q in r if not any(q!=o and q in o for o in r)]
    if muestra: print(f'▶ {s}  [{time.time()-t0:.1f} s]'); [print('   ',q) for q in r[:7]]
    return r
def foto(n):
    subprocess.run(['bash','/tmp/foto.sh'],capture_output=True); subprocess.run(['bash','-c',f'mkdir -p /tmp/fs; cp captura.png /tmp/fs/{n}.png'])
def mosaico(): subprocess.run(['python3','/tmp/mosaico.py'])
def errores(t='3000'):
    o=subprocess.run(['adb','logcat','-d','-t',t],capture_output=True,text=True).stdout
    for l in o.split('\n'):
        if re.search(r'ReactNativeJS.*( E | W |rror|arn|ailed)|FATAL EXCEPTION|ANR in|nido-notify|No se pudo',l) and not re.search('deprecated|extracted|progress:',l): print('  !',l[:230])
PYLIB
cat > /tmp/a.py <<'PY'
import sys; sys.path.insert(0,'/tmp'); from lib import *
sh('logcat','-c')
print([x['t'] for x in dump() if 'dict' in x['t'].lower() or 'escuch' in x['t'].lower() or 'grab' in x['t'].lower()][:6])
toca('Detener el dictado',calla=True) or toca('Detener',parte=True,calla=True) or toca('Parar',parte=True,calla=True); time.sleep(9); foto(1); print(textos()[-6:]); errores()
nuevo()
for q in ['cuanto es 18% de 240','cuantas onzas son 3 kilos','cuantos dias faltan para navidad','que hora es en Tokio']: di(q)
foto(2); mosaico(); errores()
PY
python3 /tmp/a.py
