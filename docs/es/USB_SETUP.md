> **Idioma:** [English](../USB_SETUP.md) · Español

# NIDO por USB: un teléfono que nunca se conecta

Una computadora baja los modelos y paquetes que elijas, los comprueba y se los
manda al teléfono por el cable. NIDO los vuelve a comprobar, los guarda y se
abre listo para usar. El teléfono no necesita internet en ningún momento.

También sirve cuando un modelo grande tardaría demasiado con la conexión del
teléfono. Puedes repetirlo cuando quieras añadir algo.

## Qué hace falta

- Un teléfono con **Android 11 o posterior**. En los anteriores otras apps
  podrían escribir en la carpeta de NIDO, y por eso no lo acepta.
- NIDO **0.1.157 o posterior**. El programa te lo puede instalar.
- Una computadora con [Node](https://nodejs.org) 22.18 o posterior, `adb` y
  `curl` (Windows 10, macOS y casi todos los Linux ya traen `curl`):

  | Sistema | adb |
  |---|---|
  | Windows | `winget install Google.PlatformTools` |
  | macOS | `brew install android-platform-tools` |
  | Debian, Ubuntu | `sudo apt install adb` |
  | Fedora | `sudo dnf install android-tools` |

- Este repositorio, clonado o bajado como ZIP. No hace falta `npm install`.
- Un cable USB que pase datos.

## Cómo se usa

```bash
node scripts/usb-setup.mjs     # o: make usb
```

Habla español, inglés y portugués, y lo pregunta todo: qué teléfono, si instala
NIDO, qué mandar. Con Enter aceptas lo que recomienda para ese teléfono. No baja
ni manda nada hasta que dices que sí.

Cuando NIDO se abra en el teléfono, desbloquéalo y déjalo en pantalla hasta que
la computadora diga que terminó. Después puedes apagar la depuración por USB.

## Sin preguntas

```bash
node scripts/usb-setup.mjs --list                 # lo que se puede mandar
node scripts/usb-setup.mjs --yes --language es    # todo lo recomendado
node scripts/usb-setup.mjs --yes --language es \
    --add qwen2.5-1.5b-instruct-q4km --add map-tucson
```

`--install` pone antes el último NIDO publicado y `--apk <fichero>` uno tuyo.
`--serial <id>` elige el teléfono y `--downloads <carpeta>` dice dónde guardar
lo bajado (si no, en `nido-usb`, en tu carpeta personal).

## Cómo se comprueba

- La computadora compara el SHA-256 de cada fichero con el catálogo de NIDO.
- El teléfono no se fía de eso: solo acepta lo que está en su propio catálogo
  firmado, con ese tamaño exacto, y vuelve a comprobar el SHA-256 al copiarlo.
  Un fichero dañado se borra y se dice en pantalla.
- La lista de lo mandado va al final, así NIDO no empieza con un envío a medias.
  Si el teléfono se apaga a mitad, sigue la próxima vez que abras NIDO.
- Tus chats, tu memoria y tus ajustes no se leen, no se mandan y no se borran.
  El idioma y el modelo que contesta pasan a ser los elegidos en la computadora.

Los ficheros esperan en `Android/data/team.nido.app/files/usb-import/` y se
quitan al guardarlos. Solo entran modelos, paquetes y mapas del catálogo de NIDO.

Adaptado de la instalación por USB de BOAR (MIT).
