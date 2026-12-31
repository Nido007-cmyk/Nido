# Offline maps, GPS and compass

*Spanish version: [docs/es/MAPS.md](es/MAPS.md).*

Map and compass (side menu) shows a map you downloaded once, your
position from the phone's own GPS and the compass heading, with no
connection at all.

## What "offline" means here

- **The map is a package.** A map pack is one MBTiles file (SQLite) with
  the map already drawn as PNG tiles. It is downloaded once, through the
  same download funnel as models and knowledge packs
  (`src/services/downloadManager.ts`), from the project's GitHub releases,
  and its SHA-256 is checked against the signed catalog. Before opening it,
  `src/maps/mbtiles.ts` checks the file again (`assertTrustedModelFile`);
  a pack that fails is not opened.
- **Using the map touches no network.** The viewer
  (`src/ui/maps/TileMapView.tsx`) reads tiles from that file and nothing
  else: there is no tile server, no style URL, no font or sprite download
  and no map SDK. Nothing in `src/maps/` or `src/ui/maps/` imports a
  network API (`docs/NETWORK_AUDIT.md`).
- **GPS by satellite only.** `modules/nido-geo` asks Android's
  `GPS_PROVIDER` only. It never uses the network location provider or
  Google Play Services, and it does not request assisted-GPS data, so the
  first fix can take a minute or more in the open air (the screen says so
  while it searches). The phone's own system may still keep or fetch its
  satellite assistance data on its own; that is outside NIDO.
- **Compass on the device.** The heading comes from the rotation vector
  sensor (or accelerometer and magnetometer when the phone has no rotation
  vector), and the correction from magnetic to true north uses Android's
  built-in World Magnetic Model (`GeomagneticField`), with no download.

## Privacy

- Location is used only while Map and compass is open, or when the person
  asks for it in the chat ("where am I", "nearest hospital"), always with
  the app in the foreground. Leaving the screen, or sending the app to the
  background, stops the GPS and the compass. In the chat it is read once.
- The position lives in memory. It is not sent anywhere, not saved, not
  written to memory or any log. Three things take it out of there, all
  asked for by the person: copying the coordinates, **Send my location** to
  a contact, which sends it once, encrypted, and keeps it in that
  conversation like any other message, and asking where they are in the
  chat, whose answer stays in that chat, encrypted on the phone.
- The permission is asked the first time the person taps "Allow
  location". Refusing it leaves the downloaded maps and the compass
  working. "Approximate" location is not enough for the GPS, and the
  screen explains that.
- Permissions: `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION`, now on
  every API level (`scripts/permissions-census.json`). Bluetooth keeps
  asking for location only on Android 11 and earlier, and its scan on
  Android 12+ stays `neverForLocation`.

## Pack format

`scripts/build-map-pack.py` writes it and `src/maps/mapPackMeta.ts`
checks it before the map opens. Table `metadata`:

| Key | Value |
|---|---|
| `nido_format`, `nido_format_version` | `nido-map-pack`, `1` |
| `format`, `tile_size` | `png`, `512` (drawn at 256 points: zoom levels mean the same as on openstreetmap.org) |
| `minzoom`, `maxzoom` | up to 17; the viewer zooms 2 more levels past the pack |
| `bounds`, `center` | `W,S,E,N` and `lon,lat,zoom` |
| `attribution` | must carry the canonical notice `© OpenStreetMap contributors` (any case and spacing), or the app refuses the pack; naming OpenStreetMap in passing is not enough |
| `license` | must name the ODbL, or the app refuses the pack |
| `osm_data_date`, `source`, `builder`, `tile_count` | provenance shown in the credits |

Table `tiles` is standard MBTiles 1.3 (TMS rows). What is drawn: land,
water, parks and woods, roads by class, railways, buildings from zoom 15,
place names, street names along each street from zoom 15, and from zoom
14 the help points: hospitals, clinics, pharmacies, defibrillators,
police, fire stations, drinking water, shelters, assembly points,
toilets, fuel stations and supermarkets, each a rounded square with its
own colour and white symbol, and its name under it from zoom 16. None of
them is blue or round, so nothing on the map looks like the app's "you
are here" dot (a blue circle with a white border);
`scripts/check-map-pack-builder.py` checks it.

Builder 3 also writes table `pois` (`kind`, `name`, `lat`, `lon`) with
every help point in the area, and `nido_pois` in `metadata` with how many.
The app uses it for **Where do you want to go?**, the card above the map:
tap a kind of place and the nearest ones come up with their straight-line
distance and direction, and **Go**, which starts navigation until you
arrive. A pack without the table still opens; the kinds just do not show. The legend opens from a
Legend button right under the map and covers four groups: you and your
route, help and services, roads and paths, and areas and buildings. Its
place symbols come from `assets/maps/legend/`, rendered by
`scripts/build-poi-legend.py` with the builder's own drawing code, and
it lists only the kinds of place the open pack actually contains.
Packs from builders 1 and 2 keep the older colour-only legend.

### Preflight before every build

A full build takes about two hours. Since 2026-12-17 the workflow, by
default (`preflight` = true), only runs a review of a few minutes with the
same data: points per kind and the raw tag values behind them (with
`shelter_type`), the road shields as they would be drawn, repeated place
names, the street network (crossings, pieces, share without a name, one-way
pieces, size) and sample tiles at zooms 12, 14 and 16 around the centre
(`scripts/map-pack-preflight.py`; the report goes to the run summary and
an artifact). The real build is launched with `preflight` = false only
after that report has been read.

### Cartography (builder 5)

Builder 5 paints land use in soft colours, under parks and water:
residential, commercial and retail, industrial and railway land,
schools and universities, hospital grounds, military land, farmland,
desert scrub, sand and rock, and car parks from zoom 15. A hospital or a
school drawn as an area paints its grounds as well as its symbol. It
also writes the names of parks (green) and lakes (blue) from zoom 14 when
they fit inside the area, the road number in a shield along motorways,
trunk and primary roads ("I-10", "AZ-77"), and small arrows along
one-way streets from zoom 16. Builder 6 keeps as shelters only those OpenStreetMap marks as shelters for people (huts, mountain or storm shelters, lean-tos, rock shelters): bus-stop roofs, picnic ramadas and untyped shelters are left out, because they are not emergency shelters and filled the map.

### Routes by street (builder 4)

Builder 4 adds table `graph` with the area's street network: crossings
and dead ends as vertices, each street piece between them with its length,
name, class and who may use it (on foot; by car forwards; by car
backwards, from `oneway`, roundabouts and motorways). Motorways and trunk
roads are not for walking; footways, paths, steps and pedestrian streets
are not for cars; private roads are left out. The exact byte layout is
documented at the top of the graph section of `scripts/build-map-pack.py`,
and `src/maps/routing.ts` and `StreetGraph.kt` read it.

On **Go**, the phone takes the streets around you (up to 300 m) and around
the place (up to 400 m), and searches the fastest route between them on
foot or by car (A*, by time: 4.8 km/h walking, a speed per road class
driving, no traffic data). It weighs several streets at each end and not
only the nearest one, because the nearest one may be a closed car park;
if none of them connects, it looks further (800 m and 1 km) before saying
there is no route. The route is drawn on the map in red and turned into steps ("In
120 m, turn right onto Speedway Blvd"), with the time and distance left.
It follows your position along the route, re-routes when you are more
than 40 m off it (or more than the GPS error) twice in a row, and can say
each step aloud. Everything happens on the phone: the position and the
destination are not saved or sent. A pack without the table, or a place
with no street near it, falls back to the straight-line arrow, and turns
into a route by itself when you get near a street.

If you are outside the open map, or the GPS has no position yet, tap a
starting point on the map: the route from there is shown whole, as a
preview. It does not follow you or speak.

### What keeps the screen moving

The street network of San Diego–Tijuana has 598,737 pieces and its pack
takes 642 MB. Nothing that size may run on the thread that moves the screen:

- **Checking a map** (SHA-256 of the whole file) runs in native code
  (`modules/download-wake-lock`, `FileHashCore.kt`), on its own thread and
  with Android's own SHA-256, which uses the processor's instructions for
  it where there are any.
- **Routes and street names** run in native code too
  (`modules/nido-geo`, `StreetGraph.kt` and `StreetEngine.kt`), on one
  thread of their own; a new request drops the old one. The same search
  exists in TypeScript, where its tests are and for a build without the
  module; `scripts/check-streets-parity.mjs` (in CI) builds an invented
  city, asks both for hundreds of routes and searches, and fails unless
  they give the same route, step by step and point by point.
- **Tiles** are read and encoded natively, nearest to the centre first.
- **Moving the map** moves one canvas. The tiles and the route on it are
  not laid out again until you cross into new ones, and when you zoom the
  old level stays underneath until the new one has loaded.
- **The compass** speaks up to 20 times a second, and only what turns with
  it is redrawn: the rose, the cone and the arrows (`src/maps/source.ts`).

**Navigation screen.** Three bands of the layout, with nothing floating
over the map: the next turn on top, the map in the middle, and time,
distance, arrival and controls at the bottom. The map follows you and
greys out what you have already covered; dragging it lets go, and **Follow
me** brings it back. North stays up by default, because street names are
drawn into the tiles and would turn upside down with the map; **Turn the
map with me** is a choice. In a car under about 5 km/h the map keeps its
last heading, so it does not swing at a traffic light. The screen stays on
while you move. **See the steps** lists every turn of the route.
`src/maps/navMath.ts`, `src/ui/maps/NavigationView.tsx`.

**The nearest place may be on the next map.** Near the edge of a map, the
closest hospital can belong to its neighbour. The chat and the list of nearby
places also look in the other maps on the phone, up to 100 km away, and only
in those that can hold something closer. Choosing one opens its map with the
place marked. `src/maps/neighbourPlaces.ts`.

**Search and pick on the map.** The search box above the map finds, offline, the pack's help points by name or by kind ("hospital", "water") and its streets by name, without accents or capitals, nearest first among equal matches. Tapping the map picks the help point under your finger (from zoom 14, where they are drawn) or that very spot, and the strip under the map says what it is and offers **Go here**. Pressing and holding (half a second, without moving) goes straight there. Either way, the guidance starts as with **Go**. Without a GPS position on this map, distances are measured from the centre of what you see, and the card says so.

**Meeting points.** **Share**, under the map and in the navigation, sends
a point to a contact as a normal NIDO message: a sentence and, under it, a
`geo:` link (RFC 5870), with the same encryption, queue and disappearing
timer as any other message. The point travels, not the route, because each
person starts somewhere else. A NIDO that receives it shows a button that
opens the map covering that point, with the pin already placed, or says
which map to download; going there is the person's own tap. An older version shows the text and the link. The
name that arrives is somebody else's text: `src/p2p/meetingPoint.ts` checks
the coordinates and strips control and direction marks from it. **Send my
location** sends the GPS position of that moment with its margin of error
and the time, once: if the message waits in the queue, whoever reads it
knows how old it is. With an out-of-date position it waits for the GPS.

The builder is reproducible: the same extract, parameters and Pillow
version give the same bytes, drawn by one process or by several (`--jobs`,
every core by default). `scripts/check-map-pack-builder.py` (in CI) builds
the synthetic area in `scripts/fixtures/map-pack/` (invented data, not
OpenStreetMap) both ways and compares, and
`src/maps/builderMetadata.test.ts` runs the builder's metadata through the
app's own validator.

## OpenStreetMap and the ODbL

The data is © OpenStreetMap contributors under the Open Database License
1.0. The tiles are a Produced Work, so the obligation is attribution:

- on screen, "© OpenStreetMap contributors" is always visible over the
  map, and tapping it opens the credits (license, data date, source);
- inside every pack (`attribution`, `license`, `osm_data_date`, `source`);
- next to every pack in its release (`map-<id>-LICENSE-ATTRIBUTION.txt`);
- in `ATTRIBUTION.md`.

The filtered extract used to draw the tiles (a derivative database) is
not published anywhere.

## How the house publishes a map

Areas that cross a border can come from two extracts: fill `extract_url_2`
too. The workflow joins them, keeps only the newest version of each object
(otherwise `osmium extract` stops with "Node ID twice in input"), checks
that none is repeated, and records both sources inside the pack. Both
extracts must be from the same day, give or take one.

1. Run **Map pack (offline maps)** (`.github/workflows/map-pack.yml`) by
   hand with the area (`W,S,E,N`), zooms, a pack id, a name and a
   Geofabrik or planet.openstreetmap.org `.osm.pbf` URL (and its SHA-256
   if you have it). It checks the builder, cuts and filters the area with
   osmium, draws the tiles and uploads `map-<id>.mbtiles`, its summary JSON
   and its license notice to a **draft** release `map-packs-vN`. There is
   no signing key in the workflow.
2. Look at the pack (any MBTiles viewer, or the summary) and publish the
   release.
3. Paste the catalog entry from the job summary into
   `src/models/manifest.ts` and sign locally with
   `scripts/sign-manifest.mjs`. Its shape:

```ts
{
  id: "map-<id>",
  kind: "map",
  format: "mbtiles-raster",
  label: "<name>",
  filename: "maps/map-<id>.mbtiles",
  sizeBytes: <size_bytes>,
  sha256: "<sha256>",
  sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-vN/map-<id>.mbtiles",
  license: "ODbL 1.0 (OpenStreetMap contributors)",
  description: "Offline map of <name> from OpenStreetMap data of <date>.",
  required: false,
  mapBounds: [W, S, E, N],
}
```

`mapBounds` is inside the signature (`SIGNED_FIELDS`), so the app can say
whether a pack covers you before you download it. When the first map is
in the catalog, remove `"map"` from `NOT_YET_IN_CATALOG` in
`src/i18n/catalogKindLabels.test.ts`.

In the same PR, add `catalogDescriptions.map-<id>` (the description of
the pack, with the data date) to `src/i18n/locales/en.json`, `es.json`
and `pt.json`: `src/i18n/catalogDescriptions.test.ts` fails without it.

The map list is grouped by country. The country comes from the id
(`map-cuba-…` is Cuba): a map of a new country needs its line in
`COUNTRY_BY_ID` (`src/maps/mapPacks.ts`) and its name in
`mapScreen.packs.country`, or `mapPackMeta.test.ts` fails. When maps
overlap, the app opens the one where the person is farthest from the edge.

The license label above is already in `src/legal/licenses.ts` (with its
note in the three languages); if the workflow ever writes another label,
add it there too, or `licenses.test.ts` fails.

## Adding a map from a file (and updating one)

A published map only reaches the list inside the app when a new app
version ships with the signed catalog that names it. Since this
section's door exists, that is not the only way in: on the maps
screen, **Add a map** lets the person pick the pack file itself (for
example, the `.mbtiles` downloaded from a releases page on another
device) and install it without waiting for an app update.

The check is the house rule for releases: an installed app only
accepts the exact bytes its own signed catalog names. The door
(`src/models/mapPackImport.ts` + `src/services/mapPackImporter.ts`)
hashes the picked file and installs it only when that hash is the
pin of a map in the signed catalog, and when the file's own
metadata parses as a NIDO map pack. A file altered by one byte has
a different hash and is rejected, with nothing installed; so is a
file that is not a map pack at all. No companion file is needed:
the map's identity is its hash, and the builder's summary JSON is
not a signed manifest.

The imported map lands in the same place and with the same install
record as a downloaded one, so it is selectable, works offline, can
be deleted from its row, and survives app updates like any
downloaded pack. Two cases ride the same gesture:

- **Already up to date**: the picked file is byte for byte the map
  already installed. The app says so and copies nothing.
- **Update**: the picked file is a newer signed version of a map
  already installed. The person confirms an update, and the
  replacement is atomic (the verified promotion used by downloads):
  the old file is set aside and only deleted once the new one is in
  place; if the new file fails any check, it is rejected before
  anything moves and the old map stays untouched. A map added from
  a file is also recognized later: when a future app version signs
  a newer version of that same map, its row offers **Update** like
  any downloaded map, instead of treating the file as foreign.
