# fin70-115136
[ "$GITHUB_SHA" = "5e6afbd92947c7559953300f92c7fc3c77909332" ] || { echo 'orden de otra tablet'; exit 0; }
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
# Guardar un respaldo en una carpeta y restaurarlo en el mismo teléfono: el de ahora y uno sin huella (como hasta la 0.1.156)
import json,re
LG='es'
W=dict(es=dict(lang='Español',go='Continuar',dl='Iniciar descarga',done='Empezar a chatear',nxt='Siguiente',start='Empezar'))[LG]
def asistente(ya=False):
    if not ya: sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(14)
    for q in('Allow','Permitir','Continue without gate','Continuar sin puerta'): toca(q,calla=True)
    time.sleep(2)
    for _ in range(3):
        if toca(W['lang'],calla=True,espera=2.5): break
        desliza(1500,600)
    arriba(3); desliza(1500,600)
    for _ in range(4):
        if toca(W['go'],calla=True,espera=2.5): break
        desliza(1500,600)
    desliza(1500,600); t0=time.time(); toca(W['dl'],calla=True,espera=5)
    while time.time()-t0<900:
        if W['done'] in [x['t'] for x in dump()]: break
        time.sleep(5)
    print('listo a los',round(time.time()-t0),'s'); toca(W['done'],espera=6)
    for k in range(3):
        if not toca(W['nxt'],calla=True,espera=2): break
    toca(W['start'],calla=True,espera=2)
def foco():
    o=sh('dumpsys','window'); m=re.search(r'mCurrentFocus=(.*)',o); return m[1].strip()[-90:] if m else ''
def mete():
    time.sleep(2.5); f=foco()
    if 'Biometric' in f or 'Confirm' in f: sh('input','text','1234'); time.sleep(.8); sh('input','keyevent','66'); time.sleep(3.5); return True
    return False
def dentro(): return any(x['t'] in('Chat','Ajustes','Settings') for x in dump())
def abre():
    sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(5); mete()
    for k in range(3):
        if dentro(): return True
        toca('Reintentar',espera=.5,calla=True); mete()
    return dentro()
def reabre(): subprocess.run('adb shell am force-stop team.nido.app',shell=True); time.sleep(1); r=abre(); toca('Ahora no',calla=True); return r
def ajustes(q):
    pestana('ajustes'); arriba(3); escribe(q); time.sleep(1.2)
    if teclado(): sh('input','keyevent','111'); time.sleep(1)
def capturas(palabra,titulo):
    ajustes(palabra); N=[x for x in dump() if x['cls']=='Switch' and x['t'].startswith(titulo) and x['b'][2]-x['b'][0]>300]
    if N and not N[0]['ck']: pulsa(*centro(N[0]['b']),e=2)
def elige(cual,previa='z'):
    """En el selector del sistema, el archivo que contenga ese texto; espera a la pregunta y dice cuánto tardó."""
    if not [x for x in dump() if x['t'].startswith(cual)]:
        toca('Show roots',espera=1.5,calla=True); toca('Documents',espera=2.5,calla=True) or toca('sdk_gphone64_x86_64',espera=2.5,calla=True); toca('Documents',espera=2.5,calla=True)
    f=[x for x in dump() if x['t'].startswith(cual)]; print('   en el selector:',[x['t'] for x in f][:3])
    if not f: foto(previa+'-selector'); return False
    t0=time.time(); pulsa(*centro(f[0]['b']),e=1); foto(previa+'-comprobando')
    for _ in range(60):
        D=dump(); q=[x['t'] for x in D if 'eemplazar' in x['t'] or 'no es un respaldo' in x['t'] or 'No se pudo' in x['t'] or 'no abre' in x['t']]
        if q: break
        time.sleep(1)
    print('   a los',round(time.time()-t0),'s:',q[0][:330] if q else textos(desde=0,hasta=1900,ancho=200)[:5]); foto(previa+'-pregunta'); return bool(q) and 'eemplazar' in q[0]
def acepta(previa='z'):
    R=[x for x in dump() if x['t']=='Restaurar' and x['c']]
    if not R: print('   sin botón Restaurar'); return
    t0=time.time(); pulsa(*centro(R[-1]['b']),e=1.5); print('   pidió el PIN:',mete())
    for _ in range(80):
        T=textos(desde=0,hasta=1900,ancho=300)
        if any(re.search('Restaurado|Error|no quedó bien|No se pudo',t) for t in T): break
        time.sleep(1)
    print('   fin a los',round(time.time()-t0),'s:',[t for t in T if re.search('estaur|Error|pudo',t)][:4]); foto(previa+'-fin'); toca('OK',calla=True) or toca('Entendido',calla=True); time.sleep(1)
def borra():
    nuevo(); di('borra la nota del garaje',tope=40,n=2); toca('Borrar nota',n=1,calla=True) or toca('Borrar nota',calla=True); time.sleep(2); di('lee la nota del garaje',tope=40,n=2); di('olvida que mi perro se llama Bruno',tope=40,n=2); toca('Olvidar',calla=True); time.sleep(1); di('como se llama mi perro',tope=60,n=2)
def comprueba(): nuevo(); a=di('lee la nota del garaje',tope=40,n=2); b=di('como se llama mi perro',tope=60,n=2); print('   ¿VUELVE LA NOTA?','verde' in ' '.join(a),' ¿Y EL PERRO?','Bruno' in ' '.join(b))
def guarda():
    toca('Entendido',espera=2); toca('Guardar en una carpeta',espera=4)
    for q in('USE THIS FOLDER','Use this folder','USAR ESTA CARPETA','Usar esta carpeta'):
        if toca(q,espera=2.5,calla=True): break
    for q in('ALLOW','Allow','PERMITIR','Permitir'):
        if toca(q,espera=3,calla=True): break
    for _ in range(40):
        T=textos(desde=0,hasta=1900,ancho=200)
        if any('Guardado' in t or 'Error' in t for t in T): break
        time.sleep(1)
    print('tras guardar:',T[:4]); toca('Entendido',calla=True) or toca('OK',calla=True)


def teclea(s,quien):
    """Escribe por trozos en la caja cuyo texto empieza por «quien» y comprueba lo escrito."""
    for v in range(4):
        E=[x for x in dump() if x['cls']=='EditText' and (x['t'].startswith(quien) or (v and x['t'][:6]==s[:6]))]
        if not E: print('   sin la caja',quien); return False
        pulsa(*centro(E[0]['b']),e=.8); sh('input','keycombination','113','29'); sh('input','keyevent','67'); time.sleep(.4)
        for k in range(0,len(s),8): sh('input','text',s[k:k+8]); time.sleep(.25+.15*v)
        time.sleep(.8)
        if any(x['t']==s for x in dump() if x['cls']=='EditText'): sh('input','keyevent','111'); time.sleep(1); return True
    print('   la caja no quedó igual:',[(len(x['t'])) for x in dump() if x['cls']=='EditText']); return False

def caidas(): return subprocess.run('adb logcat -b crash -d | grep -c "Fatal signal"',shell=True,capture_output=True,text=True).stdout.strip()
def busca_guias(): nuevo(); di('como curo una quemadura',tope=60,n=1,ancho=90); di('que es la fotosintesis',tope=60,n=1,ancho=90)
def estado(q): print('   ['+q+'] caídas nativas:',caidas(),'| delante:',app().split('/')[0])

def disco(q):
    print('   ['+q+'] en el disco:'); subprocess.run('adb root >/dev/null; sleep 2; adb wait-for-device',shell=True)
    print(subprocess.run("adb shell 'cd /data/data/team.nido.app && find . -type f -size +0 | grep -v shared_prefs | xargs ls -la'",shell=True,capture_output=True,text=True).stdout[:1800])
def fin_borrado(q,tope=90):
    t0=time.time()
    for k in range(int(tope/2.5)):
        T=textos(desde=0,hasta=1900,ancho=90)
        if k<3 or k%6==0: print('  ',round(time.time()-t0),'s:',T[:4])
        if any('dispositivo' in t or 'Idioma' in t or 'Your device' in t or 'Paso 1' in t or 'Tu dispositivo' in t or 'Language' in t for t in T) and not any('Confirmar rest' in t or 'Ajustes'==t for t in T): break
        time.sleep(1)
    print('   ['+q+'] a los',round(time.time()-t0),'s:',T[:8]); foto(q); estado(q)
def permisos():
    for q in('Allow','Permitir','While using the app','Mientras se usa la app','Ahora no'): toca(q,calla=True,espera=1)
def version(): return re.findall(r'versionName=(\S+)',sh('dumpsys','package','team.nido.app'))[:1]
def alarmas():
    o=sh('dumpsys','alarm'); v=[l.strip()[:150] for l in o.split('\n') if 'team.nido.app' in l and ('RTC' in l or 'tag=' in l or 'Alarm{' in l)]; return len(v),v[:4]
def avisos(): 
    o=sh('dumpsys','notification','--noredact'); return re.findall(r'android\.(?:title|text)=\S+ \(([^)]*)\)',o)[:10]
def al_frente():
    """NIDO delante de verdad: sin el marcador ni un diálogo del sistema encima."""
    subprocess.run('adb shell am force-stop com.google.android.dialer',shell=True)
    for k in range(8):
        a=app()
        if 'permissioncontroller' in a: toca('Don’t allow',calla=True,espera=2) or toca("Don't allow",calla=True,espera=2) or atras(1.5)
        elif 'team.nido.app' in a:
            if toca('Abrir NIDO',calla=True,espera=3) or toca('Continuar sin puerta',calla=True,espera=3): continue
            return True
        else: sh('am','start','-n','team.nido.app/.MainActivity'); time.sleep(4)
    print('   NIDO NO ESTÁ DELANTE:',app()); foto('no-delante'); return False
print('versión instalada:',version()); asistente(); permisos(); capturas('capturas','Permitir capturas de pantalla'); print('dentro:',textos(desde=0,hasta=1900,ancho=60)[:8])
nuevo(); di('nota: el codigo del garaje es verde',tope=60,n=2); di('recuerda que mi perro se llama Bruno',tope=60,n=2); permisos()
nuevo(); di('recuerdame manana a las 9 regar las plantas',tope=60,n=2); permisos(); t1=time.time(); di('recuerdame en 7 minutos apagar el horno',tope=60,n=2); permisos()
nuevo(); di('que es la fotosintesis',tope=90,n=2,ancho=120); foto('A-antes')
print('alarmas antes:',alarmas()); print('ficheros:',subprocess.run("adb root >/dev/null; sleep 2; adb wait-for-device; adb shell 'cd /data/data/team.nido.app/files && du -sk * | sort -n | tail -6'",shell=True,capture_output=True,text=True).stdout)
print('== actualizar encima'); t0=time.time(); r=subprocess.run('adb install -r apk-nueva/app-release.apk',shell=True,capture_output=True,text=True); print(r.stdout[-200:],r.stderr[-300:]); print('versión instalada:',version(),'en',round(time.time()-t0),'s'); print('alarmas tras actualizar, sin abrir:',alarmas())
sh('logcat','-c'); t0=time.time(); sh('am','start','-n','team.nido.app/.MainActivity')
for _ in range(60):
    if any(x['t']=='Abrir NIDO' for x in dump()): foto('B0-sin-bloqueo'); print('aviso de teléfono sin bloqueo:',textos(desde=0,hasta=1900,ancho=140)[:6]); toca('Abrir NIDO',espera=3); continue
    if dentro(): break
    time.sleep(1)
print('abre a los',round(time.time()-t0),'s:',textos(desde=0,hasta=1900,ancho=70)[:12]); foto('B-primera'); permisos(); time.sleep(3); print('alarmas tras abrir:',alarmas())
al_frente(); comprueba(); nuevo(); di('que recordatorios tengo',tope=60,n=4,ancho=200); foto('C-recordatorios')
print('falta para el aviso:',round(7*60-(time.time()-t1)),'s')
for _ in range(100):
    A=avisos()
    if any('horno' in a for a in A): print('SUENA a los',round(time.time()-t1),'s de pedirlo (420 s):',[a for a in A if 'horno' in a][:2]); break
    time.sleep(3)
else: print('NO SONÓ:',avisos())
busca_guias(); nuevo(); di('mi hijo se atraganta',tope=60,n=2,ancho=120)
ajustes('modelos'); print('modelos:',textos(desde=300,hasta=1800,ancho=80)[:12]); toca('Historial de chats y atajos',calla=True); pestana('chat'); toca('Historial de chats y atajos',espera=2,calla=True); print('historial:',textos(desde=0,hasta=1900,ancho=60)[:16]); foto('D-historial'); atras()
print('caídas:',caidas(),'| salidas:',re.findall(r'reason=(\d+ \([^)]*\)*)',sh('dumpsys','activity','exit-info','team.nido.app'))[:4])

print('== lo nuevo, tras actualizar'); al_frente(); pestana('chat'); nuevo(); foto('E-inicio'); print(textos(desde=0,hasta=1900,ancho=60)[:14])
toca('Vestir a tu mascota',espera=2.5); foto('F-armario'); toca('Conjuntos: Explorador',parte=True,calla=True,espera=2); foto('G-vestido'); atras(2); foto('H-inicio-vestido')
pestana('emergencia'); foto('I-emergencia'); toca('Atragantamiento',espera=9); foto('J-guia'); pestana('biblioteca'); foto('K-biblioteca'); print(textos(desde=0,hasta=1900,ancho=60)[:16])
al_frente(); print('caídas:',caidas(),'| versión:',version())

errores()
PYORD
echo 'adb exec-out screencap -p > captura.png' > /tmp/foto.sh; mkdir -p /tmp/fs; rm -f /tmp/fs/*; timeout 1450 python3 -u /tmp/a.py 2>&1; python3 -c "import sys; sys.path.insert(0,'/tmp'); from lib import *; sube('fin70-115136')" 2>&1 | tail -3
