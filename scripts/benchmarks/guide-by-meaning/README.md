# La guía por significado: entrenamiento y examen

Instrumento de `src/routing/guideByMeaning.ts`. Con el vector de lo que
se cuenta, el mismo que la búsqueda ya calcula, dice si es de salud o
emergencia y qué guías de primeros auxilios se le parecen más.

## Examen (2026-12-29)

120 frases que no llevan las palabras de las listas, cuatro por cada una
de las 29 guías y de la opción de crisis, en español, inglés y portugués;
y 80 frases corrientes, muchas con palabras de emergencia («me muero de
ganas de ir a la playa»). Ninguna se usó para entrenar ni para elegir el
umbral.

| | Antes | Modelo multilingüe (e5) | Modelo por defecto (bge) |
| --- | --- | --- | --- |
| Abre u ofrece la guía buena | 5 de 120 | 97 de 120 | 50 de 120 |
| La buena es la primera | 5 de 120 | 72 de 120 | 35 de 120 |
| Ofrece guías sin hacer falta | | 4 de 80 | 1 de 80 |

«Antes» es `answerFromGuide` con el paquete que viaja en la app. Por eso
son sugerencias y no una respuesta: la primera falla demasiado para
enseñarla sola. Cuando lo que más se parece es la opción de crisis, sale
el texto fijo de crisis: en el examen reconoció 1 de 4 frases nuevas y no
saltó en ninguna que no lo fuera.

Las frases son inventadas. No hay medida en un teléfono: el motor aquí es
llama.cpp en CPU, y la app comprueba la paridad antes de usar los pesos
(`src/services/semanticDanger.ts`).

## Correr

Carpeta `W` con `e5.gguf` y `bge.gguf` (los del catálogo, huella
comprobada), `numpy` y `llama-cpp-python` 0.3.16:

    python embed.py W
    python train.py W          # solo el examen
    python train.py W salida   # y escribe los pesos y la muestra de las pruebas

Si se cambia un modelo de búsqueda del catálogo hay que volver a entrenar.
