# Mapas sin red, GPS y brújula

*English version: [docs/MAPS.md](../MAPS.md).*

Mapa y brújula (menú lateral) enseña un mapa que descargaste una vez, tu
posición con el GPS del propio teléfono y el rumbo de la brújula, sin
ninguna conexión.

## Qué significa «sin red» aquí

- **El mapa es un paquete.** Un pack de mapa es un único archivo MBTiles
  (SQLite) con el mapa ya dibujado en teselas PNG. Se descarga una vez, por
  el mismo embudo que los modelos y los paquetes de conocimiento
  (`src/services/downloadManager.ts`), desde los releases de GitHub del
  proyecto, y su SHA-256 se comprueba contra el catálogo firmado. Antes de
  abrirlo, `src/maps/mbtiles.ts` vuelve a comprobar el archivo
  (`assertTrustedModelFile`); un pack que no pasa no se abre.
- **Usar el mapa no toca la red.** El visor (`src/ui/maps/TileMapView.tsx`)
  lee las teselas de ese archivo y de nada más: no hay servidor de
  teselas, ni URL de estilo, ni descarga de fuentes o iconos, ni SDK de
  mapas. Nada en `src/maps/` ni en `src/ui/maps/` importa una API de red
  (`docs/es/NETWORK_AUDIT.md`).
- **GPS solo por satélites.** `modules/nido-geo` pide a Android solo el
  `GPS_PROVIDER`. No usa nunca la ubicación por red ni Google Play
  Services, y no pide datos de GPS asistido, así que la primera posición
  puede tardar un minuto o más al aire libre (la pantalla lo dice
  mientras busca). El sistema del teléfono puede guardar o traer por su
  cuenta sus datos de ayuda de los satélites; eso queda fuera de NIDO.
- **Brújula en el aparato.** El rumbo sale del sensor de vector de
  rotación (o del acelerómetro y el magnetómetro si el teléfono no lo
  tiene), y la corrección del norte magnético al verdadero usa el Modelo
  Magnético Mundial que trae Android (`GeomagneticField`), sin descargas.

## Privacidad

- La ubicación solo se usa con Mapa y brújula abierto, o cuando la persona
  la pide en el chat («¿dónde estoy?», «el hospital más cercano»), siempre
  con la app en primer plano. Al salir de la pantalla, o al mandar la app al
  fondo, el GPS y la brújula se paran. En el chat se lee una sola vez.
- La posición vive en memoria. No se envía a ningún sitio, no se guarda y
  no se escribe en la memoria ni en ningún registro. Tres cosas la sacan de
  ahí, y las tres las pide la propia persona: copiar las coordenadas,
  **Enviar mi ubicación** a un contacto, que la manda una vez, cifrada, y la
  deja en esa conversación como cualquier otro mensaje, y preguntar en el
  chat dónde está, cuya respuesta queda en ese chat, cifrada en el teléfono.
- El permiso se pide la primera vez que la persona toca «Permitir
  ubicación». Si lo niega, los mapas descargados y la brújula siguen
  funcionando. La ubicación «aproximada» no le basta al GPS, y la
  pantalla lo explica.
- Permisos: `ACCESS_FINE_LOCATION` y `ACCESS_COARSE_LOCATION`, ahora en
  todas las versiones (`scripts/permissions-census.json`). El Bluetooth
  sigue pidiendo la ubicación solo en Android 11 y anteriores, y su
  escaneo en Android 12+ sigue con `neverForLocation`.

## Formato del pack

Lo escribe `scripts/build-map-pack.py` y lo comprueba
`src/maps/mapPackMeta.ts` antes de abrir el mapa. Tabla `metadata`:

| Clave | Valor |
|---|---|
| `nido_format`, `nido_format_version` | `nido-map-pack`, `1` |
| `format`, `tile_size` | `png`, `512` (dibujadas a 256 puntos: los zooms significan lo mismo que en openstreetmap.org) |
| `minzoom`, `maxzoom` | hasta 17; el visor acerca 2 niveles más allá del pack |
| `bounds`, `center` | `O,S,E,N` y `lon,lat,zoom` |
| `attribution` | tiene que llevar el aviso canónico `© OpenStreetMap contributors` (sin importar mayúsculas ni espacios), o la app rechaza el pack; nombrar OpenStreetMap de pasada no basta |
| `license` | tiene que nombrar la ODbL, o la app rechaza el pack |
| `osm_data_date`, `source`, `builder`, `tile_count` | procedencia, que se enseña en los créditos |

La tabla `tiles` es MBTiles 1.3 estándar (filas TMS). Qué se dibuja:
tierra, agua, parques y bosques, carreteras por clase, vías de tren,
edificios desde el zoom 15, nombres de lugares, nombres de calles a lo
largo de cada calle desde el zoom 15 y, desde el zoom 14, los puntos de
ayuda: hospitales, centros de salud, farmacias, desfibriladores,
policía, bomberos, agua potable, refugios, puntos de encuentro, baños,
gasolineras y supermercados, cada uno un cuadrado de esquinas
redondeadas con su color y su símbolo blanco, y su nombre debajo desde
el zoom 16. Ninguno es azul ni redondo, para que nada del mapa se
parezca al punto de «aquí estás» de la app (un círculo azul con borde
blanco); `scripts/check-map-pack-builder.py` lo comprueba.

El constructor 3 escribe además la tabla `pois` (`kind`, `name`, `lat`,
`lon`) con cada punto de ayuda de la zona, y `nido_pois` en `metadata`
con cuántos hay. La app la usa para **¿A dónde quieres ir?**, la tarjeta de
encima del mapa: tocas una clase y salen los más cercanos con su distancia
en línea recta y su dirección, e **Ir**, que empieza la navegación hasta
que llegas. Un pack sin la tabla se abre igual; solo no salen las clases. La leyenda se abre desde
un botón «Leyenda» justo bajo el mapa y cubre cuatro grupos: tú y tu
ruta, ayuda y servicios, calles y caminos, y zonas y edificios. Sus
símbolos de lugar salen de `assets/maps/legend/`, que
`scripts/build-poi-legend.py` dibuja con el mismo código del
constructor, y solo lista las clases de lugar que el pack abierto
contiene de verdad. Los packs de los constructores 1 y 2 conservan la
leyenda antigua, solo de color.

### Revisión previa antes de cada compilación

Una compilación completa tarda unas dos horas. Desde el 2026-12-17 el
flujo, por defecto (`preflight` = true), solo hace una revisión de unos
minutos con los mismos datos: puntos por clase y los valores de etiqueta
en bruto que hay detrás (con `shelter_type`), los escudos de carretera tal
como saldrían, los nombres de lugar repetidos, la red de calles (cruces,
tramos, parte sin nombre, tramos de sentido único, tamaño) y teselas de
muestra a los zooms 12, 14 y 16 alrededor del centro
(`scripts/map-pack-preflight.py`; el informe va al resumen del run y a un
artefacto). La compilación de verdad se lanza con `preflight` = false solo
después de leer ese informe.

### Cartografía (constructor 5)

El constructor 5 pinta el uso del suelo con colores suaves, bajo los
parques y el agua: zonas residenciales, comerciales, industriales y del
ferrocarril, escuelas y universidades, recintos de hospitales, zonas
militares, cultivos, matorral del desierto, arena y roca, y
aparcamientos desde el zoom 15. Un hospital o una escuela dibujados como
área pintan su recinto además de su símbolo. También escribe los nombres
de parques (en verde) y lagos (en azul) desde el zoom 14 cuando caben
dentro de la zona, el número de la carretera en un escudo a lo largo de
autopistas y vías principales («I-10», «AZ-77»), y pequeñas flechas en
las calles de sentido único desde el zoom 16. El constructor 6 solo cuenta como refugio lo que OpenStreetMap marca como refugio para personas (cabañas, refugios de montaña o de tormenta, abrigos abiertos o en roca): los techados de parada de autobús, las ramadas de parque y los refugios sin tipo quedan fuera, porque no son refugios de emergencia y llenaban el mapa.

### Rutas por calles (constructor 4)

El constructor 4 añade la tabla `graph` con la red de calles de la zona:
cruces y calles sin salida como vértices, y cada trozo de calle entre
ellos con su largo, nombre, clase y quién puede usarlo (a pie; en coche
hacia delante; en coche al revés, según `oneway`, las rotondas y las
autopistas). Las autopistas y vías rápidas no son para ir a pie; las
aceras, senderos, escaleras y calles peatonales no son para el coche; las
vías privadas quedan fuera. El formato exacto en bytes está al principio
de la sección de la red en `scripts/build-map-pack.py`, y
`src/maps/routing.ts` y `StreetGraph.kt` lo leen.

Al tocar **Ir**, el teléfono toma las calles que hay a tu alrededor (hasta
300 m) y alrededor del lugar (hasta 400 m), y busca la ruta más rápida
entre ellas a pie o en coche (A*, por tiempo: 4,8 km/h a pie y una
velocidad por clase de vía en coche, sin datos de tráfico). Sopesa varias
calles en cada punta y no solo la más cercana, porque la más cercana puede
ser un aparcamiento cerrado; si ninguna está unida, mira más lejos (800 m y
1 km) antes de decir que no hay ruta. La dibuja en rojo en el mapa y la
convierte en pasos («En 120 m, gira a la derecha en Speedway Blvd»), con el
tiempo y la distancia que faltan. Sigue tu posición por la ruta, recalcula
cuando te sales más de 40 m (o más que el error del GPS) dos veces
seguidas, y puede decir cada paso en voz alta. Todo ocurre en el teléfono:
ni la posición ni el destino se guardan ni se envían. Un pack sin la tabla,
o un lugar sin calle cerca, vuelve a la flecha en línea recta, y pasa sola a
la ruta en cuanto te acercas a una calle.

Si estás fuera del mapa abierto, o el GPS aún no tiene posición, toca en el
mapa un punto de salida: la ruta desde ahí se enseña entera, como vista
previa. No te sigue ni habla.

### Por qué la pantalla no se para

La red de calles de San Diego–Tijuana tiene 598.737 tramos y su pack ocupa
642 MB.
Nada de ese tamaño puede ir en el hilo que mueve la pantalla:

- **Comprobar un mapa** (SHA-256 del fichero entero) va en código nativo
  (`modules/download-wake-lock`, `FileHashCore.kt`), en su propio hilo y con
  el SHA-256 de Android, que usa las instrucciones del procesador para ello
  donde las hay.
- **Las rutas y los nombres de calle** también van en nativo
  (`modules/nido-geo`, `StreetGraph.kt` y `StreetEngine.kt`), en un hilo
  suyo; una petición nueva deja la anterior. La misma búsqueda está en
  TypeScript, donde viven sus pruebas y para un build sin el módulo;
  `scripts/check-streets-parity.mjs` (en CI) inventa una ciudad, pide a las
  dos cientos de rutas y de búsquedas, y falla si no dan la misma ruta, paso
  a paso y punto a punto.
- **Las teselas** se leen y se codifican en nativo, de la del centro hacia
  fuera.
- **Mover el mapa** mueve un solo lienzo. Las teselas y la ruta que lleva
  encima no se vuelven a colocar hasta que entran otras, y al acercar el
  nivel de antes sigue debajo hasta que carga el nuevo.
- **La brújula** habla hasta 20 veces por segundo, y solo se repinta lo que
  gira con ella: la rosa, el cono y las flechas (`src/maps/source.ts`).

**Pantalla de navegación.** Tres bandas del propio diseño, sin nada
flotando sobre el mapa: arriba el próximo giro, en medio el mapa, abajo el
tiempo, la distancia, la hora de llegada y los mandos. El mapa te sigue y
deja en gris lo ya andado; si lo arrastras se suelta, y **Seguirme** lo
devuelve. El norte va arriba de fábrica, porque los nombres de las calles
están dibujados en las teselas y girarían con el mapa; **Girar el mapa
conmigo** es una elección. En coche, por debajo de unos 5 km/h, el mapa
conserva el último rumbo para no bailar en un semáforo. La pantalla no se
apaga mientras avanzas. **Ver los pasos** enseña todos los giros de la
ruta. `src/maps/navMath.ts`, `src/ui/maps/NavigationView.tsx`.

**Lo más cercano puede estar en el mapa de al lado.** Junto al borde de un
mapa, el hospital más próximo puede ser del vecino. El chat y la lista de
lugares cerca miran también en los demás mapas que hay en el teléfono, hasta
100 km, y solo en los que pueden tener algo más cerca. Al elegir uno se abre
su mapa con el lugar marcado. `src/maps/neighbourPlaces.ts`.

**Buscar y elegir en el mapa.** La caja de búsqueda sobre el mapa encuentra, sin red, los puntos de ayuda del pack por su nombre o su clase («hospital», «agua») y sus calles por nombre, sin acentos ni mayúsculas, el más cercano primero entre los que casan igual. Tocar el mapa elige el punto de ayuda que queda bajo el dedo (desde el zoom 14, que es cuando se dibujan) o ese mismo punto, y la franja de debajo dice qué es y ofrece **Ir aquí**. Mantener pulsado (medio segundo, sin mover) lleva directamente allí. En los dos casos la guía empieza como con **Ir**. Sin posición del GPS en ese mapa, las distancias se miden desde el centro de lo que ves, y la tarjeta lo dice.

**Puntos de encuentro.** **Compartir**, bajo el mapa y en la navegación,
manda un punto a un contacto como un mensaje NIDO normal: una frase y,
debajo, un enlace `geo:` (RFC 5870), con el mismo cifrado, la misma cola y
el mismo temporizador que los demás. Viaja el punto y no la ruta, porque
cada quien sale de un sitio distinto. El NIDO que lo recibe enseña un botón
que abre el mapa que cubre ese punto, con el pin ya puesto, o dice qué mapa
hay que descargar; ir hasta allí es un toque de la propia persona. Una versión anterior enseña el texto y el
enlace. El nombre que llega es texto de otra persona:
`src/p2p/meetingPoint.ts` comprueba las coordenadas y le quita los
caracteres de control y de dirección. **Enviar mi ubicación** manda la
posición del GPS de ese momento con su margen de error y la hora, una vez:
si el mensaje espera en la cola, quien lo lea sabe de cuándo es. Con una
posición atrasada, espera a que el GPS la actualice.

El constructor es reproducible: el mismo extracto, los mismos parámetros
y la misma versión de Pillow dan los mismos bytes, dibuje un proceso o
varios (`--jobs`, por defecto todos los núcleos).
`scripts/check-map-pack-builder.py` (en CI) construye de las dos formas la
zona sintética de `scripts/fixtures/map-pack/` (datos inventados, no de
OpenStreetMap) y compara, y `src/maps/builderMetadata.test.ts` pasa la
metadata del constructor por el validador real de la app.

## OpenStreetMap y la ODbL

Los datos son © colaboradores de OpenStreetMap con la Open Database
License 1.0. Las teselas son una obra producida («Produced Work»), así
que la obligación es la atribución:

- en pantalla, «© colaboradores de OpenStreetMap» se ve siempre sobre el
  mapa, y al tocarlo se abren los créditos (licencia, fecha de los datos,
  origen);
- dentro de cada pack (`attribution`, `license`, `osm_data_date`, `source`);
- junto a cada pack en su release (`map-<id>-LICENSE-ATTRIBUTION.txt`);
- en `ATTRIBUTION.es.md`.

El extracto filtrado con el que se dibujan las teselas (una base de datos
derivada) no se publica en ningún sitio.

## Cómo publica la casa un mapa

Una zona que cruza una frontera puede salir de dos extractos: rellena también
`extract_url_2`. El flujo los une, se queda solo con la última versión de cada
objeto (sin eso, `osmium extract` se para con «Node ID twice in input»),
comprueba que no quede ninguno repetido y anota las dos fuentes dentro del
pack. Los dos extractos tienen que ser del mismo día, con uno de margen.

1. Lanza a mano **Map pack (offline maps)** (`.github/workflows/map-pack.yml`)
   con la zona (`O,S,E,N`), los zooms, un id de pack, un nombre y la URL de
   un `.osm.pbf` de Geofabrik o de planet.openstreetmap.org (y su SHA-256
   si lo tienes). Comprueba el constructor, recorta y filtra la zona con
   osmium, dibuja las teselas y sube `map-<id>.mbtiles`, su resumen JSON y
   su aviso de licencia a un release **borrador** `map-packs-vN`. En el
   flujo no hay ninguna clave de firma.
2. Revisa el pack (cualquier visor de MBTiles, o el resumen) y publica el
   release.
3. Pega en `src/models/manifest.ts` la entrada del catálogo que deja el
   resumen del job y firma en local con `scripts/sign-manifest.mjs`. Su
   forma:

```ts
{
  id: "map-<id>",
  kind: "map",
  format: "mbtiles-raster",
  label: "<nombre>",
  filename: "maps/map-<id>.mbtiles",
  sizeBytes: <size_bytes>,
  sha256: "<sha256>",
  sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-vN/map-<id>.mbtiles",
  license: "ODbL 1.0 (OpenStreetMap contributors)",
  description: "Offline map of <name> from OpenStreetMap data of <date>.",
  required: false,
  mapBounds: [O, S, E, N],
}
```

`mapBounds` va dentro de la firma (`SIGNED_FIELDS`), para que la app pueda
decir si un pack te cubre antes de bajarlo. Cuando el primer mapa esté en
el catálogo, quita `"map"` de `NOT_YET_IN_CATALOG` en
`src/i18n/catalogKindLabels.test.ts`.

En la misma PR, añade `catalogDescriptions.map-<id>` (la descripción del
pack, con la fecha de los datos) a `src/i18n/locales/en.json`, `es.json` y
`pt.json`: sin ella falla `src/i18n/catalogDescriptions.test.ts`. La
etiqueta de licencia de arriba ya está en `src/legal/licenses.ts` (con su
nota en los tres idiomas); si el flujo escribiera otra, añádela también
allí, o falla `licenses.test.ts`.

La lista de mapas sale agrupada por país. El país se deduce del id
(`map-cuba-…` es Cuba): un mapa de un país nuevo necesita su línea en
`COUNTRY_BY_ID` (`src/maps/mapPacks.ts`) y su nombre en
`mapScreen.packs.country`, o falla `mapPackMeta.test.ts`. Cuando dos mapas
se solapan, la app abre el que deja a la persona más lejos del borde.

## Agregar un mapa desde un fichero (y actualizar uno)

Un mapa publicado solo llega a la lista dentro de la app cuando sale
una versión nueva de la app con el catálogo firmado que lo nombra.
Desde que existe la puerta de esta sección, esa no es la única vía:
en la pantalla de mapas, **Agregar mapa** deja elegir el propio
fichero del pack (por ejemplo, el `.mbtiles` bajado de una página de
releases con otro aparato) e instalarlo sin esperar a una
actualización de la app.

La comprobación es la regla de la casa para las releases: una app
instalada solo acepta los bytes exactos que nombra su propio
catálogo firmado. La puerta (`src/models/mapPackImport.ts` +
`src/services/mapPackImporter.ts`) hashea el fichero elegido y solo
lo instala cuando esa huella es el pin de un mapa del catálogo
firmado y cuando la meta del propio fichero se lee como un pack de
mapa de NIDO. Un fichero alterado en un byte tiene otra huella y se
rechaza, sin instalar nada; igual que un fichero que no es un pack
de mapa. No hace falta fichero acompañante: la identidad del mapa
es su huella, y el JSON de resumen del constructor no es un
manifiesto firmado.

El mapa agregado queda en el mismo sitio y con el mismo asiento de
diario que uno descargado, así que se puede elegir, funciona sin
conexión, se borra desde su fila y se conserva al actualizar la
app, como cualquier pack descargado. Dos casos van en el mismo
gesto:

- **Ya está al día**: el fichero elegido es, byte a byte, el mapa
  ya instalado. La app lo dice y no copia nada.
- **Actualización**: el fichero elegido es una versión firmada más
  nueva de un mapa ya instalado. La persona confirma una
  actualización y la sustitución es atómica (la promoción
  verificada de las descargas): el fichero viejo se aparta y solo
  se borra cuando el nuevo está en su sitio; si el nuevo no pasa
  alguna comprobación, se rechaza antes de que nada se mueva y el
  mapa viejo queda intacto. Un mapa agregado por fichero también se
  reconoce después: cuando una versión futura de la app firme una
  versión nueva de ese mismo mapa, su fila ofrecerá **Actualizar**
  como la de cualquier mapa descargado, en vez de tratar el fichero
  como ajeno.
