# Medir los idiomas

Cómo entiende y conjuga NIDO en español, inglés y portugués, y cómo se repite.

- `medir.ts`: pregunta a un modelo de verdad las frases de
  `src/eval/lang/chatCases.ts` y puntúa las respuestas. `app` prueba primero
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

## Comprobar los verbos

`src/lang/verbsEs.ts`, `verbsPt.ts` y `verbsEn.ts` sacan las formas con reglas y
una lista de irregulares. Se comprobaron una por una el 2026-12-29 contra los
diccionarios morfológicos de LanguageTool 6.8 (solo para comprobar: no van en la
app). Las diferencias que quedan son de la norma, no fallos: «rehíce» y «rehízo»
llevan tilde desde 2010, y en portugués «demos» se escribe sin ella.

`src/lang/verbs.test.ts` guarda la huella de todas las formas. Si cambia, hay que
repetir la comprobación con `synthesize()` del diccionario de cada lengua antes
de aceptar la huella nueva.
