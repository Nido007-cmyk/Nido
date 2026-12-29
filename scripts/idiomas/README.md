# Medir los idiomas

Cómo entiende y conjuga NIDO en español, inglés y portugués, y cómo se repite.

- `medir.ts`: pregunta a un modelo de verdad las frases de
  `src/eval/lang/chatCases.ts` y puntúa las respuestas. `app` prueba primero
  las respuestas al momento, como en el teléfono; `modelo`, el modelo solo.

## Comprobar los verbos

`src/lang/verbsEs.ts`, `verbsPt.ts` y `verbsEn.ts` sacan las formas con reglas y
una lista de irregulares. Se comprobaron una por una el 2026-12-29 contra los
diccionarios morfológicos de LanguageTool 6.8 (solo para comprobar: no van en la
app). Las diferencias que quedan son de la norma, no fallos: «rehíce» y «rehízo»
llevan tilde desde 2010, y en portugués «demos» se escribe sin ella.

`src/lang/verbs.test.ts` guarda la huella de todas las formas. Si cambia, hay que
repetir la comprobación con `synthesize()` del diccionario de cada lengua antes
de aceptar la huella nueva.
