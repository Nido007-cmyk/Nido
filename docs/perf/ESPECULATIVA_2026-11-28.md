# Decodificación especulativa: medida antes de prometer (0.1.127)

Medición hecha el 2026-11-28 para la decisión del dueño sobre la etapa 3:
«solo en aparatos grandes» y medir antes de prometer nada.

## Método

- Motor: llama.cpp b12445, la misma versión que lleva llama.rn
  0.13.0-rc.12, compilado en CPU. Con el ejemplo `llama-speculative-simple`
  (el mismo `common_speculative` de tipo `draft-simple` que usa llama.rn)
  y los parámetros de NIDO: `n_max` 4, `n_min` 0, `p_min` 0,6, borrador en
  CPU. La base es `llama-simple` del mismo árbol (muestreo voraz) con el
  mismo número de hilos.
- Modelos: los ficheros del catálogo firmado, con el sha256 comprobado:
  `qwen2.5-1.5b-instruct-q4km`, `qwen2.5-7b-instruct-q4km` (objetivos) y
  `qwen2.5-0.5b-instruct-q4km` (borrador).
- 6 peticiones de NIDO (pasos de un torniquete, kit de 72 horas, hipotermia,
  mensaje a un vecino, contar del 1 al 30, terremoto en portugués), con la
  plantilla de chat de Qwen, temperatura 0 y 128 tokens.
- Máquina: 2 núcleos x86 (AVX-512) y 2 hilos por modelo. **No es un
  teléfono**: en un ARM de 8 núcleos el reparto entre borrador y objetivo
  es otro.
- Velocidad: tokens generados entre segundos de generación (sin la lectura
  del prompt).

## Resultado

| Pareja | Base | Con borrador | Cambio | Tokens del borrador aceptados |
|---|---|---|---|---|
| Qwen2.5-1.5B + 0.5B | 12,33 tok/s | 10,18 tok/s | **×0,83 (más lenta)** | 93 % |
| Qwen2.5-7B + 0.5B | 2,92 tok/s | 3,31 tok/s | **×1,13** | 78 % |
| 7B + 0.5B sin «contar del 1 al 30» | | | ×1,02 | |

Por petición (×cambio):

| Petición | 1.5B + 0.5B | 7B + 0.5B |
|---|---|---|
| Torniquete (es) | ×0,93 | ×1,00 |
| Kit de 72 horas (en) | ×0,92 | ×0,93 |
| Hipotermia (es) | ×0,71 | ×1,14 |
| Mensaje al vecino (en) | ×0,69 | ×1,05 |
| Contar del 1 al 30 (es) | ×1,14 | ×2,28 |
| Terremoto (pt) | ×0,64 | ×1,03 |

**Texto:** igual en las 6 peticiones con las dos parejas. En dos de
ellas la versión con borrador escribe 2–5 tokens más allá del tope de 128
(comprueba por lotes), y el texto de la base es un prefijo exacto del
suyo.

## Lectura honesta

- Con el 1.5B, el borrador (0.5B) es demasiado grande en proporción (1:3):
  aunque se acepta el 93 %, cada paso cuesta más de lo que ahorra. Salvo
  la lista de números, fue más lenta.
- Con el 7B (1:14) hay ganancia clara en texto muy predecible (contar,
  listas fijas: ×2,28) y casi ninguna en prosa normal (×0,93 a ×1,14).
- En esta máquina no se puede prometer «respuestas más rápidas». El ajuste
  queda apagado por defecto, marcado como experimental y sin esa promesa, y
  la app muestra en Ajustes → Mediciones los tokens del
  borrador que se aceptaron en el aparato de cada uno.
- Una medida previa con node-llama-cpp (`DraftSequenceTokenPredictor`)
  salió ×0,17; se descarta como medida de NIDO porque ese predictor corre el
  borrador en paralelo y, con 2 núcleos, compite con el objetivo. No es el
  algoritmo de llama.rn.

## Pendiente

- Medir en un teléfono de 8 GB o más (ARM, 8 núcleos) con la pareja del 7B.
  La Tab A9+ del dueño (3,4 GB) no lo ofrece.

## Decisión

El dueño eligió «Solo 7B + 0.5B»: la pareja del 1.5B no entra en la
0.1.127 porque medida va más lenta. El ajuste sale apagado por defecto,
experimental y solo en aparatos de 8 GB o más.
