# El arte de la mascota

NIDO y su guardarropa se modelan y se pintan con estos scripts, sin ningún
fichero de Blender ni recurso de terceros. Así cualquiera puede repetirlos,
cambiar un color o añadir una prenda.

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install bpy numpy pillow

# 1. Las piezas sueltas, cada una en su PNG de 720 px. Sin tarjeta gráfica tarda
#    más o menos una hora; si se corta, sigue por donde iba.
python scripts/mascot3d/piezas.py /tmp/piezas --px 720 --muestras 24
#    Solo algunas: --solo hat-,eyes-amber

# 2. Recortadas y listas para la app (necesita Node, porque lee los conjuntos
#    y las caras de src/mascot/look.ts).
python scripts/mascot3d/empaqueta.py /tmp/piezas
```

| Fichero | Qué hace |
|---|---|
| `modelo.py` | El cuerpo, las hojas y la escena |
| `premium.py` | El acabado: hilo torcido, lana, fieltro con pelusa, hojas y la luz |
| `capas.py` | Los brotes y los gorros de seta y de bellota |
| `manos.py` | Las manos |
| `ropa.py` | Las prendas, las mangas, las manos y la luz cosida |
| `mundo.py` | Sombreros, objetos, lentes y bufandita |
| `cara.py` | Ojos (vidrio, pupila y brillos por separado), párpados, cejas y bocas |
| `piezas.py` | Pinta cada pieza con el mismo encuadre, recortada por lo que la tapa |
| `empaqueta.py` | Peina la pelusa, comprueba las caras, recorta y escribe `assets/mascot` y `src/ui/mascot/*.generated.ts` |

Los brazos se pintan en seis posturas: caídos, delante (para sujetar algo con
las dos manos), arriba y tres más entre el brazo caído y el brazo en alto. Al
saludar, la app las enseña una tras otra (`src/ui/mascot/armSteps.ts`). Las que
levantan el brazo salen con el hombro entero, porque van por detrás del cuerpo.
Para pintar solo unas posturas: `--posturas lift1,lift2,lift3,up`.

`empaqueta.py` se niega a terminar si algún sombrero tapa los ojos o las cejas
de alguna cara, si una prenda tapa la boca o si algo se saldría del NIDO
pequeño.

Para añadir una prenda o un sombrero: se modela en `ropa.py` o `mundo.py`, se
apunta en la lista de `piezas.py` y en `src/mascot/look.ts`, y se le pone nombre
en los tres idiomas (`mascot.options`). `src/mascot/look.test.ts` avisa si falta
algo.
