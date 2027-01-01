> **Idioma:** [English](../KNOWLEDGE_PACKS.md) · Español

# Knowledge packs

NIDO responde desde una base de conocimiento offline en el teléfono. Siempre tiene
la pequeña integrada (3.806 temas en español, 3.855 en inglés y 3.717 en portugués). Un
**knowledge pack** añade muchos más artículos en un solo archivo listo para usar:
texto, un índice de búsqueda por palabras clave y embeddings, todo construido en un
ordenador para que el teléfono no tenga que indexar nada.

## Usar el pack listo

El asistente de configuración ofrece el pack Wikipedia Vital Articles como descarga
opcional, y Ajustes → Offline Knowledge Base también lo lista. No necesitas nada
de lo siguiente salvo que quieras un pack mayor o personalizado.

## Construir el tuyo

Necesitas un ordenador con Node.js y este repositorio (`npm install` hecho), y una
conexión a internet para la construcción (el teléfono sigue offline).

```bash
npm run pack:build                        # Wikipedia Vital Articles level 5 (~50k articles, ~2-3 hours)
npm run pack:build -- --level 4           # level 4 (~10k articles, ~30 minutes)
npm run pack:build -- --titles my.txt     # your own list: one Wikipedia article title per line
npm run pack:build -- --limit 200         # a quick test build
npm run pack:build -- --help              # all options
```

O con make: `make knowledge-pack` (nivel 5) o `make knowledge-pack-small` (nivel 4).

Lo que hace el constructor:

1. Obtiene la lista de títulos: cada artículo enlazado desde las listas de
   [Vital Articles](https://en.wikipedia.org/wiki/Wikipedia:Vital_articles) de Wikipedia
   en el nivel elegido, o tu propia lista.
2. Descarga la introducción de cada artículo a través de la API de Wikipedia.
3. Divide las introducciones en fragmentos de unos 600 caracteres (máximo 3 por
   artículo).
4. Incrusta cada fragmento con el mismo modelo bge-small-en-v1.5 que usa la app
   (`assets/models/embedding.gguf`, descargado y verificado por checksum si falta),
   usando llama.cpp a través de `node-llama-cpp`. Los embeddings de escritorio y
   teléfono coinciden (similitud coseno 0.9999).
5. Escribe un archivo SQLite con los fragmentos, un índice de palabras clave FTS5 y los
   embeddings (8-bit), más metadatos.

Durante la incrustación, `node-llama-cpp` puede avisar de que tokenizar y
detokenizar el modelo "resulted in a different text". Es esperado para este modelo (su
tokenizador pone el texto en minúsculas) y no afecta a los embeddings.

Cada paso se cachea en `build/knowledge-pack/<id>/`, así que si la construcción se
detiene puedes ejecutar el mismo comando de nuevo y continúa donde lo dejó.

La publicación es atómica: el pack y sus JSON laterales se construyen sobre un
hermano `.tmp` y se renombran sobre el destino solo cuando están completos, así
que una construcción que falla a mitad nunca destruye la edición buena que ya
estaba en esa ruta.

El resultado:

```
build/knowledge-pack/<id>.sqlite        the pack
build/knowledge-pack/<id>.sqlite.json   its size, SHA-256, article and chunk counts
```

El texto de Wikipedia es CC BY-SA 4.0; conserva la atribución si compartes un pack.

### Los packs de guías de NIDO

El constructor también acepta guías en Markdown en vez de títulos de
Wikipedia:

```bash
npm run pack:build -- --guides knowledge-packs/nido-esencial --id nido-esencial --embedding e5
```

Cada guía es un fichero `.md` con cabecera (`title`, `lang`, `sources` y,
si hace falta, `category`) y secciones que empiezan con `##`. Cada sección
se convierte en uno o más trozos llamados «Título de la guía — Sección»;
las secciones muy cortas (una introducción de una línea, la nota de
cierre) se pliegan en una vecina. La licencia y la atribución del pack
dicen que el texto lo escribió NIDO desde las fuentes citadas (CC BY 4.0).

`knowledge-packs/nido-esencial/` es el pack propio de NIDO: 58 guías en
cada uno de español, inglés y portugués (el portugués llegó en la 0.1.65)
de primeros auxilios, salud en casa, desastres y supervivencia, escritas
desde la Cruz Roja, la AHA, la OMS, UNICEF, los CDC, FEMA y otras guías
públicas (cada guía cita sus fuentes). `scripts/check-pack-retrieval.mjs`
comprueba que las preguntas reales (`retrieval-checks.json`) encuentran
la guía correcta, y CI (`.github/workflows/knowledge-pack.yml`) lo
construye y lo comprueba. Es el primero de una familia de packs de guías,
todos publicados juntos en la release `knowledge-packs-v6`: `nido-local`
(números de emergencia y avisos de 69 países, en español e inglés, y en
portugués desde knowledge-packs-v9, con su
tabla de datos verificados), `nido-ninos`, `nido-crisis` (con las líneas
de crisis verificadas de 14 países), `nido-sin-servicios`, `nido-hogar`,
`nido-desastres`, `nido-campo` y `nido-viaje`, cada uno en español, inglés
y portugués. Las ediciones corregidas de `nido-local`, `nido-crisis` y
`nido-viaje` se publicaron en la release `knowledge-packs-v7` con la
0.1.66: en `nido-local` cada dato queda citado a una fuente oficial
alcanzable, y en `nido-crisis` y `nido-viaje` se corrigieron los
metadatos de recuperación de una guía de cada uno. Una edición
corregida más de `nido-local` se publicó en la release
`knowledge-packs-v8` con la 0.1.67: su dato de Portugal cita ahora la
frase exacta de su fuente.
Una edición trilingüe de `nido-local` se publica en la release
`knowledge-packs-v9` con la 0.1.68: sus 23 guías de países existen
ahora también en portugués (la paridad de dígitos con los originales
en español se comprobó guía a guía), y sus preguntas de control
crecen a 165 (56 en español, 53 en inglés, 56 en portugués), con la
recuperación en 164 de 165 sobre la construcción medida (el único
fallo, una pregunta por el número de bomberos de La Habana que no
nombra a Cuba, queda asentado como punto débil conocido).
Una edición reconstruida de `nido-esencial` se publica en la release
`knowledge-packs-v10` con la 0.1.69: sus guías en portugués se
recrearon desde su propia fuente (174 guías en los tres idiomas),
después de que se descubriera que la edición portuguesa derivaba
del texto español. `nido-local` se queda en su edición v9.
Una edición reverificada de `nido-esencial` se publica en la
release `knowledge-packs-v11` con la 0.1.70: cada uno de sus 58
temas se re-comprobó cita a cita contra sus fuentes oficiales
en los tres idiomas (174 guías, 568 trozos), y la edición
lleva las correcciones que esa reverificación asentó.
`nido-local` se queda en su edición v9.
Una edición de `nido-esencial` con las preguntas de familia se
publica en la release `knowledge-packs-v12` con la 0.1.72: el
texto clínico es el texto reverificado de la v11, sin cambios
(los hashes de sello de la reverificación siguen casando), y
cada guía lleva ahora sus preguntas de familia declaradas — la
clave `questions:` de la cabecera y los comentarios de pregunta
por apartado — para que una pregunta concreta de una familia
(una fiebre de 39 grados, paracetamol para un niño de 20
kilos, una picadura de alacrán, una moneda tragada) llegue a
su guía en lugar de morir en la puerta de cobertura.
Construida desde `main` por el workflow de paquetes (174
guías, 568 trozos); sobre los bytes publicados, la batería de
cobertura C-03 pasa entera y la recuperación de primeros
auxilios es 38/38 en la construcción multilingüe.
`nido-local` se queda en su edición v9.
Una edición corregida de `nido-esencial` se publica en la
release `knowledge-packs-v14`: el texto clínico es el texto
de la v12, sin cambios, y la guía española de hipotermia gana
preguntas de síntomas en sus metadatos de búsqueda (la clave
`questions:` de la cabecera de la guía y un comentario de
pregunta en el apartado de hipotermia), para que una pregunta
que describe el síntoma sin nombrar la enfermedad (alguien
con mucho frío que no deja de temblar) llegue a la guía de
hipotermia. La guía portuguesa ya llevaba una clave de
síntoma y no necesitó cambios. Construida desde `main` por
el workflow de paquetes (174 guías, 568 trozos); sobre los
bytes del producto del CI, la recuperación multilingüe pasa
202/202 y la de primeros auxilios es 38/38 en la construcción
multilingüe y 6/6 en la inglesa. El catálogo firmado en
`main` ofrece esta edición; la app 0.1.76 se queda con la
edición v12 hasta la próxima versión de la app. `nido-local`
se queda en su edición v9.
Una edición re-cotejada de `nido-esencial` se publica en la
release `knowledge-packs-v15`: las guías que citaban las
guías IFRC 2020, las normas de la Cruz Roja Canadiense de
2020 o las guías ERC 2021 se re-cotejaron línea por línea
contra las ediciones que las sustituyen (IFRC 2025; las
normas de programa de la Cruz Roja Canadiense de 2026,
basadas en IFRC 2025; ERC 2025, en Resuscitation 2025;215
Supl. 1). Casi todas las afirmaciones re-cotejadas se
mantienen como estaban; los cambios de fondo son estos. La
espera tras el azúcar en una hipoglucemia es ahora de 15
minutos, con la llamada de ayuda en torno a los 30 minutos
(guía 17). El aguijón de abeja se retira solo raspando con
algo plano, y la pinza ya no se ofrece como equivalente
(guía 12). La guía de salud mental gana un apartado breve
de ataque de pánico y una ampliación del duelo agudo desde
el capítulo Mental distress de IFRC 2025 (guía 31). Y el
diente caído de un golpe se enjuaga suavemente con leche,
suero o la saliva del propio paciente, siguiendo la guía
de la IADT, la autoridad que el dueño eligió para esa guía
frente a la línea contraria de IFRC 2025 (guía 23). Una
auditoría independiente reverificó las guías cambiadas y
re-selló todas las guías tocadas. Construida por el
workflow de paquetes (174 guías, 574 trozos); sobre los
bytes del producto del CI, la recuperación multilingüe
pasa 202/202, la construcción inglesa 64/64, y la de
primeros auxilios es 38/38 en la multilingüe y 6/6 en la
inglesa. El catálogo firmado en `main` ofrece esta
edición; la app 0.1.80 se queda con la edición v14 hasta
la próxima versión de la app. `nido-local` se queda en su
edición v9.
Una edición más de `nido-esencial` se publica en la
release `knowledge-packs-v16`: el texto clínico es el
texto de la v15, sin cambios, y sus metadatos de búsqueda
ganan formas de pregunta nuevas en los tres idiomas, para
que las preguntas hechas como habla la gente (el banco de
preguntas de la calle: 83 preguntas en español, inglés y
portugués) lleguen a su guía en las dos construcciones.
Construida por el workflow de paquetes (174 guías, 576
trozos); sobre los bytes finales, la recuperación
multilingüe pasa 202/202, la construcción inglesa 64/64,
y la de primeros auxilios es 38/38 en la multilingüe y
6/6 en la inglesa. El catálogo firmado en `main` ofrece
esta edición desde la app 0.1.81; la app 0.1.80 se queda
con la edición v14. `nido-local` se queda en su edición
v9.
Una edición más de `nido-esencial` se publica en la
release `knowledge-packs-v18`: el texto clínico es el
texto de la v16, sin cambios, y las preguntas de
búsqueda de la guía 21 (intoxicaciones y monóxido de
carbono) ganan las formas del jabón en la boca en los
tres idiomas («my baby got soap in his mouth», «mi
bebé se puso jabón en la boca», «o bebê pôs sabão na
boca» y su familia), para que quien pregunta por un
bebé que se puso jabón en la boca llegue a la guía de
intoxicaciones. Construida por el workflow de paquetes
(174 guías, 574 trozos). El catálogo firmado en `main`
ofrece esta edición desde la app 0.1.133; la app
0.1.132 se queda con la edición v16. `nido-local` se
queda en su edición v9.
Una edición más de `nido-esencial` se publica en la
release `knowledge-packs-v22`: el texto clínico es el
texto de la v18, sin cambios, salvo diez correcciones
de redacción que aprobó el dueño: nueve frases en
español que hablaban de vosotros ahora hablan de tú y
de ustedes, y una frase en portugués pierde una cedilla
que sobraba («pince»). Lo que cada guía dice que hay que hacer no
cambia. El catálogo firmado en `main` ofrece esta
edición desde la app 0.1.161; la app 0.1.160 se queda
con la edición v18. `nido-local` se queda en su edición
v9.
La release `knowledge-packs-v25` lleva cuatro paquetes con
el resto de esas frases en español corregidas: 3 en
`nido-esencial`, 7 trozos en `nido-desastres`, 3 en
`nido-sin-servicios` y 2 en `nido-viaje`. Todos los demás
trozos, y todas las preguntas, fuentes y datos, son idénticos
a la edición anterior. Lo que cada guía dice que hay que
hacer no cambia. El catálogo firmado en `main` los ofrece
desde la app siguiente a la 0.1.165.

### Formato v2: preguntas indexadas y datos verificados (0.1.55)

Una guía de Markdown puede declarar en su cabecera `id` (igual en todos los
idiomas, p. ej. `local-chile`), `region` (código ISO 3166-1), `verified` (fecha
de la última comprobación) y `questions` (preguntas reales que responde,
separadas por `|`). Cada sección puede añadir las suyas con una línea
`<!-- preguntas: … | … -->`. Se indexan con la sección (texto y embedding) pero
no se muestran; las preguntas de `retrieval-checks.json` deben ser distintas,
para que la prueba siga midiendo la búsqueda de verdad.

La carpeta del pack puede llevar `facts.json`: regiones (nombres, frase «en X»,
alias) y datos, cada uno con `key`, `region`, `value`, `label` en es/en/pt y una
`source` con `title`, `url`, la cita exacta (`quote`) de esa página y la fecha
`checked`. El constructor rechaza un dato al que le falte algo. La app responde
«¿a qué número llamo en X?» desde esta tabla, sin búsqueda ni modelo, y cita la
fuente y la fecha. `scripts/check-pack-claims.mjs` vuelve a abrir cada fuente y
comprueba que la cita sigue ahí; `.github/workflows/pack-claims.yml` lo ejecuta
cada semana.

Dos cifras de este pack parecen contradecirse y las dos son ciertas.
Las guías de nido-local cubren 23 países y territorios (edition.json):
son los lugares con una guía completa escrita. Su tabla de datos
verificados (facts.json) llega más lejos, con 155 datos comprobados
en 69 regiones (release-ledger.json), porque un solo dato verificado,
como un número de emergencias, no necesita una guía completa detrás.

Un pack v2 (`meta.formatVersion = 2`) añade las tablas `guides`, `regions`
y `facts` y la columna `chunks.keys`; las versiones antiguas de la app lo
siguen leyendo como antes.

Desde la 0.1.109 la biblioteca del constructor valida mientras lee: un
manifiesto con un campo ausente o mal formado, una fecha `verified` o
`checked` imposible, un dato cuya cita no coincide con el texto de su
fuente, un vector de chunk con la longitud equivocada o con valores
dañados y una guía cuyas cuentas declaradas no cuadran con su contenido
se rechazan con un error que nombra el problema, en vez de empaquetarse
en silencio. Y una introducción muy corta sigue dando su chunk: ninguna
sección se cae solo por ser corta.

## Poner un pack en tu teléfono

**Para probar, por USB** (un build de desarrollo de NIDO, depuración USB activada):

```bash
npm run pack:push -- build/knowledge-pack/<id>.sqlite
```

Copia el archivo al almacenamiento de la app y comprueba que la copia
coincide. Eso solo ya no basta para que la app lo use: un pack solo se
abre si su integridad se prueba contra un pin: el pin del catálogo
firmado para los packs del catálogo, o el asiento del registro de
importación que se escribió cuando la puerta firmada lo verificó. Un
archivo `.sqlite` que simplemente está en `corpus/` no es un pack y
nunca se abre. El atajo de desarrollo `pack:push` ya no abre nada por
sí mismo; los packs de desarrollo entran por el catálogo o por la
puerta firmada, como cualquier otro pack.

**Para todos los que instalen tu build**, añádelo al catálogo para que la app pueda
descargarlo:

1. Sube el archivo `.sqlite` a algún lugar público, por ejemplo como asset de un
   GitHub Release (los archivos de más de 100 MB no pueden ir en el propio repositorio git).
2. Añade una entrada a `CORPUS_CATALOG` en `src/models/manifest.ts` con
   `kind: "corpus"`, `format: "sqlite-pack"`, `filename: "corpus/<id>.sqlite"`,
   y el tamaño y SHA-256 del resumen `.json`.
3. Para ofrecerlo en el asistente de configuración, añade su id a los `corpusPackIds`
   de un tier (`TIERS` en el mismo archivo).

## Añadir un pack firmado desde un archivo

El usuario también puede añadir un pack desde un archivo — **Ajustes → Base de
conocimiento → «Añadir un pack desde un archivo»** —, por ejemplo un pack
comprado en SALVORA PACKS. Esta puerta es estrecha a propósito: por decisión
del dueño (2026-11-07) la app solo acepta packs **firmados por nosotros**, para
que nadie pueda meter cualquier cosa en la app.

El pack viaja con su manifiesto firmado compañero (`<pack>.sqlite.json`). Antes
de copiar nada, la app comprueba, en orden:

1. que el manifiesto está presente y es legible;
2. que el SHA-256 del archivo es exactamente la huella que el manifiesto
   declara;
3. que el manifiesto prueba uno de los dos orígenes de la app: una firma
   Ed25519 de SALVORA PACKS sobre la forma canónica del manifiesto
   (verificada contra la clave pública grabada en la app, nunca contra una
   clave que el propio manifiesto presente) o, para los packs del propio
   NIDO, un SHA-256 que sea un pin del catálogo firmado que la app verifica
   al arrancar;
4. que el archivo pasa las mismas comprobaciones de formato de su tabla
   `meta` que la app aplica al abrir cualquier pack.

Solo entonces la app nombra a quien lo firmó y pide confirmación; al aceptar,
el archivo se promueve a `corpus/` y se lista con su marca «Firmado por NIDO»
o «Firmado por SALVORA PACKS». Cualquier otra cosa —sin firmar, firmado por
otro, o cambiado en un solo byte tras la firma— se rechaza con el motivo en
palabras claras, y no se copia nada. Una firma prueba origen e integridad, no
calidad: la casa firma solo lo que ya ha verificado antes. Los packs añadidos
se quitan de la misma lista, y el borrado total de la app los elimina con el
resto de `corpus/`. El núcleo técnico vive en `src/models/packImport.ts` y
`src/services/packImporter.ts`.

## Cuando un pack tiene una versión nueva

Una versión nueva de la app puede traer una versión nueva de un pack del
catálogo (otro tamaño y otra SHA-256 en el catálogo firmado). El pack que ya
está en el teléfono no se borra: sigue siendo exactamente el archivo que se
verificó al instalarlo, así que la app lo sigue usando, también sin conexión,
y en la lista de Packs aparece **Actualización disponible**. Las respuestas con
números de emergencia sacadas de él avisan de que vienen de una versión
anterior del pack, junto a la fecha en que se comprobó cada fuente. La versión
nueva reemplaza al archivo viejo solo cuando termina de descargarse y su
SHA-256 queda verificada; si la descarga falla o se corta, el pack viejo se
queda. Un archivo de pack que cambió después de instalarse (cualquier otro
contenido) no cuenta como versión anterior: se borra, como antes. Los modelos
mantienen la comprobación estricta.

## Publicar una versión nueva de un pack

Un archivo de una release de NIDO publicada no se sustituye nunca. Cada versión
de la app solo acepta los bytes exactos que nombra su propio catálogo firmado,
así que sobrescribir un archivo en la misma dirección deja sin descarga a todas
las apps anteriores que apuntan a él (pasó una vez: se republicó
`knowledge-packs-v5/nido-local.sqlite` para la 0.1.58 y la 0.1.57 dejó de poder
bajarlo). Una versión nueva de un pack va a una release nueva
(`knowledge-packs-v6`, `v7`…): se cambia `RELEASE_TAG` en
`.github/workflows/knowledge-pack.yml`, el `sourceUrl` de
`src/models/manifest.ts` apunta a ella, se vuelve a firmar el catálogo y se
añaden la dirección y la SHA-256 nuevas a `knowledge-packs/release-ledger.json`.
Nunca se edita una línea existente: `src/models/packReleaseLedger.test.ts` falla
si una dirección del catálogo que ya está en el registro tiene otra huella.

## La ficha de edición

Cada construcción escribe una **ficha de edición** junto al pack —
`<pack>.sqlite.edition.json` — y el resumen de la construcción
(`<pack>.sqlite.json`, el documento del que el catálogo firmado
toma el tamaño y la SHA-256) nombra la huella de la propia ficha,
la edición y su estado. La ficha es el registro editorial de la
edición, el estándar de catálogo de Blobs (ver ATTRIBUTION.md):
de qué edición de la fuente se construyó y su bloqueo, los
derechos de redistribución, los idiomas realmente presentes, el
editor, la política de actualización, los recuentos de documentos
y registros, el tamaño del archivo, la huella del paquete, una
**huella normalizada del conjunto de registros** (que identifica
exactamente qué registros entraron, sin hashear gigabytes en un
teléfono), la atribución, las limitaciones conocidas y los
**casos de recuperación versionados** que prueban la edición
(cada fichero de casos con su SHA-256 y su recuento).

La mitad de la ficha es humana y la otra mitad calculada. La
humana vive en un **descriptor `edition.json`** en el propio
árbol del pack (o con `--edition FILE`): edición de la fuente,
derechos, política de actualización, limitaciones conocidas y los
ficheros de casos. El constructor calcula el resto y valida el
conjunto: una ficha a la que le falta algo se escribe igualmente,
marcada **`draft`** (borrador); una completa es
**`release-ready`** (lista). Borrador es el estado honesto del
registro para las ediciones planeadas o sin revisar: nunca se
presenta como lista. Una edición publicada sigue inmutable (ver
el registro de liberaciones arriba): un pack corregido es una
edición nueva con una ficha nueva, nunca una editada.

## Pasar un pack a otro teléfono (sin internet)

Desde la 0.1.56, un NIDO puede pasar un pack del catálogo (por ejemplo
NIDO Esencial, unos 1,1 MB) a un contacto conectado por Bluetooth o Wi-Fi
local: pestaña Packs → Compartir. Las reglas:

- Solo viajan los **packs del catálogo**: los que tienen un SHA-256 en el
  catálogo firmado de NIDO. Los construidos a mano (`local-…`) nunca se
  ofrecen.
- Quien envía comprueba que su fichero instalado sigue coincidiendo con
  el SHA-256 del catálogo antes de ofrecerlo.
- Quien recibe solo ve ofertas de packs del catálogo, e instala el
  fichero solo si sus bytes coinciden exactamente con el SHA-256 del
  catálogo: el mismo fichero que habría descargado. Un pack con un solo
  byte cambiado (por ejemplo, una instrucción de primeros auxilios
  alterada) se rechaza.
- El fichero nuevo se escribe junto al viejo y se intercambia al final;
  si algo falla, el pack anterior se queda en su sitio.
- Los dos teléfonos deben llevar versiones con el mismo catálogo: un
  pack de otra versión del catálogo se rechaza.
- **Los mapas y los packs de más de 100 MB** van del disco al disco, sin
  pasar enteros por la memoria. Si la conexión se corta, la transferencia
  sigue desde el último trozo entero, incluso tras cerrar la app (lo que
  queda a medias se guarda una semana). Quien recibe mira antes el espacio
  libre e instala solo si el fichero entero coincide con el SHA-256 de su
  propio catálogo firmado.
- **Cuánto tarda:** un mapa son cientos de megas. Por Bluetooth, cuenta con
  una hora o más; es una estimación a partir de velocidades típicas de
  Bluetooth, no una medición. Por Wi-Fi local es mucho más rápido. NIDO tiene
  que seguir abierto en los dos teléfonos.
- Las versiones anteriores de NIDO ignoran las ofertas de mapas y packs
  grandes: los dos teléfonos necesitan una versión que incluya esto.

## Cómo la app busca en un pack

Para cada pregunta, el índice de palabras clave del pack elige hasta 400 fragmentos
candidatos, y solo esos se comparan con el embedding de la pregunta. Los resultados
se fusionan con la base de conocimiento integrada, manteniendo como máximo 2 fragmentos
por artículo para que un artículo no desplace a otro tema. Desde la 0.1.142 ese tope
cuenta entre todos los packs juntos: el mismo artículo en dos o tres packs instalados
sigue dando como mucho 2 fragmentos (el artículo se reconoce por su título; tus
propios documentos mantienen su tope por documento). Comparar una pregunta con
cada embedding de un pack de 100k fragmentos tardaría segundos en el teléfono, así
que los candidatos vienen primero de las palabras clave. Un pack construido con un
modelo de embeddings distinto se ignora con un aviso, ya que sus embeddings no
coincidirían con los de la app.

### Con la búsqueda multilingüe activada

Con la búsqueda multilingüe activada (Ajustes → Base de conocimiento offline),
NIDO usa el modelo de embeddings multilingual-e5-small y la versión multilingüe
del pack Vital (`wiki-vital5-e5`). Una pregunta en español no comparte palabras
clave con un artículo en inglés, así que los candidatos por palabras clave no
bastan: la app construye, una sola vez y en segundo plano, un índice vectorial
de todo el pack y busca en él entero. Hasta que ese índice está listo, vuelve a
la búsqueda por palabras clave.

e5 da una similitud alta a casi cualquier par de textos, así que un piso fijo
dejaba pasar artículos sin relación. Desde la 0.1.36 el mejor resultado además
tiene que **destacar**: debe superar por un margen la media de los resultados
10–50 de la misma pregunta (`distinctGap` / `packDistinctGap` en
`src/rag/embeddingProfile.ts`). Si nada destaca, la pregunta no tiene respuesta
en el pack y no se muestra ninguna fuente. El margen se calibra en CI
(`.github/workflows/multilingual-e5.yml`, `scripts/multilingual/e5_pipeline.py`)
con preguntas en español, inglés y portugués, incluidas preguntas sin respuesta
en la base. Con el valor elegido (0.03), las fuentes falsas bajaron del 20 % al
10 % en la base integrada y del 33 % al 22 % con el pack Vital, sin perder
ninguna respuesta correcta.

## Decisiones de contenido

### Enfriado de quemaduras: al menos 10 minutos en Esencial, 20 minutos en Niños (decidido el 2026-10-31)

La guía de quemaduras de Esencial dice enfriar la quemadura bajo agua
corriente **al menos 10 minutos**; la guía de quemaduras en niños dice
**20 minutos**. Las dos cifras se quedan, por la decisión que aquí se
registra, porque cada guía sigue su propia fuente citada y las dos no se
contradicen en la práctica:

- Esencial cita a la familia de la Cruz Roja. Las *International First Aid,
  Resuscitation and Education Guidelines 2020* de la IFRC fijan la acción
  clave para quemaduras así: «Cool the burn with running water for at least
  10 minutes, ideally 20 minutes». La guía recoge ese mínimo.
- La guía de Niños cita al NHS. *Burns and scalds* (NHS, página revisada
  por última vez el 31 de marzo de 2026) instruye: «Hold the burn or scald
  under cool running water for 20 minutes. Do this as soon as possible,
  within 3 hours of it happening». La guía sigue esa instrucción fija
  entera, incluida la ventana de 3 horas, para el lector al que sirve.

Veinte minutos cumple «al menos 10 minutos», así que quien enfría la
quemadura de un niño según la guía de Niños también cumple el mínimo de
Esencial. La guía de Niños ya lleva una nota que nombra la diferencia y
dice seguir sus 20 minutos para un niño. Regla para guías futuras: recoge
la cifra de la fuente que citas; donde dos packs cubran el mismo acto para
lectores distintos, la guía específica lleva la cifra de su propia fuente
y una nota que señale la diferencia, en vez de forzar una sola cifra en
ambas.
