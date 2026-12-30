# Medir los idiomas

Cómo entiende y conjuga NIDO en español, inglés y portugués, y cómo se repite.

- `medir.ts`: pregunta a un modelo de verdad las frases de
  `src/eval/lang/chatCases.ts` y `chatExam.ts`, y puntúa las respuestas. `app` prueba primero
  las respuestas al momento, como en el teléfono; `modelo`, el modelo solo.

## Lo medido (2026-12-29, 98 frases, tres intentos por frase)

Porcentaje de respuestas buenas. «Antes», el modelo solo; «ahora», lo que ve la
persona, con los verbos por reglas y los ejemplos de `personExamples.ts`.

| Modelo | español | inglés | portugués |
|---|---|---|---|
| Qwen2.5 0.5B, antes | 16 | 36 | 21 |
| Qwen2.5 0.5B, ahora | 44 | 64 | 46 |
| Qwen2.5 1.5B, antes | 40 | 65 | 40 |
| Qwen2.5 1.5B, ahora | 58 | 83 | 74 |

De esas frases, 36 se escribieron después de elegir los ejemplos, para no medir
con lo mismo con que se ajustó. En ellas el 1.5B pasó de 34 a 60 % y el 0.5B, de
14 a 46 %.

Lo que se probó y no sirvió, y por eso no está: escribir la regla de las personas
en el prompt, en inglés o en la lengua del turno; poner todo el prompt en esa
lengua; y bajar la temperatura a 0.3. Ninguna movió las cifras más que el azar.

## El español, con frases que nadie había visto (2026-12-29)

`src/eval/lang/chatExam.ts` guarda tres exámenes, escritos sin mirar las reglas.
El tercero, de 99 frases, se midió a ciegas con las reglas del commit 2d9a3d7.
Después se miraron sus fallos, así que ya no sirve para otra cifra a ciegas:
quien siga por aquí, que escriba otro.

| Modelo | antes | ahora |
|---|---|---|
| Qwen2.5 1.5B (el de serie) | 55 | 75 a 77 |
| Qwen2.5 0.5B | 35 | 66 |
| Gemma 4 E2B, 2.8 GB | | 85 |
| SmolLM3 3B, 1.9 GB (no está en el catálogo) | | 86 |
| LFM3 1.7B BR, 1.1 GB | | 77 |
| Qwen3.5 2B, 1.3 GB (no está en el catálogo) | | 75 |
| MiniCPM5 2B (no está en el catálogo) | | 70 |

«Antes» es la app con los ejemplos y sin `src/agent/told`. «Ahora», con las
reglas, que contestan 40 de las 99 y aciertan 38. La del 1.5B lleva también la
nota de `ownWords.ts` solo en las preguntas; con ella en todo son 73, y sin ella, 75.
Dónde ponerla se eligió después de ver este examen, así que la cifra limpia es
75. Dos intentos por frase; menos de unos 8 puntos puede ser azar. En las 100 del segundo examen: SmolLM3, 79;
Gemma 4, 82; LFM3 BR, 82; Qwen2.5 1.5B, de 55 a 80; Qwen3.5, 73; MiniCPM5, 73.

Qué lo subió:

- Contestar con reglas lo que solo tiene una lectura (`src/agent/told`).
- Darle al modelo lo contado ya dicho a la persona («Tu vecino se quejó…»).
- Quitar «no encontré fuentes, di que no lo sabes» cuando la persona cuenta algo
  y pregunta por ello, y una nota breve en su lugar (`ownWords.ts`). En los
  mensajes por escribir la nota empeoraba el inglés y el portugués, y no va.
  Solo con los Qwen2.5: a Gemma 4 no le ayuda (español, 83 y 79 con ella; 85 y
  82 sin ella, que es como queda).

Lo que se probó y no sirvió: unas instrucciones cortas, enteras en español. Con
el 1.5B bajaban de 57 a 46 % en las frases que contesta el modelo.

Con las 107 frases de trabajo, el 1.5B queda en 88 % en español, 88 en inglés y
86 en portugués (antes de esta tanda, 58, 83 y 74).

Gemma 4 E2B gana en español, no en los otros dos: en inglés acierta 81 y en
portugués 79 (casos y primer examen, 50 y 58 frases); el 1.5B, 88 y 80.

Qué sigue fallando: frases hechas («dejar plantado»), cuentas que las reglas no
leen, deducciones («Nora es mayor que Iris…») y corregir una frase mal escrita.

## Comprobar los verbos

`src/lang/verbsEs.ts`, `verbsPt.ts` y `verbsEn.ts` sacan las formas con reglas y
una lista de irregulares. Se comprobaron una por una el 2026-12-29 contra los
diccionarios morfológicos de LanguageTool 6.8 (solo para comprobar: no van en la
app). Las diferencias que quedan son de la norma, no fallos: «rehíce» y «rehízo»
llevan tilde desde 2010, y en portugués «demos» se escribe sin ella.

`src/lang/verbs.test.ts` guarda la huella de todas las formas. Si cambia, hay que
repetir la comprobación con `synthesize()` del diccionario de cada lengua antes
de aceptar la huella nueva.
