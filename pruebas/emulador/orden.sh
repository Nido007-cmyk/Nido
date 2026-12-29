# c18-u2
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
_R=lambda c,t=400: (lambda o:(o.stdout+o.stderr).strip())(subprocess.run(c,shell=True,capture_output=True,text=True,timeout=t))
if not os.path.exists('/tmp/apk3/app-release.apk'): print(_R('mkdir -p /tmp/apk3; cd /tmp/apk3 && gh run download 52605388214 -R "$GITHUB_REPOSITORY" -n apk-x86_64; ls -la /tmp/apk3'))
print('instala',_R('adb root >/dev/null; sleep 3; adb wait-for-device; adb install -r /tmp/apk3/app-release.apk')[-200:]); vuelve(); time.sleep(6)
subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True)
def todo(ancho=150,hasta=1560): return textos(desde=0,hasta=hasta,ancho=ancho)
def sin_ideas():
    # La hoja de ideas sale al abrir en frío sobre un chat vacío: se quita para siempre.
    for _ in range(8):
        d=[x['t'] for x in dump()]
        if 'Ideas para preguntar' in d:
            toca('No mostrar de nuevo',calla=True,espera=1); toca('Cerrar',calla=True,espera=1.5); return
        time.sleep(1.5)
sh('wm','size','720x1560'); sh('wm','density','280'); time.sleep(3); vuelve(); sin_ideas()
for q in('Ahora no','Entendido'): toca(q,calla=True,espera=1)
# Las pantallas nuevas en español, inglés y portugués, y con la letra grande.
import json
T=json.loads(r'''{"es": {"family": "Los míos", "handoff": "Pasar NIDO a otro teléfono", "talk": "Traductor cara a cara", "say": "Tengo cita el martes a las 3 y media", "ask": "mi papa se puso morado comiendo y no le sale la voz"}, "en": {"family": "My people", "handoff": "Give NIDO to another phone", "talk": "Face-to-face translator", "say": "Take 2 pills every 8 hours, not 3", "ask": "my dad turned purple while eating and cant speak"}, "pt": {"family": "Os meus", "handoff": "Passar o NIDO para outro telefone", "talk": "Tradutor frente a frente", "say": "Meu filho tem alergia a amendoim", "ask": "meu pai ficou roxo comendo e nao consegue falar"}}''')
def ids():
    r=[]
    sh('rm','-f','/sdcard/u.xml'); sh('uiautomator','dump','/sdcard/u.xml'); x=sh('cat','/sdcard/u.xml')
    for m in re.finditer(r'<node ([^>]*)>',x):
        a={k:(u or v) for k,u,v in re.findall(r"""([\w-]+)=(?:"([^"]*)"|'([^']*)')""",m[1])}
        r.append((a.get('resource-id','').split('/')[-1],[int(v) for v in re.findall(r'-?\d+',a.get('bounds','[0,0][0,0]'))]))
    return r
def baja(y1=1150,y2=500,e=1.0): sh('input','swipe','360',str(y1),'360',str(y2),'450'); time.sleep(e)
def tid(i,e=1.5,vueltas=7,calla=False):
    for k in range(vueltas):
        F=[b for n,b in ids() if n==i and b[3]>b[1]+8 and b[1]>=0 and b[3]<=1530]
        if F: pulsa(*centro(F[0]),e=e); return True
        baja()
    if not calla: print('  (sin id '+i+')')
    return False
def pon(i,texto):
    if tid(i,.8): sh('input','text',"'"+texto.replace(' ','%s')+"'"); time.sleep(.5); sh('input','keyevent','111'); time.sleep(.5)
def menu(q,L):
    sh('input','tap','63','98'); time.sleep(2)
    for _ in range(8):
        F=[x for x in dump() if x['t']==q and x['b'][3]<1365 and x['b'][0]<300]
        if F: pulsa(*centro(F[0]['b']),e=2.5); return True
        sh('input','swipe','400','1050','400','450','900'); time.sleep(1.2)
    print('  sin menú',q)
def inicio():
    for _ in range(3): atras(.6)
    vuelve(); time.sleep(2); tid('tab-chat',1,1,True)
def idioma(nombre):
    inicio(); tid('tab-settings',2,1)
    c=caja()
    if c: pulsa(*centro(c['b']),e=.8)
    sh('input','text','idioma'); time.sleep(1.5); sh('input','keyevent','111'); time.sleep(1)
    if not toca(nombre,True,espera=3): 
        sh('input','keyevent','123'); [sh('input','keyevent','67') for _ in range(10)]; sh('input','text','language'); time.sleep(1.5); sh('input','keyevent','111'); toca(nombre,True,espera=3)
    inicio()
from PIL import Image as _I, ImageDraw as _D, ImageFont as _F
FB='/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
im=_I.new('RGB',(1700,2200),(250,248,243)); d_=_D.Draw(im); y=170
for l in ['SUPERIOR COURT OF PIMA COUNTY','CIVIL SUMMONS','Case No. C2026-0412','Date: December 20, 2026','','You are hereby summoned to appear in this court.','You have 20 calendar days to file a written answer.','Hearing: January 15, 2027 at 1:30 in the afternoon','If you do not answer, a judgment may be entered','against you.','','Questions? Call (520) 555-0117']: d_.text((130,y),l,fill=(30,30,34),font=_F.truetype(FB,44)); y+=92
im.save('/tmp/corte.jpg',quality=90); subprocess.run(['adb','push','/tmp/corte.jpg','/sdcard/Pictures/corte.jpg'],capture_output=True); print(sh('content','call','--uri','content://media','--method','scan_file','--arg','/storage/emulated/0/Pictures/corte.jpg')[:200]); time.sleep(3)
P='team.nido.app'; A=P+'/.MainActivity'
def am(*a): return subprocess.run(['adb','shell','am start '+' '.join(a)],capture_output=True,text=True).stdout[-60:]
def comparte():
    q=sh('content','query','--uri','content://media/external/images/media','--projection','_id:_display_name'); m=re.findall(r'_id=(\d+), _display_name=corte',q)
    print('foto en la galería',m,q[-300:])
    if m: print(am('-a android.intent.action.SEND -t image/jpeg --grant-read-uri-permission --eu android.intent.extra.STREAM content://media/external/images/media/'+m[-1],'-n',A)); time.sleep(7)
def ronda(L,pre,llena):
    X=T[L]; print('==',pre)
    # Compartir con NIDO abierto detrás (en la pantalla de inicio del teléfono).
    sh('input','keyevent','3'); time.sleep(2); comparte(); foto(pre+'-01-compartir'); print(textos(desde=0,ancho=70)[:12])
    if tid('incoming-paper',7,1): foto(pre+'-02-papel'); print(textos(desde=0,ancho=140)); baja(1300,420); foto(pre+'-03-papel'); print(textos(desde=0,ancho=140)); baja(1300,420); foto(pre+'-04-papel')
    inicio()
    am("-a android.intent.action.PROCESS_TEXT -t text/plain --es android.intent.extra.PROCESS_TEXT \"'Your coverage ends on January 31 unless you renew it.'\"",'-n',A); time.sleep(5); foto(pre+'-05-seleccion'); print(textos(desde=0,ancho=80)[:10]); inicio()
    menu(X['family'],L); foto(pre+'-10-los-mios')
    tid('family-card',2)
    if llena:
        for i,t in (('card-name','Rosa Example'),('card-birth','4 mar 1961'),('card-blood','O+'),('card-allergies','Penicilina'),('card-conditions','Diabetes'),('card-medicines','Metformina 500 mg')): pon(i,t)
        pon('contact-name-0','Ana'); pon('contact-phone-0','5205550117'); foto(pre+'-11-ficha'); tid('card-open',1.5); baja(); foto(pre+'-12-ficha'); tid('card-save',2.5)
    else: foto(pre+'-11-ficha'); baja(); foto(pre+'-12-ficha'); atras(1.5)
    tid('family-plan',2); foto(pre+'-13-plan'); atras(1.5)
    tid('family-kit',2); foto(pre+'-14-mochila')
    if llena: tid('kit-baby',.8); tid('kit-basics',2.5)
    foto(pre+'-15-mochila'); print(textos(desde=0,ancho=90)); atras(1.5)
    tid('family-safe',2); foto(pre+'-16-estoy-bien'); inicio()
    menu(X['handoff'],L); foto(pre+'-20-mano'); tid('handoff-give',3); foto(pre+'-21-dar'); inicio()
    menu(X['talk'],L); foto(pre+'-30-traductor')
    if tid('talk-type',2,1):
        tid('talk-draft',.8,1); sh('input','text',"'"+X['say'].replace(' ','%s')+"'"); time.sleep(1); foto(pre+'-31-escribe'); tid('talk-send',1,1)
        for _ in range(40):
            if any(n.startswith('talk-main') for n,_b in ids()) and not any(n=='talk-stop' for n,_b in ids()): break
            time.sleep(1.5)
        foto(pre+'-32-traducido'); print(textos(desde=0,ancho=140))
    inicio(); tid('tab-settings',2,1); c=caja()
    if c: pulsa(*centro(c['b']),e=.8); sh('input','text','widget'); time.sleep(1.5); sh('input','keyevent','111'); time.sleep(1)
    foto(pre+'-40-ajustes'); inicio()
    if di(X['ask'],tope=150,muestra=False) is not None: pass
    foto(pre+'-50-sentido'); print(textos(desde=0,ancho=160)[-14:]); inicio()

idioma('Português'); ronda('pt','pt',False); idioma('Español'); sh('settings','put','system','font_scale','1.6'); time.sleep(4); sh('am','force-stop','team.nido.app'); vuelve(); time.sleep(5); ronda('es','grande',True); sh('settings','put','system','font_scale','1.0')
errores()
errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 1500 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('c18-u2')" 2>&1 | tail -3
