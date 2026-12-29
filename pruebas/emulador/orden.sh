# ideas4-mano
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
TAM=[int(v) for v in re.findall(r'(\d+)x(\d+)',sh('wm','size'))[-1]]; print('pantalla',TAM)
def desliza(y1,y2,x=None,ms=350,e=1.2):
    # En pantallas bajas la barra de abajo no arrastra: se empieza por encima de ella.
    k=TAM[1]/1920; a,b=int(y1*k),int(y2*k)
    if a>TAM[1]*.72: d=a-int(TAM[1]*.72); a-=d; b=max(int(TAM[1]*.14),b-d)
    sh('input','swipe',str(TAM[0]//2),str(a),str(TAM[0]//2),str(b),str(ms)); time.sleep(e)
W=dict(lang='Español',go='Continuar',dl='Empezar descarga',done='Empezar a chatear',nxt='Siguiente',start='Empezar')
def todo(ancho=150,hasta=1900): return textos(desde=0,hasta=hasta,ancho=ancho)
subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True)
sh('settings','put','system','time_12_24','12'); sh('settings','put','global','heads_up_notifications_enabled','0')
for q in('POST_NOTIFICATIONS','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION','RECORD_AUDIO','BLUETOOTH_CONNECT','BLUETOOTH_SCAN','BLUETOOTH_ADVERTISE','NEARBY_WIFI_DEVICES'): sh('pm','grant','team.nido.app','android.permission.'+q)
sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(14)
for q in('Allow','Permitir','Open NIDO','Abrir NIDO','Continue without gate','Continuar sin puerta'): toca(q,calla=True)
time.sleep(2); foto('p0'); print(todo(80))
for _ in range(6):
    if toca(W['lang'],True,calla=True,espera=2.5): break
    desliza(1500,600)
arriba(3); desliza(1500,600)
for _ in range(4):
    if toca(W['go'],calla=True,espera=2.5): break
    desliza(1500,600)
foto('p1'); print(todo(80)); desliza(1500,600); assert busca(W['dl'],True) or busca('descarga',True) or busca(W['done']), 'no se pasó de la primera pantalla'; t0=time.time()
B=[x for x in dump() if x['c'] and re.search('(?i)descarga|download',x['t'])]; print([x['t'] for x in B]); 
if B: pulsa(*centro(B[-1]['b']),e=5)
while time.time()-t0<1000:
    d=dump()
    if any(re.match('(?i)(empezar a chatear|start chatting|empezar a usar)',x['t']) for x in d): break
    time.sleep(5)
print('listo a los',round(time.time()-t0),'s'); foto('p2'); print(todo(80))
for q in (W['done'],W['nxt'],W['nxt'],W['nxt'],W['start']): toca(q,calla=True,espera=3)
foto('p3'); print(todo(80))
for _ in range(3): atras(.8)
vuelve(); time.sleep(2)
for q in("No mostrar más",'Cerrar','Ahora no','Entendido'): toca(q,calla=True,espera=1)
toca('Ajustes',espera=3)
if escribe('capturas'): sh('input','keyevent','111'); time.sleep(1.5)
for _ in range(9):
    F=[x for x in dump() if 'capturas de pantalla' in x['t'].lower() and x['b'][3]<1450]
    if F: break
    sh('input','swipe','360','1100','360','600','400'); time.sleep(1.2)
print([(x['t'][:60],x['c'],x['ck'],x['b']) for x in F])
S=[x for x in F if x['c']] or F
if S and not S[0]['ck']:
    pulsa(*centro(S[0]['b']),e=2); print([x['t'][:80] for x in dump() if x['c'] and x['t']][-6:]); si()
print([(x['t'][:60],x['ck']) for x in dump() if 'capturas' in x['t'].lower()]); foto('cap'); toca('Chat',espera=2)
for _ in range(3): atras(.8)
vuelve(); time.sleep(2)
for q in("No mostrar más",'Cerrar','Ahora no','Entendido'): toca(q,calla=True,espera=1)
toca('Ajustes',espera=3)
if escribe('capturas'): sh('input','keyevent','111'); time.sleep(1.5)
for _ in range(9):
    F=[x for x in dump() if 'capturas de pantalla' in x['t'].lower() and x['b'][3]<1450]
    if F: break
    sh('input','swipe','360','1100','360','600','400'); time.sleep(1.2)
print([(x['t'][:60],x['c'],x['ck'],x['b']) for x in F])
S=[x for x in F if x['c']] or F
if S and not S[0]['ck']:
    pulsa(*centro(S[0]['b']),e=2); print([x['t'][:80] for x in dump() if x['c'] and x['t']][-6:]); si()
print([(x['t'][:60],x['ck']) for x in dump() if 'capturas' in x['t'].lower()]); foto('cap'); toca('Chat',espera=2)
from PIL import Image, ImageDraw, ImageFont
def todo(ancho=150,hasta=1560): return textos(desde=0,hasta=hasta,ancho=ancho)
def baja(y1=1250,y2=450,e=1.4): sh('input','swipe','360',str(y1),'360',str(y2),'500'); time.sleep(e)
F='/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'; FB='/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
im=Image.new('RGB',(1700,2200),(250,248,243)); d=ImageDraw.Draw(im); y=170
for l in ['#DESERT ELECTRIC COMPANY','','Statement date 12/18/2026','','New charges $142.75','','#AMOUNT DUE $142.75','#Due date 01/18/2027','','A late fee of $5.00 applies if payment is not','received by the due date.','','Questions? Call 1-800-555-0142']:
    g=l.startswith('#'); d.text((150,y),l.lstrip('#'),fill=(30,30,34),font=ImageFont.truetype(FB if g else F,50 if g else 38)); y+=88 if g else 64
im.save('/tmp/luz.jpg',quality=88); subprocess.run(['adb','push','/tmp/luz.jpg','/sdcard/Pictures/luz.jpg'],capture_output=True)
sh('content','call','--uri','content://media','--method','scan_volume','--arg','external_primary'); time.sleep(3)
sh('wm','size','720x1560'); sh('wm','density','280'); time.sleep(4); vuelve(); time.sleep(3)
for q in("No mostrar más",'Cerrar','Ahora no','Entendido'): toca(q,calla=True,espera=1)
P='team.nido.app'; A=P+'/.MainActivity'
def am(*a):
    r=subprocess.run(['adb','shell','am start '+' '.join(a)],capture_output=True,text=True); return (r.stdout+r.stderr).strip().replace('\n',' | ')[:400]
print('== texto seleccionado')
print(am('-a android.intent.action.PROCESS_TEXT -t text/plain --es android.intent.extra.PROCESS_TEXT "\'Your coverage ends on January 31 unless you renew it. Send a message to Ana.\'"','-n',A)); time.sleep(4); foto('10-seleccion'); print(todo())
toca('Traducirlo al español',espera=3); foto('11-en-el-chat'); print(todo(200)[-8:])
print('== compartir foto')
ids=sh('content','query','--uri','content://media/external/images/media','--projection','_id:_display_name'); print(ids[-200:])
m=re.search(r'_id=(\d+), _display_name=luz',ids)
if m: print(am('-a android.intent.action.SEND -t image/jpeg --grant-read-uri-permission --eu android.intent.extra.STREAM content://media/external/images/media/'+m[1],'-n',A)); time.sleep(5); foto('12-foto'); print(todo())
if toca('Explicarme este papel',calla=True,espera=6): foto('13-papel'); print(todo(120)[:12]); atras(2)
print('== puertas')
print('voz desde fuera:',am('-n',P+'/expo.modules.nidolaunch.VoiceEntry','--es nido_action voice'))
print('voz por la principal:',am('-n',A,'--es nido_action voice')); time.sleep(3); print('  ',todo(50)[:14])
print('== ajustes, a mano')
toca('Ajustes',espera=3)
if escribe('widget'): sh('input','keyevent','111'); time.sleep(1.5)
foto('14-ajustes'); print(todo(200))
toca('Poner el widget',True,espera=4); foto('15-ofrece'); print(todo(80))
for q in('Add to home screen','Añadir a la pantalla de inicio','Add automatically','Agregar a pantalla principal','Añadir automáticamente','Agregar automáticamente','ADD','Añadir','Agregar','Add'):
    if toca(q,calla=True,espera=3): print('puesto con',q); break
sh('input','keyevent','3'); time.sleep(3); foto('16-inicio'); print(todo(80))
for q,n in(('Explicar un papel','17-w-papel'),('Emergencia: números y guías rápidas','18-w-sos'),('Hablar con NIDO','19-w-voz'),('Preguntar a NIDO',"20-w-preguntar")):
    sh('input','keyevent','3'); time.sleep(2)
    if toca(q,True,espera=5): foto(n); print(q,'→',todo(60)[:10])
    for _ in range(2):
        for z in('While using the app','Mientras la app está en uso','Mientras se usa la app','Solo esta vez'): 
            if toca(z,calla=True,espera=4): foto(n+'-permiso'); print('   permiso;',todo(60)[:10])
    toca('Terminar la conversación',calla=True)
print('== asistente')
print(sh('cmd','role','add-role-holder','android.app.role.ASSISTANT',P)[-200:]); print('es:',sh('cmd','role','get-role-holders','android.app.role.ASSISTANT'))
sh('input','keyevent','3'); time.sleep(2); sh('input','keyevent','219'); time.sleep(6); foto('21-asistente'); print(todo(60)[:14]); toca('Terminar la conversación',calla=True)
toca('Ajustes',espera=3)
if escribe('widget'): sh('input','keyevent','111'); time.sleep(1.5)
foto('22-ajustes-si'); print(todo(200)[-6:])
print('== SOS con NIDO bloqueado')
sh('am','force-stop',P); time.sleep(1); print(am('-n',A,'--es nido_action emergency')); time.sleep(9); foto('23-sos-bloqueado'); print(todo(60)[:12])
errores()
def todo(ancho=170): return textos(desde=0,hasta=1560,ancho=ancho)
def baja(y1=1250,y2=450,e=1.4): sh('input','swipe','360',str(y1),'360',str(y2),'500'); time.sleep(e)
toca('Chat',calla=True,espera=2)
toca('Historial de chats y atajos',espera=2)
for _ in range(3):
    if toca('Pasar NIDO a otro',True,calla=True,espera=3): break
    sh('input','swipe','200','1100','200','600','400'); time.sleep(1)
foto('50-mano'); print(todo())
toca('Pasar NIDO',espera=5); foto('51-dar'); print(todo())
toca('Crear la Wi-Fi',espera=4); foto('52-permiso'); print(todo(80))
for q in('Allow','Permitir','While using the app','Mientras la app está en uso'):
    if toca(q,calla=True,espera=8): print('permiso',q); break
foto('53-wifi'); print(todo())
import json
U=[x['t'] for x in dump() if x['t'].startswith('http://')]
if not U:
    toca('Ya estamos en la misma Wi-Fi',espera=5); foto('54-misma'); print(todo()); U=[x['t'] for x in dump() if x['t'].startswith('http://')]
baja(); foto('55-abajo'); print('url',U)
if U:
    host=U[0].split('/')[2]
    # curl no viene en todas las imágenes: se intenta y, si no, con nc de toybox
    print('página',sh('curl','-s','-H','Accept-Language: es','http://'+host+'/')[:900])
    idx=sh('curl','-s','http://'+host+'/nido-index'); print('índice',idx[:400])
    print('app',sh('sh','-c',f"'curl -s -o /data/local/tmp/n.apk -w \"%{{http_code}} %{{size_download}} %{{speed_download}}\" http://{host}/$(curl -s http://{host}/nido-index | sed \"s/.*name...\\(NIDO[^\\\"]*apk\\).*/\\1/\")'",t=200))
    print('fuera de la lista',sh('curl','-s','-o','/dev/null','-w','%{http_code}','http://'+host+'/databases/nido.db'))
    foto('56-enviado'); print(todo(80))
    sh('am','start','-a','android.intent.action.VIEW','-d','http://'+host+'/'); time.sleep(8); foto('57-navegador'); print(todo(120)); vuelve(); time.sleep(3)
toca('Terminar',calla=True,espera=2); atras(1.5)
# Recibir: el «otro teléfono» es esta máquina, que en la tablet es 10.0.2.2.
import http.server,threading
idx=json.dumps({'nido':1,'version':'9','app':None,'files':[{'name':'whisper-small-q5_1.bin','size':190085487},{'name':'raro.gguf','size':5}]}).encode()
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        if s.path=='/nido-index': s.send_response(200); s.send_header('Content-Length',str(len(idx))); s.end_headers(); s.wfile.write(idx)
        else: s.send_response(404); s.send_header('Content-Length','0'); s.end_headers()
    def log_message(s,*a): print('pide',s.path)
sv=http.server.ThreadingHTTPServer(('0.0.0.0',8765),H); threading.Thread(target=sv.serve_forever,daemon=True).start()
toca('Recibir',espera=3); foto('58-recibir'); print(todo())
toca('Buscar',espera=6); foto('59-encontrado'); print(todo())
errores()
errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 3000 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('ideas4-mano')" 2>&1 | tail -3
