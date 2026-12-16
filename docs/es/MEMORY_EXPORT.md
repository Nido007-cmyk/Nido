> **Idioma:** [English](../MEMORY_EXPORT.md) · Español

# Exportar tu memoria

NIDO puede exportar lo que recuerda de ti (hechos, personas, notas,
recordatorios pendientes, preferencias y tu diario) como **un único
archivo cifrado**. Puedes abrirlo fuera de NIDO con herramientas
estándar, o volver a importarlo en NIDO, en este teléfono o en otro.

Dónde: **Ajustes › Respaldo › Exportar memoria / Importar memoria.**

No es lo mismo que el respaldo completo de esa misma pantalla. El
respaldo es una copia de toda la base cifrada, y solo NIDO en un
teléfono puede restaurarlo (un respaldo de NIDO PC solo se restaura en
NIDO PC). Para llevar tu memoria entre el teléfono y la computadora, usa
esta exportación. La exportación de la memoria es JSON legible dentro de un
contenedor cifrado estándar.

## Qué hace NIDO y qué no

- **El archivo siempre va cifrado.** NIDO nunca escribe tu memoria en
  el disco como JSON en claro. El JSON solo existe en la memoria de la
  app, entre la base cifrada y el cifrado, y de nuevo al descifrar una
  importación.
- **La clave se hace para cada exportación y se muestra una sola vez.**
  Son 32 bytes aleatorios escritos como `AGE-SECRET-KEY-1…`. NIDO no la
  guarda. Sin ella nadie puede abrir el archivo, ni siquiera tú. Para
  mostrarla, el teléfono pide tu desbloqueo de pantalla, igual que con
  la clave del respaldo. Sin bloqueo de pantalla, la exportación no
  sigue adelante.
- **Los hechos de un contacto no salen.** Los que escribió otro NIDO
  (fuente `peer`) son contenido remoto y nunca se exportan como tuyos.
- **Importar añade y nunca borra.** Los hechos y las personas pasan por
  las mismas comprobaciones de duplicados que cuando se los dices al
  asistente. Se omiten los recordatorios que ya están pendientes y las
  notas o entradas del diario que ya están palabra por palabra. Se
  conservan las preferencias que ya tiene este teléfono. Los
  recordatorios importados que tienen hora reciben su aviso del sistema.
- **Un archivo que no valida no importa nada.** Ni la mitad.

## Abrir el archivo en una computadora

El archivo está en el formato [age](https://age-encryption.org)
(versión 1, destinatario X25519), así que lo abre la herramienta
oficial en Windows, macOS y Linux:

1. Instala age (`apt install age`, `brew install age`, o una versión de
   https://github.com/FiloSottile/age/releases).
2. Guarda la clave en un archivo de texto, por ejemplo `clave.txt`, con
   la línea `AGE-SECRET-KEY-1…`.
3. Ejecuta:

   ```sh
   age -d -i clave.txt nido-memory-2026-12-05.json.age > memoria.json
   ```

`memoria.json` es tu memoria en claro. Guárdalo con el mismo cuidado que
la clave: una vez descifrado, es tan privado como el lugar donde lo
pongas.

## El formato

El archivo se llama `nido-memory-AAAA-MM-DD.json.age`. Descifrado, es
JSON en UTF-8:

```json
{
  "format": "nido-memory",
  "version": 1,
  "exportedAt": "2026-12-05T19:00:00.000Z",
  "appVersion": "0.1.136",
  "facts": [
    { "content": "…", "category": "general", "confidence": 1,
      "source": "user", "createdAt": "…", "updatedAt": "…" }
  ],
  "people": [
    { "name": "Ana", "relationship": "sister", "notes": null, "updatedAt": "…" }
  ],
  "notes": [
    { "title": "…", "body": "…", "createdAt": "…", "updatedAt": "…" }
  ],
  "reminders": [
    { "text": "…", "dueAt": "2026-12-24T09:00:00.000Z", "repeat": "year", "createdAt": "…" }
  ],
  "preferences": [ { "key": "…", "value": "…", "updatedAt": "…" } ],
  "dailyLog": [ { "day": "2026-12-04", "entry": "…", "createdAt": "…" } ]
}
```

- `category`: `general`, `preference`, `goal` o `event`.
- `source`: `user` (lo dijiste tú) o `inferred` (lo dedujo el
  asistente). `confidence` va de 0 a 1.
- `repeat`: `day`, `week`, `month`, `year` o `null`. Un recordatorio
  que se repite siempre tiene `dueAt`.
- Las fechas van en ISO 8601. `day` va como `AAAA-MM-DD`.
- Solo se exportan los recordatorios pendientes.
- Al importar, los campos desconocidos se ignoran. Una `version`
  distinta de 1 se rechaza (es una exportación de un NIDO más nuevo).
- Límites al importar: 20 MB de JSON y 100.000 elementos por lista. Los
  campos de texto tienen límites de largo; un archivo que pase alguno se
  rechaza entero.

## Cómo está hecho

- Cifrado: `src/security/age.ts`, el formato age v1 con destinatario
  X25519. Usa X25519 de tweetnacl (el mismo de la capa P2P) y
  HKDF-SHA-256, HMAC-SHA-256 y ChaCha20-Poly1305 de `@noble/hashes` y
  `@noble/ciphers`. No se usa el paquete npm `age-encryption`: añadiría
  una segunda copia de `@noble/post-quantum` y solo viene en ESM.
- Las pruebas (`src/security/age.test.ts`) descifran un archivo hecho
  por el `age` oficial. En la CI, además, comprueban en los dos
  sentidos contra el binario oficial: los archivos de NIDO se abren con
  `age -d`, y los de `age -r` se abren en NIDO.
- Exportar e importar: `src/security/memoryExport.ts`. El formato y su
  validación: `src/security/memoryExport.pure.ts`.
