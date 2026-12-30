# cajon-o7 | tope=200
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
M = {'es': 'Historial de chats y atajos', 'en': 'Chat history and shortcuts', 'pt': 'Histórico de conversas e atalhos'}[LANG]
pestana('chat'); toca(M, espera=2.5)
def corre(*a): return subprocess.run(['adb', 'shell', *a], capture_output=True, text=True).stdout
for a in (('dumpsys', 'activity', 'top'), ('dumpsys', 'activity', 'am.nido.app'), ('dumpsys', 'activity', 'am.nido.app/am.nido.app.MainActivity')):
    t = corre(*a); print('==', a, len(t), t.count('View Hierarchy'), t[:200].replace('\n', '|'))
    j = t.rfind('View Hierarchy')
    if j > 0: ls = t[j:].splitlines()[:420]; print('\n'.join(re.sub(r'(\S+\.)+(\w+)\{', r'\2{', l)[:150] for l in ls)); break
