# Prepararse mientras se escribe: medida de antes y después

Medición hecha el 2026-12-29 sobre `main` 9488214c. Pregunta del dueño: que
la app responda lo más rápido posible sin perder calidad ni seguridad.

## Dónde se iba el tiempo

En una Galaxy Tab A9+ (Snapdragon 695, 3,3 GiB) con Qwen2.5-1.5B, un turno
tardaba 18,8 s hasta la primera palabra, y 18,4 s eran el modelo leyendo 289
símbolos nuevos a 15,7 por segundo. En el primer turno tras cargar se leían
además unos 413 que no dependen de la pregunta. Y todo empezaba al tocar
«enviar»: cargar el modelo, leer sus instrucciones y releer la conversación.

## Qué cambia

1. **Se prepara mientras se escribe** (`src/ui/chat/prewarm.ts`,
   `LlamaEngine.primeTurn`). Con la primera pausa al teclear, NIDO carga el
   modelo que va a contestar y lee lo que irá delante de la pregunta, en trozos
   de unas décimas de segundo. Al enviar queda por leer la pregunta y sus
   fuentes. No lo hace con una emergencia, una pregunta de salud, un saludo o
   una orden (se contestan sin modelo), ni con batería baja, ahorro o calor.
2. **Un modelo, no dos.** Con dos modelos instalados, el envío cargaba el
   elegido en Ajustes y acto seguido el del plan. Ahora carga el del plan.
3. **La pregunta llega una vez.** Entraba como conversación previa y otra vez
   como pregunta.
4. **La conversación no se relee entera en cada turno.** La ventana de mensajes
   avanza de cuatro en cuatro, nunca con menos de los seis de antes, y el
   resumen de lo antiguo se hace la mitad de veces.
5. **Lo fijo se guarda en disco también en el chat**, y pasar de charlar a una
   orden trae el catálogo de herramientas en vez de releerlo. Solo texto de la
   app: con el estilo escrito por la persona no se guarda nada.
6. **Una medida para elegir los núcleos** (Ajustes, Modelos): prueba dos,
   cuatro y seis en ese teléfono y se queda con lo que contesta antes.
7. **La app abre antes** (`metro.config.js`, `src/eager.ts`). Cada módulo se
   ejecuta cuando se usa por primera vez. Los que hacen algo con solo
   importarse, como la comprobación de que no falta la llave de las bases,
   siguen yendo primero, y una prueba vigila que ninguno se quede fuera.
8. **Entender cada mensaje cuesta menos** (`src/utils/cachedRe.ts`). Hermes no
   guarda las expresiones hechas con `new RegExp`: cada mensaje compilaba unas
   45 para saber si era una orden. Mismos patrones, una sola vez.

## Método

llama.cpp de llama.rn 0.13.0-rc.12, sin tocar, en un ARM de 64 bits de 4
núcleos (el servidor de GitHub, **no es un teléfono**), con los modelos del
catálogo y su sha256 comprobado, trozos de 128, memoria q8 y muestreo voraz.
Los textos los arman las funciones de la app, los de antes y los de después.
Los símbolos valen igual en cualquier aparato; los segundos, no.

## Lo que queda por leer al enviar (Qwen2.5-1.5B)

| Turno | Antes | Después |
|---|---|---|
| Charla, primero (sin fuentes) | 283 símbolos, 2,5 s | 46, 0,5 s |
| Charla, siguientes | 107 y 112, 1,1 s | 37 y 44, 0,4 s |
| Pregunta sin fuentes, primera | 344, 3,1 s | 42, 0,4 s |
| Pregunta con cuatro fuentes largas, primera | 1.945, 25,6 s | 1.622, 22,6 s |
| Pregunta con fuentes, siguientes | 1.422 a 1.846 | 1.302 a 1.830 |
| Una orden tras charlar (catálogo de herramientas) | 1.436, 16,9 s | 117, 1,8 s |

Donde mandan las fuentes se gana poco: hay que leerlas, y no se saben hasta
tener la pregunta.

## Calidad

- **Examen de 60 preguntas** (es, en, pt) sobre datos inventados, que solo se
  aciertan leyendo la fuente, tras una, tres o cinco preguntas:

| Modelo | Antes | Después, leído de una vez | Después, por adelantado |
|---|---|---|---|
| Qwen2.5-1.5B | 59 | 58 | 58 |
| Qwen2.5-0.5B | 50 | 53 | 53 |

  Leer por adelantado acierta lo mismo que leer de una vez. Entre antes y
  después la diferencia es de una y tres preguntas: no es prueba de mejora ni
  de pérdida.
- **El texto puede variar en alguna palabra.** Partir la lectura cambia el
  redondeo. De 18 respuestas, 3 salieron idénticas a leerlo todo de una vez; con
  la lectura partida una sola vez, que es lo que ya pasaba al seguir una
  conversación, 5. La diferencia en lo que el modelo cree probable es igual de
  pequeña en los dos casos (KL 0,009 y 0,008).
- **Seguridad.** No se toca ninguna guarda ni su orden: el envío pasa por las
  mismas puertas, y el suelo de puertas da lo mismo que antes.

## Lo que se probó y no se cambió

- Trozos de 32, 128 y 256: la lectura va igual (103 a 107 por segundo).
- Una sola conversación en el motor en vez de ocho: ahorra 9 MB de unos 1.260.
