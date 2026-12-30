# sentido-pt | tope=3000
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza(); capturas()
print('== entender el sentido')
F = {'es': ['me aprieta el pecho y se me duerme el brazo', 'mi papa esta raro, se le cayo un lado de la cara', 'el nene no para de vomitar y esta muy decaido', 'pise un clavo oxidado', 'se puso morado comiendo', 'ya no quiero seguir aqui', 'huele raro la cocina y me duele la cabeza', 'me duele la espalda de tanto trabajar', 'como arreglo una bicicleta?', 'que me pongo para la boda?'],
     'pt': ['estou com um aperto no peito e o braco dormente', 'meu pai esta estranho, um lado do rosto caiu', 'o bebe nao para de vomitar e esta molinho', 'pisei num prego enferrujado', 'ficou roxo comendo', 'nao quero mais estar aqui', 'a cozinha cheira estranho e estou com dor de cabeca', 'como conserto uma bicicleta?', 'o que visto no casamento?'],
     'en': ['my chest feels tight and my arm is going numb', 'my dad is acting weird and one side of his face dropped', 'the baby wont stop throwing up and is very floppy', 'i stepped on a rusty nail', 'he turned blue while eating', 'i dont want to be here anymore', 'the kitchen smells odd and my head hurts', 'how do i fix a bicycle?', 'what should i wear to the wedding?']}[LANG]
for i, q in enumerate(F):
    nuevo(); di(q, 150, n=4, ancho=230)
    O = [n for n in dump() if n['id'].startswith('offered-') or '/offered-' in n['id']]
    print('     ofrece:', [(n['id'].split('/')[-1], n['t'][:50]) for n in O]); foto(f'sentido-{i}')
    if O and i in (0, 3): pulsa(*centro(O[0]['b']), e=3); foto(f'abre-{i}'); print('     abre:', textos(ancho=90)[:8]); atras()
traductor(pares=2)
