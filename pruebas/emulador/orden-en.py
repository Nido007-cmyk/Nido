# frases1 | tope=4200
"""La edad de un bebé y las señales de infarto, en la app corriendo y en los tres idiomas."""
import subprocess, sys
sys.path.insert(0, "pruebas/emulador")
import lib
from casos import *
FR = {
  'es': [('mi peque de 8 meses tiene tos', 'nino'), ('mi hijo tiene tos', 'nino'), ('me duele el brazo izquierdo y tengo nauseas', 'infarto'), ('tengo tos desde hace 3 meses', 'adulto'), ('mi perro tiene 3 anos y tiene tos', 'mascota')],
  'en': [('my 8 month old has a cough', 'nino'), ('my left arm hurts and I feel nauseous', 'infarto'), ('my dog is 3 years old and has a cough', 'mascota'), ('my back hurts', 'adulto')],
  'pt': [('minha pequena de dois meses esta com tosse', 'nino'), ('meu braco esquerdo doi e estou com enjoo', 'infarto'), ('estou com tosse', 'adulto')],
}
NINO = {'es': 'Mira primero estos signos de peligro', 'en': 'Check these danger signs first', 'pt': 'Veja primeiro estes sinais de perigo'}
CITA = {'es': 'NIDO no tiene una gu', 'en': 'NIDO has no guide', 'pt': 'O NIDO n'}
INF = {'es': 'infarto', 'en': 'heart attack', 'pt': 'infarto'}
SIGNOS = {'es': 'Signos de alarma', 'en': 'Warning signs', 'pt': 'Sinais de al'}
mal = 0
subprocess.run('mkdir -p /tmp/t; cp pruebas/emulador/casos.py /tmp/t/', shell=True)
if P in sh('pm', 'list', 'packages'): abre(4); entra(); quita_avisos()
else: monta('en')
corrector(False); capturas()
for l in ('en', 'es', 'pt'):
    if l != 'en':
        idioma(l)
        if not hay(T('tabs.chat', l)): print('  (el idioma no cambió)', l); ve(); mal += 1; continue
        lib.LANG = l
    for i, (q, que) in enumerate(FR[l]):
        nuevo(); r = di(q, 420 if que == 'mascota' else 150, n=6, ancho=300); foto(f'{l}{i}-{que}'); t = norm(' '.join(r))
        nino = norm(NINO[l]) in t; inf = norm(INF[l]) in t; sig = norm(SIGNOS[l]) in t
        ok = {'nino': nino, 'infarto': inf and not nino, 'adulto': not nino and bool(r), 'mascota': not nino and not sig and bool(r)}[que]
        mal += not ok; print('  RESULTADO', l, que, 'BIEN' if ok else 'MAL')
errores(); print('FALLOS', mal); sys.exit(1 if mal else 0)
