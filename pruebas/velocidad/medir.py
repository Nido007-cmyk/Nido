"""Mide la app de hoy y la nueva en el mismo aparato emulado, con la misma receta."""
import json, os, re, statistics as st, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
adb = lambda *a, t=120: subprocess.run(['adb', *a], capture_output=True, text=True, errors='replace', timeout=t).stdout
def vel(tag='VEL'):
    o = adb('logcat', '-d', '-s', 'ReactNativeJS:*'); r = []
    for l in o.split('\n'):
        m = re.search(tag + r' (\{.*\})', l.replace("'", ''))
        if m:
            try: r.append(json.loads(m[1]))
            except Exception: pass
    return r
_L = []
def di_(*a): print(*a, flush=True); _L.append(' '.join(str(x) for x in a)[:600])
def cuenta(n):
    subprocess.run(['gh', 'api', '-X', 'POST', f"repos/{os.environ['GITHUB_REPOSITORY']}/check-runs", '--input', '-'], input=json.dumps({'name': 'medida:' + n, 'head_sha': os.environ['GITHUB_SHA'], 'status': 'completed', 'conclusion': 'neutral', 'output': {'title': n, 'summary': '```\n' + '\n'.join(_L)[-60000:] + '\n```'}}), capture_output=True, text=True)
pid = lambda: sh('pidof', P).strip().split(' ')[0]
def cpu():
    x = sh('cat', f'/proc/{pid()}/stat').rsplit(')', 1); return sum(int(v) for v in x[1].split()[11:13]) / 100 if len(x) > 1 else 0
def pss():
    m = re.search(r'TOTAL PSS:\s+(\d+)', sh('dumpsys', 'meminfo', P)) or re.search(r'TOTAL\s+(\d+)', sh('dumpsys', 'meminfo', P)); return int(m[1]) // 1024 if m else 0
def instala(v): di_(v, adb('install', '-r', '-g', f'apks/apk-{v}/app-release.apk', t=300)[-20:].strip(), os.path.getsize(f'apks/apk-{v}/app-release.apk') // 1048576, 'MB')
def lanza():
    mata(); limpia(); time.sleep(3); t0 = float(sh('date', '+%s.%N')); o = sh('am', 'start', '-W', '-n', A)
    r = esperar(lambda: next((1 for e in vel() if e['k'] == 'escribible'), None), 60, 1); time.sleep(1)
    E = {}; [E.setdefault(e['k'], e['t'] / 1000 - t0) for e in vel()]
    m = re.search(r'TotalTime: (\d+)', o); return {'marco': int(m[1]) / 1000 if m else None, **{k: round(v, 2) for k, v in E.items()}}
def aperturas(v, n=7):
    F = [lanza() for _ in range(n)][1:]
    di_('ABRIR', v, {k: round(st.median([f[k] for f in F if f.get(k) is not None]), 2) for k in F[-1]}, '| escribible:', [f.get('escribible') for f in F])
def cierra():
    for k in range(5):
        if caja(): return True
        t = textos()
        if P not in app(): abre(2); continue
        # El fondo de la hoja también se llama «Close» y ocupa toda la pantalla: se toca arriba del todo.
        if 'Prompt ideas' in t and k % 2 == 0: atras(1.5)
        elif 'Close' in t: pulsa(W // 2, int(H * .06), e=1.5)
        else: abre(2)
    di_('  no se cierra', textos()[:12]); return False
def humano(s):
    c = caja()
    if not c: di_('  sin caja', textos()[:6]); return
    pulsa(*centro(c['b']), e=.5)
    for w in s.split(' '): sh('input', 'text', w + '%s'); time.sleep(.45)
ENV = ('Enviar mensaje', 'Send message', 'Enviar mensagem')
CONV = [["Dame tres ideas para una tarde de lluvia con ninos", "Dame tres ideas mas sin pantallas ni juguetes caros", "Escribe un cuento corto sobre un faro y una gaviota", "Escribe otro cuento parecido pero con un final alegre", "Por que el cielo se ve azul durante el dia", "Escribe un poema corto sobre el mar en invierno"]]
def charla(v):
    mata(); abre(4); cierra(); nuevo(); F = []
    for i, q in enumerate(CONV[0]):
        limpia(); sh('dumpsys', 'gfxinfo', P, 'reset'); c0 = cpu(); t0 = time.time(); humano(q); ms = time.time() - t0
        g = sh('dumpsys', 'gfxinfo', P); jank = re.search(r'Janky frames: (\d+) \(([\d.]+)%', g); p95 = re.search(r'95th percentile: (\d+)', g)
        N = [x for x in dump() if x['t'] in ENV]
        if not N: di_('  sin enviar', textos()[:8]); continue
        pulsa(*centro(N[-1]['b']), e=.2)
        esperar(lambda: any(e['k'] == 'gen' for e in vel()[-6:] ) and any(e['k'] == 'primera' for e in vel()), 240, 2); espera_respuesta(200); E = vel()
        t = {e['k']: e['t'] for e in E}; en = next((e['t'] for e in E if e['k'] == 'enviar'), None); pr = next((e['t'] for e in E if e['k'] == 'primera'), None)
        G = [e for e in E if e['k'] == 'gen']; L = [(e['m'][:18], e['ms'], 'antes' if en and e['t'] <= en else 'después') for e in E if e['k'] == 'carga']
        pi = next((e['t'] for e in E if e['k'] == 'pide' and en and e['t'] >= en), None)
        f = dict(turno=i + 1, primera=round((pr - en) / 1000, 1) if pr and en else None, hasta_pedir=round((pi - en) / 1000, 1) if pi and en else None, cargas=L, tecleo=round(ms, 1),
                 gen=[(x.get('prompt_n'), round(x.get('prompt_ms') or 0), x.get('cache_n'), x.get('predicted_n'), round(x.get('predicted_per_second') or 0, 1)) for x in G], cpu=round(cpu() - c0, 1), pss=pss(), jank=jank and jank[2], p95=p95 and p95[1])
        F.append(f); di_('TURNO', v, json.dumps(f, ensure_ascii=False)); [di_('   ', e.get('roles'), e.get('ultimo')) for e in E if e['k'] == 'pide'][:2]
    X = [f['primera'] for f in F if f['primera'] is not None]; di_('CHARLA', v, 'primera palabra mediana', st.median(X) if X else None, X, 'cpu', round(sum(f['cpu'] for f in F), 1), 'pss', [f['pss'] for f in F])
    mata(); abre(4); limpia(); time.sleep(5); di_('MEMORIA sin modelo', v, pss(), 'MB')
def coste(v):
    mata(); limpia(); abre(3); sh('sh', '-c', f"'touch /data/data/{P}/files/vel-coste; chmod 666 /data/data/{P}/files/vel-coste'")
    esperar(lambda: any(e['k'] in ('coste-fin', 'coste-error') for e in vel()), 170, 4)
    for e in vel():
        if e['k'].startswith('coste'): di_('COSTE', v, json.dumps({k: x for k, x in e.items() if k not in ('k', 't')}))
    for l in adb('logcat', '-d', '-s', 'ReactNativeJS:*').split('\n'):
        if 'VELC' in l: di_('  ', v, l.split('VELC ')[1][:200])
if __name__ == '__main__':
    monta('en', 'hoy'); abre(2); cierra(); di_('PANTALLA', textos()[:14]); cuenta('montada')
    if not caja(): foto('atasco'); di_('CAJAS', [(x['cls'], x['t'][:30], x['b']) for x in dump() if x['c'] or x['cls'] == 'EditText'][:30]); cuenta('atasco'); sys.exit('no llegó al chat')
    for v in ('hoy', 'nueva'):
        instala(v); raiz(); abre(5); time.sleep(5); cierra()
        for paso in (charla, aperturas):
            try: paso(v)
            except Exception as e: di_('FALLO', v, paso.__name__, repr(e)[:300])
            foto(v + paso.__name__); cuenta(v + '-' + paso.__name__)
    for v in ('hoy', 'nueva'): instala(v); aperturas(v)
    instala('perfil'); lanza(); mata(); lanza(); time.sleep(8)
    for e in vel():
        if e['k'] in ('fn', 'larga', 'hueco', 'json', 'resumen'): di_('PERFIL', json.dumps({a: b for a, b in e.items() if a != 't'}, ensure_ascii=False))
    coste('nueva'); cuenta('final')
