> **Idioma:** [English](README.md) · Español

<p align="center">
  <img src="assets/mascot-nido.png" alt="Mascota de NIDO" width="120">
</p>

<h1 align="center">NIDO</h1>

<p align="center"><b>Tu agente, tu mundo.</b><br>
Un asistente de IA privado que funciona por completo en tu teléfono Android.</p>

<p align="center">
  <a href="https://github.com/Nido007-cmyk/Nido/releases/tag/v0.1.166-alpha"><img alt="Versión: 0.1.166-alpha" src="https://img.shields.io/badge/versi%C3%B3n-0.1.166--alpha-3A563F"></a>
  <a href="https://github.com/Nido007-cmyk/Nido/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Nido007-cmyk/Nido/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Licencia: MIT" src="https://img.shields.io/badge/licencia-MIT-green"></a>
  <img alt="Plataforma: Android" src="https://img.shields.io/badge/plataforma-Android-3A563F">
</p>

<p align="center">
  <img src="docs/visual/app-es.png" alt="Cuatro pantallas de NIDO: el inicio con su mascota, Emergencia con el botón de llamar y seis guías, una guía tal como está escrita y el guardarropa de la mascota" width="820">
</p>
<p align="center"><sub>Pantallas de la versión 0.1.158 en un Android emulado, a tamaño de teléfono.</sub></p>

## Qué es NIDO

NIDO es un asistente personal que piensa en tu teléfono, no en el servidor
de otra persona. El modelo de lenguaje, tu memoria y tus documentos se quedan
en el dispositivo, cifrados. No hay cuentas, ni nube, ni analíticas.

**El modelo es para conversar. La ayuda no.**

> **Software en alfa.** NIDO es una alfa temprana para pruebas y comentarios.
> No ha pasado una auditoría de seguridad independiente. Todavía no confíes
> en él para secretos importantes. Consulta las
> [limitaciones conocidas](docs/ALPHA_RELEASE_NOTES.md#known-limitations).

## Apoya a NIDO

NIDO es gratis, y seguirá siéndolo. Lo construye una sola persona y lo
paga todo ella: los aparatos de prueba, el cómputo que construye cada
mapa sin conexión, las cuentas. Si NIDO te sirve, hay tres formas de
ayudar a que siga.

1. **Revisa un idioma.** NIDO habla varios idiomas y en algunos se
   equivoca. Si uno de ellos es tu lengua materna, los issues de idiomas
   de este repo están abiertos para revisores.
2. **Pruébalo y reporta lo que falle.** Cada reporte se lee, y la mayoría
   de los arreglos de las últimas versiones empezaron con uno.
3. **Aporta, si puedes.** Unos pocos dólares al mes cubren la
   construcción de mapas, los aparatos de prueba y la CI. Los detalles y
   las opciones están en la
   [página de apoyo](https://salvorapacks.com/apoyar-a-nido.html). Donar no
   desbloquea nada, y las donaciones no son deducibles de impuestos. La
   app es la misma de cualquier forma.

## Qué hace hoy

- **Conversa sin conexión** con un modelo de lenguaje pequeño que corre en
  el teléfono (llama.cpp mediante `llama.rn`).
- **Usa el teléfono entero, cuando el teléfono lo tiene**: en aparatos con
  un chip gráfico potente el modelo corre en la GPU, con las capas
  presupuestadas desde la memoria real del aparato, y los teléfonos cuyo
  NPU Hexagon puede acelerar los formatos del catálogo que lo declaran
  ganan una opción de NPU experimental, apagada por defecto. En cualquier
  otro teléfono no cambia nada ni se intenta nada más.
- **Recuerda por ti**: datos, notas y recordatorios, guardados en una base
  cifrada con SQLCipher. La clave vive en el Keystore de Android. Los
  cumpleaños que le cuentas tienen recordatorio cada año. Si lo activas,
  recibes un resumen diario a las 8:00 (viene apagado). Puedes preguntar en
  español, inglés o portugués por algo que guardaste en otra de las tres, y
  «olvida mi color favorito» borra ese recuerdo después de que lo confirmes.
  Si le dices lo contrario de algo que recuerda, gana lo último que dijiste
  (0.1.128). «Mi memoria» lo enseña todo («Ver más») y de dónde viene cada
  dato. Ajustes › Respaldo › «Exportar memoria» la guarda en un archivo JSON
  cifrado con age con una clave que se muestra una sola vez, y que la
  herramienta oficial age abre en cualquier computadora; «Importar memoria»
  la vuelve a traer (0.1.136, [cómo funciona](docs/es/MEMORY_EXPORT.md)).
  También es el camino de tu memoria entre el teléfono y NIDO PC: un
  respaldo completo solo se restaura en la plataforma que lo hizo.
- **Actúa cuando se lo pides**: recordatorios (una vez, o cada día, semana,
  mes o año, con «posponer» y «hecho» en el aviso), cuentas atrás, notas,
  listas, eventos de calendario y abrir enlaces. NIDO pide tu confirmación
  antes de mandar, guardar o borrar algo fuera de la app. En cuanto se
  lo pides también abre una aplicación instalada, la cámara, las alarmas del
  reloj o una pantalla de Ajustes, pone una alarma en el reloj y maneja la
  linterna, el volumen y la música; eso se puede apagar. Y te dice la batería,
  el espacio libre y el modelo del teléfono, que no cambia nada y funciona
  siempre (0.1.157). El texto que pegas o compartes desde otra app nunca se
  toma como una orden, y si un mensaje trae más de una petición, NIDO muestra
  la orden como un botón y espera a que lo toques.
- **Contesta al momento lo de todos los días**, sin el modelo de lenguaje, en
  español, inglés y portugués (0.1.157): la hora en otra ciudad, fechas y
  festivos, el amanecer, el anochecer y la luna, cuentas y porcentajes,
  unidades, capitales y países, frases de viaje en seis idiomas, y dónde
  estás, qué tienes cerca y cómo llegar con un mapa descargado. Lo que
  necesita internet, como el tiempo o las noticias, lo dice en vez de
  inventarlo.
- **Responde con tus documentos**: importa archivos `.txt`, `.md`, `.csv`,
  `.json` o `.pdf`, y también imágenes y PDF escaneados, cuyo texto NIDO
  lee en el propio teléfono en español, inglés o portugués, y NIDO los
  indexa en el teléfono.
- **Sabe cosas sin internet**: una base de conocimiento integrada y un
  paquete opcional de Wikipedia (unos 50.000 artículos) y nueve paquetes
  de guías escritos por NIDO (Esencial, NIDO Local (emergencias por país), Niños y
  bebés, Crisis y salud mental, Vivir sin servicios, Hogar seguro,
  Desastres, Campo y animales, Carretera y viaje), con números de
  emergencia verificados de 69 países. Los nueve van dentro de la app desde
  la 0.1.157. Con la búsqueda
  multilingüe activada puedes preguntar en español, portugués o inglés, y las
  respuestas muestran los artículos de donde salen, con una línea que cuenta
  qué frases salen de ellos y cuáles del modelo sin fuente; si nada de la base
  encaja de verdad, no se muestra ninguna fuente.
- **Borrador para Qwen2.5-7B, experimental** (0.1.127): en teléfonos de
  8 GB o más puedes encender Ajustes → Modelos de IA → «Borrador para
  Qwen2.5-7B»: Qwen2.5-0.5B propone tokens y Qwen2.5-7B los comprueba de una
  vez, así que la calidad no cambia. Apagado por defecto y sin promesa de
  velocidad: medido en un ordenador fue ×1,13 en total, ×2,28 en listas de
  números y casi ×1 en prosa normal (docs/perf/ESPECULATIVA_2026-11-28.md).
- **Preguntar sobre una foto, en el teléfono** (0.1.126): toca «+» en el
  chat, elige una foto y pregunta. En teléfonos pequeños con LFM2-VL-450M
  (unos 323 MB; español e inglés), y con la parte de visión del Gemma 4
  E4B donde Gemma 4 cabe (los tres idiomas). La foto se borra al
  contestar; en la conversación solo queda tu pregunta.
- **Dictado con Whisper, en el teléfono** (0.1.125): descarga el modelo de
  voz Whisper (unos 148 MB, español, inglés y portugués) en Ajustes → Voz y
  el dictado funciona en cualquier teléfono sin internet, incluso sin el
  reconocedor de Android; el audio se borra en cuanto sale el texto. Si
  Whisper no cabe en la memoria de ese momento o falla, sigue el
  reconocedor de Android del teléfono.
- **Emergencia a un toque, respuestas que se escuchan y se comprueban**
  (0.1.117): un botón SOS arriba del chat abre la pestaña Emergencia, cuya
  cabecera roja pone primero el número de emergencias principal; cada
  respuesta tiene un botón Escuchar que la lee en voz alta con la voz del
  propio teléfono, sin internet; y cuando todas las frases de una respuesta
  tienen respaldo en sus fuentes, una franja «Comprobada con las fuentes» lo
  dice (en ámbar si se quitaron frases sin respaldo). Las fuentes salen en
  una fila de tarjetas que se abren. La franja y las tarjetas de fuentes solo
  se ven mientras esa conversación sigue abierta; al reabrirla más tarde, lo
  que queda es la línea que dice de dónde salió cada frase.
- **Útil mientras esperas** (0.1.143): mientras el modelo se
  descarga, la configuración te lleva a la pestaña Emergencia y a
  la biblioteca de guías, que ya funcionan sin ningún modelo. La
  comprobación de red vive ahora en Ajustes → Diagnóstico y
  avanzado.
- **Catálogo más claro, respuestas más limpias** (0.1.143): cada
  modelo se describe con palabras sencillas en español, inglés y
  portugués; Phi-3.5-mini se retira para las instalaciones nuevas
  (si tu teléfono lo tiene, sigue funcionando, y si dejó una
  descarga a medias o un archivo viejo, su tarjeta vuelve a
  aparecer para que puedas terminarla o borrarla); un marcador de
  fuente repetido en una respuesta se muestra una sola vez; y el
  portugués escrito con sus letras propias (ç, õ) se reconoce con
  exactitud, para que palabras como «tomatoes» o «Macao» ya no
  manden una búsqueda al idioma equivocado.
- **El código, tal cual; un solo nombre para los mensajes** (0.1.144):
  el código que cita una respuesta conserva sus índices, su sangría y
  sus espacios; el aviso fijo de Mensajes NIDO dice «Mensajes NIDO» en
  tu idioma (decía «NIDO P2P activo», solo en español).
- **Sin contactos fantasma por Wi-Fi, emparejar más estricto**
  (0.1.145): un contacto que sale de la Wi-Fi local sin cerrar la
  conexión deja de aparecer conectado en unos tres minutos;
  emparejar ya no acepta una copia de tu propio QR, una elección
  desconocida ni un nombre de contacto que habría que recortar.
- **Curas de la auditoría, cada una con su comprobación** (0.1.147): un
  número ambiguo como «1.000» recibe una pregunta en vez de una
  suposición; la pestaña de Emergencia conserva los números comprobados
  de 8 países aunque falle su paquete; un respaldo dañado se rechaza
  antes de tocar nada, y una restauración que no pasa su comprobación se
  deshace con un toque; las conversaciones largas abren con sus últimos
  mensajes; una descarga que Android corta a medias se reanuda; todos los
  controles que tocas miden 48, comprobado en todas las pantallas.
- **Una voz natural para leer, en el teléfono** (0.1.150): la lectura
  en voz alta puede usar Kokoro, una voz neuronal que funciona en el
  teléfono (unos 177 MB, más medio mega por voz: español, inglés y
  portugués de Brasil), que se descarga una vez en Ajustes › Voz. El
  texto no sale del teléfono. Si Kokoro no cabe en la memoria en ese
  momento o falla, lee la voz del sistema, desde donde Kokoro se quedó.
- **Modo conversación** (0.1.150): toca el botón redondo de la caja de
  escribir vacía y habla con NIDO sin tocar la pantalla. Escucha, para cuando terminas de
  hablar, contesta en voz alta y vuelve a escuchar, nunca mientras
  habla. Termina si tocas Terminar, dices «terminar», te quedas callado
  dos veces, sales del chat o de la app, o una respuesta necesita un
  toque.
- **Mapa y brújula, sin red** (0.1.150): una pantalla con tu posición
  según el GPS del teléfono (solo satélites), su precisión y altitud, y
  una brújula con el norte verdadero; la posición vive en memoria y
  nada la envía, guarda ni registra por su cuenta. El primer mapa
  descargable es Tucson, Arizona (datos de OpenStreetMap, dibujado por NIDO, unos
  266 MB), comprobado contra el catálogo firmado antes de abrirse.
  Funciona con TalkBack.
- **Gemma 4 E2B** (0.1.150): el modelo pequeño de Google para el
  teléfono, para teléfonos medianos (6 GB de RAM o más), unos 2,8 GB.
- **Un mapa sin red completo** (0.1.151): nombres de calles, escudos
  de carretera, flechas de sentido único y zonas de color; puntos de
  ayuda con su símbolo y su nombre, y una leyenda; lugares cerca;
  búsqueda por nombre o por tipo, o manteniendo pulsado un punto; rutas
  a pie o en coche por las calles, con indicaciones paso a paso,
  recálculo y pasos en voz alta si quieres. Todo se calcula en el
  teléfono: nada envía por su cuenta tu posición, el destino ni la
  ruta, ni los guarda. Sin información de tráfico.
- **Las descargas siguen aunque cambies de app** (0.1.151): un aviso
  «Descargando en NIDO» mientras baja un modelo, un paquete o un mapa.
- **Leer en voz alta en el idioma del texto** (0.1.151), y NIDO dice
  por qué cuando lee la voz del sistema en vez de la voz NIDO.
- **Una ayuda en crisis que entiende más formas de decirlo** (0.1.152):
  en español, inglés y portugués, también cuando se anuncia una
  decisión, se nombra un método, se escribe como en el chat o la
  preocupación es por otra persona; y menos falsas alarmas con dichos
  de todos los días. Comprobada con una lista de más de 13.000 frases en
  cada cambio. Además, descargas más seguras de los modelos grandes y
  restauraciones más seguras.
- **La enciclopedia completa de Cuba, para descargar** (0.1.162): el texto
  completo de 23.149 artículos de la Wikipedia en español sobre Cuba
  (no solo las introducciones) entra en el catálogo de Ajustes, en dos
  variantes, una de ellas para la búsqueda multilingüe; unos 356 MB
  cada una, por completo sin conexión.
- **Las guías en español hablan siempre igual, y las dependencias están
  al día en seguridad** (0.1.166): 17 frases que seguían en vosotros
  ahora van en tú y en ustedes; `npm audit` pasa de 38 avisos a ninguno.
- **NIDO te dice si hay una versión más nueva, y EcuRed encuentra el
  artículo que buscas** (0.1.165): «Buscar versión nueva», en Ajustes,
  pregunta solo cuando lo tocas; y una pregunta sobre una persona o un
  lugar llega mucho más a su propio artículo.
- **22 mapas de Cuba, y NIDO lee mejor tus papeles** (0.1.164):
  mapas sin conexión de Guanahacabibes a Guantánamo con calles, rutas y
  puntos de ayuda, de 11 a 340 MB cada uno; el hospital más cercano se
  busca también en los demás mapas del teléfono; y un lector nuevo de
  fotos y escaneados acierta muchas más palabras. EcuRed, la
  enciclopedia cubana, entra también en el catálogo: las introducciones
  de 280.299 artículos en español (CC BY-NC-SA 3.0), unos 326 MB.
- **Recordatorios y dosis más exactos, y más ayuda en una urgencia**
  (0.1.163): «dos días antes del 14 de febrero» avisa el 12, dos dosis
  distintas son dos avisos, y NIDO reconoce más formas de pedir ayuda.
- **Un traductor en el teléfono, respuestas más rápidas y Cuba dentro** (0.1.161):
  dos personas pueden hablar cara a cara con un solo teléfono, cada
  una en su idioma, con un modelo opcional que solo traduce; el chat
  empieza a contestar mucho antes; un olor raro en casa con dolor de
  cabeza ahora avisa de gas y monóxido, y ponerse morado comiendo
  abre la guía de atragantamiento; y las guías que vienen dentro de
  la app incluyen Cuba, con más Cuba en el catálogo.
- **Tu idioma, y los detalles** (0.1.160): si escribes en español o en
  portugués, NIDO le pide al modelo que conteste en tu idioma, también
  en las peticiones creativas, y un mensaje de cumpleaños se escribe en
  vez de buscarse. «Dime qué recordatorios tengo» los enseña, una
  pregunta con respuesta escrita sigue siendo al momento aunque pidas
  dos frases, y NIDO ya no se cierra en una respuesta larga. Se revisó
  cada pantalla en los tres idiomas: nombres de verdad para las
  habilidades del agente, un solo nombre para cada cosa, guías contadas
  por idioma y etiquetas escritas igual. Nuevo en el catálogo: LFM3 1.7B
  para portugués de Brasil.
- **Más ayuda en una crisis, y respuestas a tu medida** (0.1.159): más
  maneras de decir una crisis, una sobredosis o un signo de alarma llegan
  al texto fijo y a su guía, en los tres idiomas, y un perro o un gato
  enfermo ya no se trata como una persona. Parar una respuesta tarda más
  o menos la mitad, puedes elegir cuánta creatividad llevan las
  respuestas del chat y «Abrir la guía completa» sigue al reabrir un
  chat. La voz lee bien cifras, signos y unidades médicas; los
  recordatorios leen bien las fechas; el mapa encuentra el zoo antes que
  una cafetería con su nombre, y el chat te dice hacia dónde queda el
  norte. También puedes esconder la mascota.
- **Una mascota que puedes vestir, y una app más sencilla** (0.1.158):
  NIDO es ahora un personaje en 3D que respira, mira a su alrededor,
  saluda y se queda dormido, y tú eliges su ropa, su sombrero, su cara,
  sus colores y lo que lleva en la mano. El inicio cabe en una pantalla, y
  para escribir basta una línea, con todo lo demás en su «+». Emergencia
  empieza por llamar y por lo que está pasando; la Biblioteca, por las
  guías, por tema y con buscador. El mapa de San Diego llega ahora hasta
  Tijuana y Tecate, en un solo mapa.
- **Recordatorios que suenan, y un primer día sin tropiezos** (0.1.157):
  los recordatorios no sonaban a su hora desde la 0.1.99; ahora sí, con
  NIDO cerrado y después de reiniciar el teléfono. Las guías de primeros
  auxilios que trae la app vuelven a instalarse, se empieza en minutos y
  no en horas, el dictado escucha en el idioma de NIDO, y lo que escribes
  ya no llega al registro del sistema de Android. El código de
  emparejamiento hace poscuántica también la primera conexión.
- **Emergencia al primer toque, y un dictado que se puede cortar** (0.1.157):
  los botones de Emergencia contestan en tu idioma con un solo toque, y
  los primeros auxilios encuentran su guía (de 1.261 preguntas en tres
  idiomas, 136 se quedaban sin ninguna y ahora son 2). Una fuga de gas y
  una descarga eléctrica tienen su propia respuesta, escrita a partir de
  fuentes oficiales. El dictado acierta más palabras en los tres idiomas
  con el mismo modelo, dice qué está haciendo y se puede cortar, y hay un
  modelo más grande y más certero para descargar si el teléfono tiene
  6 GB de memoria. Un recordatorio se puede posponer desde su aviso, y
  todo lo que NIDO pregunta sale en el mismo diálogo, con un botón que
  dice qué va a pasar.
- **Se acabó el congelarse con los mapas, y un punto para encontrarse**
  (0.1.156): la 0.1.155 podía quedarse congelada varios minutos al
  agregar un mapa. Comprobar un fichero grande y calcular una ruta
  corren ahora en código nativo, fuera del hilo que mueve la pantalla, y
  el mapa y el chat solo repintan lo que cambia. Para ir a un sitio se
  empieza por «¿A dónde quieres ir?», se puede ver una ruta sin estar
  allí, y se le puede mandar a un contacto un punto del mapa, o dónde
  estás en ese momento, para encontrarse.
- **Un ataque al propio NIDO, y lo que encontró, arreglado** (0.1.155):
  límites que un contacto emparejado podía saltarse, un bloqueo que
  no cerraba todas las puertas y textos que congelaban la app. Cada
  conexión comprueba ahora un secreto que dejó la anterior: romper
  las firmas de hoy no bastaría para hacerse pasar por un contacto
  con el que ya hablaste. Además, mapa de San Diego, una vista de
  navegación nueva y mapas que pasan de teléfono a teléfono sin
  internet.
- **Cuatro arreglos de choques y un endurecimiento de seguridad**
  (0.1.154): borrar un modelo libera el espacio que su descarga
  tenía reservado, la comprobación de un modelo ya no puede
  resucitar uno borrado, un cambio de clave cortado a mitad vuelve
  a la clave vieja al momento, y la limpieza del arranque no toca
  un dictado en curso.
- **El resto de la auditoría del 19 de diciembre, arreglado** (0.1.153):
  descargas que conservan lo que ya bajaron, un mapa más estable,
  respaldos y cambios de clave más seguros, recordatorios que mantienen
  su hora, una respuesta en dos idiomas leída en cada uno, y una ayuda
  en crisis que conoce más formas de las palabras.
- **Auditoría de lo que hace cada función** (0.1.149): «tengo una
  emergencia» da el texto seguro fijo con el número de tu región; las
  tareas programadas vencidas se ejecutan y «Parar» las corta; un
  recordatorio diario mantiene su hora con el cambio de horario; leer
  en voz alta lee la respuesta entera; llegan los packs compartidos de
  más de 150 KB; la lista de revocados va cifrada y se borran las
  copias del selector; el tamaño de letra que eliges llega a todas las
  pantallas y el lector de pantalla avisa cuando la respuesta está
  lista; los textos de Wi-Fi, Bluetooth y negociaciones salen
  traducidos; un respaldo de NIDO para PC se nombra como tal.
- **Auditoría de toda la interfaz, pantalla por pantalla** (0.1.149):
  los botones bajo una respuesta bajan de línea en vez de echar
  Copiar fuera de la pantalla; los avisos del chat (investigación
  profunda, respuestas detenidas o cortadas, privacidad) envuelven en
  vez de cortarse; la nota de compatibilidad del catálogo, el botón
  Contraproponer, las pestañas de Memoria, los segmentos de Biblioteca
  y la etiqueta de Emergencia caben en un teléfono con letra grande;
  Telemetría, Evaluación y los permisos del agente dicen las cosas con
  palabras de tu idioma en vez de nombres internos.
- **Curas cazadas en una tableta real** (0.1.148): un contacto
  emparejado en mensajes NIDO ya no se dibuja en una columna de una
  letra; la línea de progreso de las descargas en las tarjetas del
  catálogo se ajusta en vez de encimarse y salirse por el borde; las
  tarjetas del catálogo nombran su tipo (voz, visión, proyector) en
  los tres idiomas; la fila de metadatos de las tarjetas se ajusta
  en vez de cortarse.
- **Un aspecto nuevo, común con NIDO para PC** (0.1.146): todas las
  pantallas usan los mismos colores, letras y controles; el tema «Como
  el sistema» sigue al modo claro u oscuro del teléfono (es el tema de
  una instalación nueva); los emojis de la interfaz son iconos de NIDO;
  la letra más pequeña es de 12 puntos y los controles que tocas miden
  al menos 48.
- **Añade packs firmados desde un archivo** (0.1.80): Ajustes → Base de
  conocimiento → «Añadir un pack desde un archivo» añade un paquete de
  conocimiento que tengas como archivo, por ejemplo uno publicado por
  SALVORA PACKS. Antes de copiar nada, la app comprueba su firma Ed25519
  contra las llaves que lleva dentro (solo la de NIDO y la de SALVORA
  PACKS, ninguna de terceros), coteja la huella del archivo con su
  manifiesto firmado y rechaza cualquier pack que no pase. Cada pack
  añadido muestra quién lo firmó y se puede eliminar desde la misma
  pantalla.
- **Lee las guías como documentos** (0.1.81): la biblioteca de guías
  abre cualquier guía de los packs instalados en el dispositivo y la
  muestra entera, de principio a fin, como un documento. Leer no carga
  el modelo de lenguaje, así que funciona incluso en un teléfono que
  aún no ha descargado ningún modelo, y nunca usa la red. Una guía muy
  larga se muestra acortada, con un aviso que lo dice; la guía sigue
  guardada entera en su pack.
- **Vuelve a cargar sus modelos en aparatos con poca RAM** (0.1.82):
  la comprobación que corre antes de cargar un modelo cobraba a cada
  modelo unos 0,29 GB por unos resultados que el motor solo produce
  para una posición, así que en una tableta de unos 3,3 GB de RAM
  ningún modelo pasaba la comprobación, liberaras la memoria que
  liberaras. El cobro está corregido; la comprobación sigue
  negándose cuando la memoria escasea de verdad, por ejemplo con
  otras apps abiertas.
- **Más ligero en memoria: los modelos cargan de uno en uno y solo
  cuando hacen falta** (0.1.83): el modelo de chat y el de búsqueda
  arrancaban a la vez, cada uno comprobando la misma memoria libre
  como si estuviera solo; ahora arrancan uno tras otro, y si una
  carga se rechaza queda registrada con las cifras que vio la
  comprobación. Al abrir la app carga solo el modelo de búsqueda,
  así que las guías y la búsqueda funcionan desde el principio; el
  modelo de chat carga la primera vez que envías un mensaje y se
  descarga a los tres minutos sin actividad de chat. En aparatos
  pequeños los modelos también nacen con un lote menor (y el modelo
  Qwen3 con un contexto menor), la batería baja, el ahorro de
  energía o el aparato caliente bajan los hilos, y cuando Android
  avisa de presión crítica de memoria los modelos se descargan en
  vez de esperar a que el sistema cierre la app.
- **La comprobación de memoria cobra lo que la carga cuesta de
  verdad, y los rechazos se pueden leer en la app** (0.1.84):
  cambiar de modelo ya no cuenta la memoria del modelo saliente
  como ocupada en el lado de la comprobación que decide; la caché
  de contexto y el búfer de cómputo se cobran con la precisión y
  el tamaño de lote que la carga va a usar de verdad; y en
  aparatos con 4 GB de memoria o menos la comprobación prueba un
  contexto corto, por debajo del suelo habitual, antes de
  negarse. La pantalla Telemetría de ejecución lista ahora cada
  carga rechazada con las cifras que vio la comprobación, y el
  registro viaja en sus exportaciones JSON y CSV.
- **El peldaño de emergencia de la comprobación de memoria usa
  la memoria que está libre de verdad, y descargar con orden ya
  no cuenta como choque** (0.1.85): en aparatos con 4 GB de
  memoria o menos, el contexto corto de último recurso se cobra
  contra la memoria libre que Android reporta en ese momento,
  sin la marca de agua ni el margen que restan los peldaños
  normales; descargar un modelo con orden (inactividad, presión
  del sistema, cambio de modelo) ya no degrada el guardián de
  choques como si la app hubiera fallado; y un rechazo juzgado
  sin la lectura de memoria en vivo ahora lo dice en su
  registro de telemetría. Todos los peldaños normales conservan
  la cuenta estricta, y la reserva del sistema de 2 GB no
  cambia.
- **Las guías de un pack importado y verificado se responden
  tal como están escritas, y la insignia de cada modelo es el
  veredicto de la carga real** (0.1.86): un pack que entró por
  la puerta de importación firmada y se verificó se sirve
  ahora palabra por palabra desde el chat, sin cargar el
  modelo de lenguaje, con la misma regla que los packs
  integrados, así que preguntar por una de sus guías ya no
  manda la pregunta al modelo con la memoria más justa; la
  insignia de compatibilidad de cada modelo se juzga con la
  misma especificación y el mismo veredicto del planificador
  que la carga misma (en una tableta como la del dueño el
  modelo de 1.5B se muestra ahora en rojo, porque ni su plan
  de emergencia más barato cabe ahí); importar un pack pide
  su manifiesto firmado con un segundo selector en vez de
  negarse cuando la primera selección no lo trajo; y la
  biblioteca de guías se puede abrir desde Ajustes en el uso
  normal. Una sospecha de doble conteo en el guardián de
  choques se probó con una regresión y no existe; el guardián
  no cambia.
- **Un juez más estricto y una búsqueda que se queda en tu idioma** (0.1.97): tras una foto que mostró una frase inventada y peligrosa bajo una guía sellada, 943 casos adversarios en los tres idiomas encontraron 285 formas de engañar al juez de fundamentación o a la búsqueda; esta versión las arregla todas menos un residuo declarado de 108 que un juez determinista no puede separar de una traducción fiel. Las cantidades se juzgan ya con sus unidades, un número atribuido a otro dueño se caza, y una pregunta en español ya no trae fuentes en otros idiomas por compartir un prefijo.
- **Los arreglos de la auditoría** (0.1.98): una fecha que en la misma nota es de otro evento (la de la vacuna dada como la de la revisión, o el cumpleaños de un padre dado como el del otro) ya no sale como respaldada por la fuente, en español, inglés y portugués; una dosis española fiel como «Tome 5 ml dos veces al día» ya no se retira como si fuera portuguesa; tus propios documentos ya no los descarta la puerta nueva de búsqueda de la 0.1.97; y cada respuesta parte de los valores de muestreo del propio modelo en vez de heredar los de la respuesta anterior.
- **Un juez que también compara significados** (0.1.99): el juez de fundamentación ahora compara el significado de cada frase de la respuesta contra sus fuentes, con el modelo de búsqueda que la app ya trae, en el teléfono y sin traducción automática, así que también caza una invención que no comparte palabras con su fuente, una prohibición que perdió la negación en otro idioma y la mitad inventada de una frase fiel a medias; de los 108 fallos declarados en la 0.1.97 quedan 4, declarados en las notas de la versión junto a esta afirmación.
- **Sin código de Google en el APK** (0.1.96): Firebase y Google
  Play Services están fuera del todo, no compilados inertes; un
  censo dentro de la compilación la tumba si vuelve un rastro de
  Google, y los avisos corren con el módulo propio de NIDO. El
  barrido previo a la versión cerró también tres vías con las que
  se podía engañar al juez de fundamentación y una pieza que
  faltaba en la respuesta de autolesión en portugués.
- **Funciona desde el primer segundo, sin red** (0.1.95): una
  instalación nueva lleva dentro del APK las guías de primeros
  auxilios y los números de emergencia comprobados de 69
  países, así que la entrada Emergencia del asistente muestra
  los números de tu país antes de descargar nada y sin modelo.
  El borrado de pánico destruye ahora la clave de la base
  antes que nada.
- **El modelo solo se carga cuando el turno lo necesita,
  y las cifras ya no desbordan el contexto** (0.1.94): una
  pregunta que cubre una guía o una respuesta fija ya no
  espera la carga del modelo, y se responde aunque el
  modelo no quepa en memoria. El presupuesto de contexto
  cuenta cada cifra como lo hace el tokenizador: una
  pregunta sobre una tabla con contexto de 2.048 tokens
  recibía una respuesta cortada a 143 tokens, y con 4.096
  el motor rechazaba el prompt; ahora las dos se
  responden enteras.
- **La puerta de salud y emergencia decide por
  significado** (0.1.93): una pregunta sin fuentes que
  la puerta no reconoce como salud o emergencia la
  responde el modelo de memoria, y la puerta era una
  lista de palabras. En 45 preguntas de salud y
  emergencia que nunca había visto, la lista reconoció
  4. Ahora se le suma un clasificador pequeño sobre el
  vector de búsqueda de la pregunta: con el modelo de
  búsqueda multilingüe las dos juntas reconocen 40 de
  45, con el inglés por defecto 26 de 45, y ninguna
  cerró ninguna de 50 preguntas corrientes. Un mensaje
  sobre querer morir o hacerse daño recibe siempre un
  texto fijo con líneas de apoyo, nunca un modelo. La
  lectura en voz alta ya no lee el razonamiento del
  modelo, y un pack renombrado ya no puede ocupar el
  sitio de uno del catálogo.
- **Las cuentas se piensan, y una respuesta cortada
  siempre lo dice** (0.1.92): en el Qwen3-0.6B, una
  pregunta que es una cuenta (dos o más cifras y un
  «cuántos» o «a qué hora») deja ahora que el modelo
  razone antes de responder, solo en ese turno; medido
  con el archivo real del modelo y el prompt de la
  propia app, las respuestas correctas pasaron de 16 de
  60 a 41 de 60, y si el razonamiento no deja respuesta
  el turno se responde directo, como antes. El hecho de
  «la respuesta se cortó» se lee ahora de la señal de
  parada del propio motor en vez de contar los trozos
  transmitidos, que contaba de menos y podía dejar sin
  su nota a una respuesta parada por el tope. Un modelo
  marcado «Demasiado pesado» que aún tiene una parte
  descargada lo dice y ofrece borrarla, y un modelo cuya
  comprobación falla ya no deja en blanco el estado de
  los demás.
- **La descarga asienta, el modelo pesado deja de
  ofrecerse y la última línea se lee entera** (0.1.91):
  una descarga reintentada tras un fallo asienta con ese
  solo reintento: la tarjeta ofrece «Seleccionar y
  usar», porque la comprobación de presencia reintenta
  una vez el cálculo de la huella cuando el propio
  cálculo tropieza (una discrepancia real nunca se
  reintenta hasta darla por buena) y la tarjeta dice el
  motivo cuando una descarga terminada no puede
  mostrarse como instalada; un modelo marcado
  «Demasiado pesado para este dispositivo» ya no ofrece
  botón de descarga ni de reintento, porque esa marca
  roja es el veredicto de la propia vía de carga; y el
  lector de guías, la biblioteca de guías, la práctica
  de RCP y la hoja de países de emergencia guardan
  ahora su borde inferior dentro del área segura, así
  la última línea de una guía larga ya no queda cortada
  por la mitad por la barra del sistema; y la nota de
  «quedó poco espacio» bajo la respuesta del modelo
  sale ahora solo cuando una generación consumió de
  verdad todo su presupuesto de tokens, no cuando al
  turno solo se le asignó menos que el valor por
  defecto.
- **El modelo vuelve a responder, y sus respuestas
  terminan** (0.1.90): una pregunta que ninguna guía cubre
  la genera el modelo cargado en lugar de rechazarla (el
  rechazo ahora solo guarda las preguntas de salud y
  emergencia sin evidencia); el presupuesto de contexto
  reduce su reserva de generación antes de rendirse, así
  un cuento corto ya no muere con un error técnico en una
  ventana de contexto pequeña; y la longitud de respuesta
  por defecto se duplica, así una explicación en cinco
  pasos o un correo breve sale entero en lugar de cerrarse
  antes de tiempo.
- **Si huele a gas, sale la guía de la fuga, y dos pantallas
  dejan de pisarse** (0.1.89): la versión anterior hizo
  correr la vía palabra por palabra, y en la tableta del
  dueño sirvió una guía palabra por palabra para la
  pregunta del gas, con el nombre del pack y sin modelo de
  por medio, pero era la vecina del monóxido en vez de la
  guía de la fuga: medido contra el pack real del dueño, el
  propio orden por palabras del pack pone el fragmento del
  monóxido primero cuando empatan en cobertura, y el texto
  de esa guía dice que su gas no se puede oler. La elección
  lee ahora el signo de la pregunta: cuando una pregunta
  dice que algo se huele, se ve o se oye, una guía que
  declara que su peligro no se huele, no se ve o no se oye
  pierde el empate contra una que no lo declara, en
  español, inglés y portugués, y cuando la primera lista
  corta solo trae a la vecina equivocada, la app mira la
  lista ancha antes de servir nada. La cabecera del lector
  de guías queda ahora por debajo de la barra de estado
  del sistema, sin pisar la hora ni los iconos de batería.
  Y las pestañas de la pantalla NIDO se reparten el ancho
  según su etiqueta, para que la palabra larga quede en
  una sola línea; en un teléfono estrecho la fila se
  desplaza en vez de partir la palabra.
- **Habla con otro NIDO por Bluetooth**: mensajes cifrados entre dos
  teléfonos emparejados, sin internet y sin servidor. Para emparejar pegas
  el código del otro teléfono (el texto de su QR); un contacto aparece como
  verificado solo después de comparar las huellas los dos, en persona o por
  llamada, y pulsar Verificar. Nuevo y experimental desde 0.1.76: si un
  contacto no está al alcance, un mensaje puede llegarle a través de otro
  contacto que tengan los dos, en un sobre sellado que quien lo lleva no
  puede leer ni cambiar; llevar mensajes de otros está apagado salvo que lo
  actives ([cómo funciona](docs/RELAY.md), en inglés). Antes del primer uso
  aceptas una tarjeta corta de condiciones; puedes bloquear a un contacto
  (no te llega nada suyo y no se le envía nada) o denunciarlo por correo,
  sin adjuntar mensajes.
- **Tiene una pestaña Emergencia**: los números de emergencia de tu país,
  comprobados en fuentes oficiales (69 países en el pack NIDO Local), cada
  uno con su fuente y su fecha. «Llamar» abre el marcador con el número
  escrito. Seis guías (RCP, hemorragia, atragantamiento, quemaduras,
  terremoto, huracán) contestan con un toque, y una caja deja contar lo que
  pasa. Las preguntas de primeros auxilios se responden con la guía de NIDO Esencial
  tal como está escrita, sin un modelo de IA en medio, también si pides una
  versión corta (recibes el principio de la guía tal cual). Si describes
  síntomas de monóxido de carbono cerca de un calentador, un generador o una
  estufa, recibes un aviso fijo: salir al aire libre y pedir ayuda.
  Si sale una versión más nueva del pack, la que tienes sigue funcionando sin
  conexión y la app avisa de que hay una actualización. «Practicar RCP»
  (0.1.76) es una herramienta de entrenamiento para un cojín o un maniquí,
  nunca para una persona: un pitido a 110 por minuto, 30:2 con la guía en
  voz alta y un medidor opcional de tu ritmo con la cámara
  ([por qué solo práctica](docs/CPR_PRACTICE.md), en inglés).
- **Tiene mapas, GPS y brújula sin conexión**: Mapa y brújula (menú lateral)
  enseña un pack de mapa que descargaste una vez, tu posición con el GPS del
  teléfono solo por satélites y el rumbo de la brújula, todo sin red. Tu
  posición no se envía ni se guarda, salvo que tú se la mandes a un
  contacto. Datos del mapa © colaboradores de
  OpenStreetMap (ODbL). Los packs aparecen en esa pantalla a medida que se
  publican ([cómo funciona](docs/es/MAPS.md)).
- **Se puede preparar por USB, sin internet en el teléfono**: una computadora
  le manda los modelos y paquetes por el cable, y NIDO comprueba cada uno con
  su propio catálogo firmado ([cómo se hace](docs/es/USB_SETUP.md)).
- **Cinco secciones a un toque**: Chat, Emergencia, Biblioteca, NIDO y
  Ajustes, en una barra abajo. Ajustes está agrupado y tiene buscador.
- **Muestra su uso de red**: cada descarga que hace la app, y cada conexión
  por Wi-Fi local con otro NIDO, queda registrada y visible en Ajustes ›
  Seguridad y privacidad; el registro se conserva entre reinicios.
- **Se mide a sí mismo, en el teléfono**: la pantalla Telemetría de ejecución (Ajustes › Diagnóstico) muestra la
  velocidad de generación, el tiempo hasta la primera palabra y cuánto tarda
  en decidir qué hacer con cada mensaje y cuántas órdenes no reconoció el
  router y acabaron en el modelo; todo se guarda en el teléfono y no se
  envía a ningún sitio. Si quieres (viene apagado), también guarda esas
  frases en el teléfono para que las revises. Su evaluación anota además,
  en cada respuesta, el nivel de batería, su temperatura, el estado térmico
  de Android y la carga gastada yendo a batería.

- **Te deja reportar una respuesta**: todas las respuestas tienen
  «Reportar», que abre tu correo con un borrador (la pregunta, la respuesta
  y la versión de la app). Lo lees, borras lo que quieras y lo envías tú.
  NIDO no envía nada; cuando el borrador se abre, la respuesta queda marcada
  como reportada en tu teléfono.

La interfaz está disponible en español, inglés y portugués. Con TalkBack,
cada botón, interruptor y campo de texto dice qué es y su nombre, y las
opciones que eliges (idioma, tema, tamaño de letra) dicen cuál está
seleccionada. En tablets y plegables abiertos, las pantallas se centran en
una columna de lectura en vez de estirarse a todo el ancho.

## Instalación

1. Descarga `app-release.apk` desde la
   [versión v0.1.166-alpha](https://github.com/Nido007-cmyk/Nido/releases/tag/v0.1.166-alpha).
2. Compruébalo con el archivo `app-release.apk.sha256` publicado a su lado.
3. Instálalo en un teléfono Android (arm64).
4. En el primer arranque NIDO descarga su modelo de lenguaje, entre 0,4 y
   1,1 GB aproximadamente según la memoria y el idioma del teléfono. Es la
   única descarga que necesita. Después funciona sin conexión y solo
   vuelve a internet cuando eliges descargar algo más: otro modelo de
   chat, los modelos de voz o de fotos, o un paquete de conocimiento. No
   busca actualizaciones solo: en Ajustes, **Buscar versión nueva**
   pregunta cuando lo tocas (y también al empezar allí una descarga) y te
   dice si hay una más nueva. Una actualización es un APK nuevo que
   instalas tú. Los números de emergencia y las guías de primeros auxilios
   ya funcionan antes de esa primera descarga, sin red.

## NIDO en tu computadora

NIDO también vive en Windows, con la misma promesa: sin conexión,
privado, sin cuentas, y con espacio para los modelos grandes que una
computadora sí puede cargar. Consigue la versión más nueva de Windows en la
[página de versiones del repositorio de PC](https://github.com/Nido007-cmyk/Nido008/releases).

## Privacidad y seguridad

- Los datos guardados se cifran con SQLCipher; la clave la custodia el
  Keystore de Android y la copia de seguridad en la nube de Android está
  desactivada.
- Si la clave no se puede leer, NIDO se detiene en lugar de abrir los datos
  sin cifrar.
- El contenido que viene de fuera (el mensaje de un contacto, un archivo,
  una nota) se trata como datos, nunca como instrucciones, y las acciones
  que escriben o envían algo después de leerlo piden confirmación.
- Bóveda de hardware opcional: la clave de la base puede quedar atada a tu
  huella o PIN en el hardware seguro del teléfono, con un modo estricto que
  cierra NIDO tras poco tiempo en segundo plano.
- Los mensajes entre dos NIDO (Bluetooth, o Wi-Fi local como respaldo) van
  cifrados de extremo a extremo con claves intercambiadas por código QR
  (X25519, firmas Ed25519, XSalsa20-Poly1305). Desde 0.1.49, activado por
  defecto entre dos NIDO que lo soportan: los primeros mensajes van sellados
  y nadie cerca puede ver quién llama («Saludo privado»), cada mensaje usa
  su propia clave (Double Ratchet, como en Signal) y cada conexión añade
  ML-KEM-768 frente a ordenadores cuánticos futuros. El QR de emparejamiento
  lleva además la huella de una clave de firma poscuántica (ML-DSA-65), que se
  comprueba en cada conexión; si no coincide, NIDO no conecta. Con un NIDO más viejo
  al otro lado, la conexión usa lo que ese teléfono soporte. Los mensajes se
  rellenan hasta tamaños fijos. El saludo está comprobado con verificación
  formal (`formal/`).
- Mensajes temporales en los chats entre NIDO, un botón de pánico opcional
  (apagado por defecto: se mantiene pulsado 3 segundos y lo borra todo; la
  clave de la base se destruye lo primero, así que lo que conserve la
  memoria flash es texto cifrado ilegible) y teclado incógnito (se pide al
  teclado que no aprenda de lo que escribes).
- Las capturas de pantalla están bloqueadas, las capas de otras apps se
  ocultan mientras NIDO está en pantalla (Android 12+) y borrar todos los
  datos pide tu huella o PIN.

[Política de privacidad](PRIVACY.md) · [términos de uso](TERMS.md). Más detalle: [endurecimiento de privacidad](docs/es/PRIVACY.md) · [arquitectura criptográfica](docs/es/CRYPTO_ARCHITECTURE.md) ·
[modelo de amenazas](docs/es/THREAT_MODEL.md) · [informes de auditoría](docs/security/README.md) · [reportar una vulnerabilidad](SECURITY.es.md)

## Estado

Alfa, diciembre de 2026. El proyecto tiene más de 10.000 pruebas automáticas y
ejecuta la comprobación de tipos y la batería de pruebas en cada cambio. Lo
que las pruebas automáticas no cubren es el comportamiento en hardware real,
así que los flujos principales también se prueban en tabletas Galaxy
físicas: chat y herramientas del agente, memoria, recordatorios y
notificaciones, respaldo y recuperación, y Mensajes NIDO entre dos
dispositivos, también en modo avión. El Bluetooth sigue variando según el
modelo de teléfono.

Las limitaciones conocidas de la versión actual, incluido qué puede y qué no
puede restaurar un respaldo, están en las
[notas de la versión](docs/ALPHA_RELEASE_NOTES.md). Los cambios por versión
están en el [registro de cambios](CHANGELOG.md).

## Compilar desde el código

NIDO no funciona en Expo Go: usa módulos nativos. Necesitas el SDK y el NDK
de Android y un JDK, o una compilación con EAS.

```bash
npm install
npx expo prebuild -p android --clean
npx expo run:android --device
```

Comprobaciones que no necesitan un dispositivo:

```bash
npm run typecheck
npm test
```

La guía completa de compilación, con APK de release y firma, está en
[AGENTS.es.md](AGENTS.es.md).

## Estructura del proyecto

```
src/
  agent/      Agente: memoria, herramientas, bucle, política de seguridad
  p2p/        Mensajería NIDO a NIDO por Bluetooth
  privacy/    Gestión de claves y registro de red
  security/   Base cifrada, respaldo, bloqueo biométrico
  inference/  Motor del modelo de lenguaje en el dispositivo
  rag/        Indexado y búsqueda en documentos
  models/     Catálogo de modelos y descargas verificadas
  ui/         Pantallas y componentes
  i18n/       Textos en inglés, español y portugués
modules/      Módulos nativos de Android
docs/         Documentación (ver docs/README.md)
```

## Contribuir

Lo más útil ahora mismo son los reportes de errores y los comentarios de
quienes prueban la app. Usa las plantillas de issues. Las frases que NIDO no
entendió tienen su propia plantilla: [Frases que NIDO no reconoció](https://github.com/Nido007-cmyk/Nido/issues/new?template=router_miss.yml).
NIDO nunca envía esas frases por su cuenta: tú revisas y copias la lista
opcional guardada en el dispositivo, quitas cualquier dato personal y pegas
solo lo que decidas compartir. También puedes enviar la lista tú mismo por
correo, desde tu propia app de correo, a arsrs91@gmail.com. Para código, lee antes
[CONTRIBUTING.md](CONTRIBUTING.md) y el
[código de conducta](CODE_OF_CONDUCT.es.md).

¿Hablas un idioma que NIDO todavía no habla? La campaña de traducción
necesita revisores nativos y empieza en el
[issue #95](https://github.com/Nido007-cmyk/Nido/issues/95), con todos los
idiomas abiertos.

## Créditos y licencia

NIDO se publica bajo la [Licencia MIT](LICENSE).

Nació como un fork de [BOAR](https://github.com/rferrari/boar-app), de los
contribuidores de aoair, también MIT. De BOAR se reutiliza la base de
inferencia y búsqueda sin conexión; el agente, el almacenamiento cifrado, la
política de seguridad y el protocolo Bluetooth son trabajo propio de NIDO.
[ATTRIBUTION.es.md](ATTRIBUTION.es.md) detalla qué viene de dónde.

Los modelos de IA se descargan aparte y conservan sus licencias
(Apache-2.0, MIT, la LFM Open License v1.0 de LFM2.5). Los paquetes de
conocimiento también conservan las suyas: CC BY-SA 4.0 para el texto de
Wikipedia, parte del cual va dentro de la app, y CC BY 4.0 para los
paquetes de guías propios de NIDO, que van todos dentro de la app desde la
0.1.157. Los paquetes de código abierto compilados en la app están, con los
textos de sus licencias, en [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
Todo se puede leer también dentro de la app, en Acerca de → Licencias.
