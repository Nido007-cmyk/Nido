# Privacy policy

*Política de privacidad — versión en español más abajo.*

Last updated: 2026-12-23 (with 0.1.157). Applies to the NIDO Android app built from this repository. This page is also published at https://nido007-cmyk.github.io/Nido/

## Summary

NIDO runs on your phone. It has no accounts, no analytics, no advertising and no servers of its own. The project maintainers do not receive your chats, documents, notes, contacts or usage data, because the app never sends them anywhere.

## What stays on your phone

- Chats, notes, reminders, memories and the documents you import.
- The AI models and knowledge packs you download.
- Your NIDO identity keys and the list of phones you paired with.
- The network log (see below).
- "My people": your card (allergies, medicines, who to call), your family plan and your go bag list. Only what you write. The card can be seen by you alone unless you turn on "Show my card without unlocking NIDO": then the parts you leave ticked, and only those, are copied to the phone's encrypted store and shown under Emergency while NIDO is locked. Turning it off deletes that copy. "I'm OK" sends nothing until you tap Send.
- On-device measurements for the Execution Telemetry screen: timings, and which path each message took (handled by NIDO's router or by the AI model, and which tool). They contain no message text.
- Only if you turn it on (it is off by default): the last 50 commands NIDO's router did not recognize, so you can review them. Turning the option off deletes them.

Your chats, memory, documents and settings are stored in an encrypted database (SQLCipher), and the encryption key is kept in the Android Keystore. Downloaded AI models and knowledge packs are a different case: they are public files, not your data, so they are stored unencrypted in the app's private storage, where no other app can read them. Before a pack or a model is used, its integrity is checked against a pin: the signed catalog's, or the record written when the signed import door verified it. Android automatic cloud backup is disabled for the app.

## When NIDO uses the network

NIDO itself never uses the internet except when you start a download (the phone's own speech services are a separate case, covered under "Voice input" below):

- **AI models**, fetched from Hugging Face, with two exceptions that come from GitHub releases: the Kokoro reading voice model, from the kokoro-onnx project (its voices come from Hugging Face), and the multilingual search model (multilingual e5), from NIDO's own releases.
- **Knowledge packs, offline maps, the built-in corpus and the mascot extras**, fetched from GitHub (NIDO's own releases and repository).

Those services see your IP address and which file you requested, as with any download, and apply their own privacy policies. NIDO sends no account, identifier or content with the request. Every download is recorded in the network log inside the app (Settings › Security and privacy › Security check and network log), so you can check this yourself. The log is kept in the encrypted database and survives restarts (the latest 500 entries); up to 0.1.61 it was only kept until the app closed. It never contains your content: only the server and path the app asked for, size, time and result. One limit worth knowing: those services hand large files over to a delivery server through a redirect that happens inside the phone's download library, so the delivery server sees your IP address too, and NIDO cannot see the address the download lands on. The log shows the address that was requested, not the delivery server's.

A download you started can also resume without a new tap from you. If the connection drops, NIDO retries a few times on its own, with pauses in between, and continues from the bytes it already has; and while the setup wizard is on screen, coming back to the app retries a download that had failed. It is always the same file, from the same pinned address, inside the download you started: nothing ever starts downloading on its own, and every one of those connections is in the network log too.

## Phone-to-phone (Bluetooth and local Wi-Fi)

When you pair with another NIDO, messages travel between the two phones, end-to-end encrypted: directly, or through a friend you both know when there is no direct route (see **Friend to friend** below). Nothing passes through a server or the internet. The other person receives what you send them and can keep it.

- **Bluetooth.** While NIDO is running, it listens for your paired contacts over Bluetooth, also in the background. A nearby device that probes yours could learn that NIDO is installed. The phone that receives a connection does not reveal who it is until the other side proves it is one of your contacts. If you make your phone discoverable so another phone can find it for pairing — through Android's own dialog, or while you sit in Android's Bluetooth settings to pair the phones there — nearby Bluetooth scanners can see your phone's Bluetooth name (the one set in Android Settings, which can be a personal name) for as long as it stays discoverable, up to 5 minutes. Android's dialog does not mention the name travels too. If your Bluetooth name identifies you, change it in Android Settings before pairing.
- **Local Wi-Fi (backup route).** While you are looking for or connecting to another NIDO, it also uses your Wi-Fi network or hotspot. It announces itself on that network with a random name that changes on every start and a fixed service type, so other devices on the same network can see that a NIDO is there, but not who you are. It only accepts connections from local network addresses, never from the internet. When you leave that screen it stops announcing itself; connections already open stay.
- **NIDO hand to hand.** If you tap "Create the Wi-Fi" to give NIDO to another phone, yours creates a Wi-Fi without internet and offers on it the app, the models and the packs you have installed. Those are public files: none of your chats, documents, contacts or settings are offered. Anyone with that network's password can download them while the screen is open; when you close it, the network turns off. You can also do it on a Wi-Fi you both already use. Android asks for permission to create the network ("nearby Wi-Fi devices", or location up to Android 12); NIDO doesn't read where you are for this.
- **Who is calling.** Since 0.1.49 the **Private hello** is on by default: when calling a contact whose NIDO supports it (0.1.45 or later), the first messages are sealed and nobody nearby can see who is calling. With a contact on an older NIDO, or one paired before 0.1.49 that has not connected since 0.1.45, the calling phone still sends its NIDO public key in clear in the first message. Someone recording nearby could then recognise the same phone across connections, without being able to read any message.
- **Message size.** Messages are padded to fixed sizes before encryption, so their length does not reveal the length of what you wrote.
- **Disappearing messages.** If you set a timer in a chat, new messages are deleted from both phones when it runs out (for the sender, counted from sending; for the receiver, from when they see it). Deleted messages are overwritten inside the encrypted database. A timer cannot stop someone from photographing the screen with another camera, and an older NIDO on the other side ignores it.
- **New key per message (on by default since 0.1.49).** When both phones have it, each message uses its own key and each connection also uses ML-KEM-768, a quantum-resistant algorithm.
- **Friend to friend (message relay).** If one of your messages cannot reach its contact directly, NIDO can hand it to another contact you both have, who carries it in a sealed envelope until it can be passed on. The envelope is encrypted end to end: whoever carries it cannot read it or change it, and it is deleted when it is delivered or after 72 hours at the most. A phone that carries envelopes holds at most 200 of them, and 2 MB in total. Disappearing messages never travel this way. Carrying other people's envelopes is off by default: you turn it on in the "Friend to friend" card in the NIDO tab. Sending your own messages this way is on by default, and the same card turns it off; off, your messages only travel directly, and one that cannot get through stays on your phone.
- **Sharing packs with a contact.** From the Packs tab you can send a knowledge pack you already have to one of your contacts, over the same encrypted phone-to-phone channel. The receiving phone checks the pack's SHA-256 hash before importing it. It only happens when you tap to share, and it never uses the internet.

Every local Wi-Fi connection also appears in the network log.

## Voice input

If you download the Whisper speech model (about 148 MB, from Settings), dictation uses it first: the audio is recorded to a temporary file, turned into text on your phone and deleted after the session, and never leaves the phone. Without that model, by default, voice dictation only works with a speech recognizer that runs on your phone (Android 12 or later, when the phone has one), so the audio never leaves it. If your phone only has the system speech service (Google's or the manufacturer's), dictation stays off unless you turn off Settings › Voice › "On-device recognition only". That service may send your audio over the internet and process it according to its own policy.

Conversation mode (the Conversation chip in the chat) uses this same dictation, with the same rules: it listens, stops recording by itself when you finish speaking, answers out loud and listens again, and it adds no network use of its own. It never listens while it speaks, and it stops when you tap End, say "stop", stay silent twice in a row, leave the chat or the app, or when an answer needs a tap on the screen. If you end it while it is still starting to listen, the recording that was about to start is stopped and its audio deleted.

Read aloud uses the Kokoro voice if you download it (Settings › Voice: the Kokoro model, about 177 MB, and the voice for your language, about half a megabyte): the text is turned into sound on your phone and never leaves it. Without it, or when it does not fit in the memory free at that moment, or when it fails, read aloud uses the system voice. NIDO skips the voices the engine marks as network voices and prefers the ones that run on the phone. Not every engine says which is which: with one that doesn't, the voice it uses may send the text over the internet (Settings › Voice explains how NIDO chooses among its voices).

## Permissions

- **Bluetooth and nearby devices**: pairing and messaging between phones.
- **Internet**: the downloads you start (AI models, knowledge packs and offline maps). This is the permission that lets NIDO reach the internet at all, and those downloads are the only thing it is used for. Android grants it at install, with no dialog.
- **Network state and local Wi-Fi**: reading the state of the network and joining the local multicast group, so two NIDOs on the same Wi-Fi or hotspot can find each other for the backup route above. Android grants these at install too, with no dialog.
- **Display over other apps is blocked**: on Android 12 and later NIDO asks the system to hide other apps' overlays while it is on screen, so nobody can draw a fake button over a confirmation.
- **Location, only while Map and compass is open or when you ask for it in the chat** ("where am I", "nearest hospital", "take me to the pharmacy"): to show where you are on a map you downloaded. NIDO uses the phone's GPS by satellite only: it asks for no network location and no assisted-GPS data. Your position stays in memory on the phone while that screen is open: it is not sent anywhere, not saved and not written to any log. In the chat NIDO reads it once, and only the answer you asked for stays in that conversation, encrypted on your phone like the rest. Searching the map, the place you are going to and the route to it are worked out on the phone too, and stay in memory only while the guidance is on: nothing is sent or saved. You can refuse it and still use the downloaded maps and the compass. On older Android versions (10 and 11, and earlier), Android also requires this permission to scan for Bluetooth devices; there NIDO does not read your location for Bluetooth.
- **Microphone**: voice input, only while you hold dictation open, while conversation mode is on and NIDO is listening, or while someone takes their turn to talk in the face-to-face translator (never while NIDO speaks). What is said in the translator is not saved: it goes when you close it. The "Talk" button of the home screen widget, and the phone's assistant button if you choose NIDO as your assistant, open NIDO in conversation mode. Both do it on your tap; no other app can turn NIDO's microphone on through the widget.
- **Camera, in two places and only when you ask for it.** In "Explain this paper", when you tap "Take a photo", NIDO opens your phone's own camera app. The photo goes to NIDO's private cache, not to your gallery; it is read on the phone and deleted right after, and the text it held is gone when you close that screen. In CPR practice, if you turn the meter on: to measure the rate of your chest compressions on a cushion or manikin. Each frame is reduced on the spot to a few numbers (how much the picture moved) and dropped. No image is stored, shown or sent, and the camera turns off when the practice stops.
- **Notifications**: reminders, the optional daily summary, and a notice when a NIDO message arrives with the app in the background. None of them shows on the lock screen: you see them after unlocking the phone. The message notice never shows who wrote or what: only "New NIDO message".
- **Exact alarms**: so a reminder fires at the time you set, not when Android finds it convenient. Android asks you to allow this in its own settings screen.
- **Your phone, when you ask NIDO to use it**: to open an app by its name, NIDO reads at that moment the names of the apps in your phone's menu. It does not save that list or send it anywhere. To set an alarm, it asks your phone's clock app (Android grants this at install, with no dialog), and it cannot read or delete the alarms you already have. The flashlight, the volume and the music need no permission. One switch in Settings turns all of this off.
- **NIDO messages service**: a foreground service, with the ongoing notice "NIDO messages — Ready to receive messages from your contacts", that keeps the Bluetooth and local Wi-Fi listener alive so your contacts' messages can arrive with the app in the background. It starts the first time you open NIDO messages and accept its terms, and from then on it keeps running while the app process lives. Closing the NIDO messages screen does not stop it; deleting all data (Settings → Backups & recovery → Danger zone → Delete all data & reset app) does, and so do force-stopping or uninstalling the app. After a phone restart it stays off until you open NIDO messages again.
- **"Downloading in NIDO" service**: a foreground service, with the notice "Downloading in NIDO" and below it "The download keeps going if you switch apps.", that keeps a download you started (a model, a knowledge pack or a map) running when you leave the app. It starts with the first download and stops with the last one. Declared to Android as data sync.
- **"NIDO is answering" service**: a foreground service Android shows while the on-device model finishes an answer with the app in the background; it stops when the answer ends. Declared to Android as a special use, with that sentence as its stated purpose.
- **Battery exemption, only if you accept it**: Android's own dialog asks; without it Android freezes NIDO in the background after a while and the phone-to-phone link drops.
- **Start after reboot** (inherited from the notifications library): so scheduled reminders are re-armed after the phone restarts.
- **Vibrate** (inherited from the haptics library): the small vibration on confirmations and the panic button.
- **Fingerprint or face (biometrics)**: if your phone has a screen lock, NIDO asks Android to confirm it is you — with your fingerprint, your face, or the phone's PIN or pattern — when you open the app, and before it shows, copies or uses your backup key, restores a backup or rotates your keys. Android does the checking on its own screen: NIDO never sees, receives or stores your fingerprint or face, only Android's yes or no. It is an access gate, not extra encryption: your data is encrypted with a key in the Android Keystore whether you use it or not. If the phone has no lock set, NIDO tells you and cannot offer this gate.
- **Calendar and contacts**, if you grant them: so the agent can read them on the phone when you ask. They are not uploaded.

## Your controls

- Delete any chat, memory, document or contact from inside the app.
- Four exports can leave through Android's share sheet, always because you tap Export or Share and pick the destination yourself: your encrypted backup file, a document collection exported as JSON, the Execution Telemetry export (timings and routes only, no message text) and the model evaluation results. NIDO never sends them anywhere itself.
- Erase everything from Settings → Danger zone, or by uninstalling the app. This also deletes the local backups made from Settings; copies you saved elsewhere (Downloads, another app) are outside NIDO and stay. Text you copied to the system clipboard (for example the pairing code, which carries your name and public keys) is also outside NIDO: erasing does not clear the clipboard. The backup key is the exception: NIDO wipes it from the clipboard itself, 60 seconds after copying it if NIDO stays on screen, or when you come back to NIDO if you switched to another app first (Android does not let an app in the background clear the clipboard). If NIDO is closed before that, or on Android versions before 13, a copy can remain on the clipboard or in the keyboard's clipboard history.
- Optional panic button (Settings → Security): holding it for 3 seconds erases all NIDO data at once, without asking for a fingerprint.
- NIDO asks your keyboard not to learn from what you type in it (incognito keyboard). Major keyboards respect this; NIDO cannot force one that ignores it.
- Create an encrypted backup and keep the key yourself. If you lose the key, nobody can recover the data, including the maintainers.

## Reporting answers and contacts

Every AI answer has a **Report** button. Tapping it opens your own email app with a draft addressed to the project (the question, the answer and the app version), and once the draft opens the answer is marked as reported on your phone. NIDO does not send it: you read it, edit it and decide whether to send it. If no email app opens, nothing is marked and you can try again. The mark stays on your phone and is deleted with the chat.

In NIDO messages you can **block** any contact (nothing they send reaches you, and you cannot send to them; the conversation stays on your phone) and **report** a contact: as with answers, your email app opens with a draft that contains only the contact's name and the first characters of their public fingerprint, never your messages, and once it opens the report is marked on your phone. Before you use NIDO messages for the first time, the app shows a short terms card you have to accept.

## Children

NIDO is not directed at children under 13.

## Changes and contact

Changes to this policy are made in this file and recorded in the repository history. Questions or reports: open an issue at https://github.com/Nido007-cmyk/Nido/issues, or follow [SECURITY.md](SECURITY.md) for security matters.

---

# Política de privacidad

Última actualización: 2026-12-23 (con la 0.1.157). Aplica a la app NIDO para Android compilada desde este repositorio. Esta página también está publicada en https://nido007-cmyk.github.io/Nido/

## Resumen

NIDO funciona en tu teléfono. No tiene cuentas, ni analítica, ni publicidad, ni servidores propios. Quienes mantienen el proyecto no reciben tus chats, documentos, notas, contactos ni datos de uso, porque la app no los envía a ningún lado.

## Qué se queda en tu teléfono

- Chats, notas, recordatorios, memorias y los documentos que importas.
- Los modelos de IA y paquetes de conocimiento que descargas.
- Tus claves de identidad NIDO y la lista de teléfonos emparejados.
- Mediciones en el teléfono para la pantalla de Telemetría de ejecución: tiempos, y por qué camino fue cada mensaje (lo resolvió el enrutador de NIDO o el modelo de IA, y con qué herramienta). No contienen el texto de los mensajes.
- Solo si lo activas (viene apagado): las últimas 50 órdenes que el enrutador de NIDO no reconoció, para que puedas revisarlas. Al apagar la opción se borran.
- El registro de red (ver más abajo).
- «Los míos»: tu ficha (alergias, medicinas, a quién llamar), el plan de tu familia y la lista de la mochila. Solo lo que tú escribas. La ficha la ves solo tú, salvo que enciendas «Enseñar mi ficha sin desbloquear NIDO»: entonces las partes que dejes marcadas, y solo esas, se copian al almacén cifrado del teléfono y se ven en Emergencia con NIDO bloqueado. Al apagarlo se borra esa copia. «Estoy bien» no envía nada hasta que tocas Enviar.

Tus chats, tu memoria, tus documentos y tus ajustes se guardan en una base de datos cifrada (SQLCipher), y la clave de cifrado se guarda en el Keystore de Android. Los modelos de IA y los packs de conocimiento descargados son otra cosa: son archivos públicos, no datos tuyos, así que se guardan sin cifrar en el almacenamiento privado de la app, donde ninguna otra app puede leerlos. Antes de usar un pack o un modelo, su integridad se comprueba contra un pin: el del catálogo firmado, o el asiento que se escribió cuando la puerta de importación firmada lo verificó. El respaldo automático en la nube de Android está desactivado para la app.

## Cuándo usa NIDO la red

NIDO por su cuenta nunca usa internet salvo cuando tú inicias una descarga (los servicios de voz del propio teléfono son otro caso, explicado abajo en «Entrada por voz»):

- **Modelos de IA**, desde Hugging Face, con dos excepciones que bajan de releases de GitHub: el modelo de la voz de lectura Kokoro, del proyecto kokoro-onnx (sus voces, de Hugging Face), y el modelo de búsqueda multilingüe (el e5 multilingüe), de las releases del propio NIDO.
- **Paquetes de conocimiento, mapas sin red, el corpus integrado y los complementos de la mascota**, desde GitHub (las releases y el repositorio del propio NIDO).

Esos servicios ven tu dirección IP y qué archivo pediste, como en cualquier descarga, y aplican sus propias políticas de privacidad. NIDO no envía ninguna cuenta, identificador ni contenido con la petición. Cada conexión queda anotada en el registro de red dentro de la app (Ajustes › Seguridad y privacidad › Comprobación de seguridad y registro de red), para que puedas comprobarlo. El registro se guarda en la base cifrada y sobrevive a los reinicios (las últimas 500 entradas); hasta 0.1.61 solo duraba hasta cerrar la app. Nunca contiene tu contenido: solo el servidor y la ruta, el tamaño, la hora y el resultado.

Una descarga que iniciaste también puede reanudarse sin que toques nada. Si la conexión se corta, NIDO lo reintenta solo unas cuantas veces, con pausas entre intento e intento, y sigue desde los bytes que ya tiene; y mientras el asistente de configuración está en pantalla, volver a la app reintenta una descarga que había fallado. Es siempre el mismo archivo y la misma dirección fijada, dentro de la descarga que tú iniciaste: nada empieza a descargarse solo, y cada una de esas conexiones queda también en el registro de red.

## De teléfono a teléfono (Bluetooth y Wi-Fi local)

Cuando te emparejas con otro NIDO, los mensajes viajan entre los dos teléfonos, cifrados de extremo a extremo: directamente, o por un amigo que los dos tengan cuando no haya ruta directa (ver **De amigo en amigo**, más abajo). Nada pasa por un servidor ni por internet. La otra persona recibe lo que le envías y puede conservarlo.

- **Bluetooth.** Mientras NIDO está en marcha, espera a tus contactos emparejados por Bluetooth, también en segundo plano. Un dispositivo cercano que consulte el tuyo podría saber que tienes NIDO instalado. El teléfono que recibe una conexión no dice quién es hasta que el otro demuestra ser uno de tus contactos. Si haces tu teléfono descubrible para que otro pueda encontrarlo al emparejar —con el diálogo del propio Android, o mientras estás en los ajustes de Bluetooth de Android para emparejar allí los teléfonos—, cualquier escáner Bluetooth cercano puede ver el nombre Bluetooth de tu teléfono (el que tengas en Ajustes de Android, que puede ser un nombre personal) mientras siga descubrible, hasta 5 minutos. El diálogo de Android no dice que el nombre también viaja. Si tu nombre Bluetooth te identifica, cámbialo en Ajustes de Android antes de emparejar.
- **Wi-Fi local (ruta de respaldo).** Mientras buscas o te conectas a otro NIDO, también usa tu red Wi-Fi o el punto de acceso. Se anuncia en esa red con un nombre aleatorio que cambia en cada arranque y un tipo de servicio fijo: otros dispositivos de la misma red pueden ver que hay un NIDO, pero no quién eres. Solo acepta conexiones de direcciones de la red local, nunca de internet. Al salir de esa pantalla deja de anunciarse; las conexiones ya abiertas siguen.
- **NIDO de mano en mano.** Si tocas «Crear la Wi-Fi» para pasarle NIDO a otro teléfono, el tuyo crea una Wi-Fi sin internet y ofrece en ella la app, los modelos y los paquetes que tienes instalados. Son archivos públicos: no se ofrece ningún chat, documento, contacto ni ajuste tuyo. Quien tenga la clave de esa red puede descargarlos mientras la pantalla está abierta; al cerrarla, la red se apaga. También puede hacerse en una Wi-Fi en la que ya están los dos. Android pide permiso para crear la red («dispositivos Wi-Fi cercanos», o la ubicación hasta Android 12); NIDO no mira dónde estás para esto.
- **Quién llama.** Desde 0.1.49 el **Saludo privado** viene activado: al llamar a un contacto cuyo NIDO lo soporta (0.1.45 o posterior), los primeros mensajes van sellados y nadie cerca puede ver quién llama. Con un contacto que tenga un NIDO más viejo, o uno emparejado antes de 0.1.49 que no se haya conectado desde 0.1.45, el teléfono que llama todavía manda su clave pública de NIDO en claro en el primer mensaje. Alguien que grabe cerca podría entonces reconocer el mismo teléfono de una conexión a otra, sin poder leer ningún mensaje.
- **Tamaño de los mensajes.** Los mensajes se rellenan hasta tamaños fijos antes de cifrarse, así su longitud no revela la de lo que escribiste.
- **Mensajes temporales.** Si pones un temporizador en un chat, los mensajes nuevos se borran de los dos teléfonos al vencer (para quien envía, desde que lo envía; para quien recibe, desde que lo ve). Los mensajes borrados se sobrescriben dentro de la base cifrada. Un temporizador no impide que alguien fotografíe la pantalla con otra cámara, y un NIDO anterior del otro lado lo ignora.
- **Clave nueva por mensaje (activada por defecto desde 0.1.49).** Cuando los dos teléfonos la tienen, cada mensaje usa su propia clave y cada conexión usa además ML-KEM-768, un algoritmo resistente a ordenadores cuánticos.
- **De amigo en amigo (relevo de mensajes).** Si un mensaje tuyo no puede llegar directamente a su contacto, NIDO puede entregarlo a otro contacto que los dos tengan, que lo lleva en un sobre sellado hasta poder pasarlo. El sobre va cifrado de extremo a extremo: quien lo lleva no puede leerlo ni cambiarlo, y se borra al entregarse o a las 72 horas como mucho. Un teléfono que lleva sobres guarda como máximo 200, y 2 MB en total. Los mensajes temporales nunca viajan así. Llevar sobres de otros viene apagado: lo activas en la tarjeta «De amigo en amigo» de la pestaña NIDO. Enviar tus mensajes así viene activado, y la misma tarjeta lo apaga; apagado, tus mensajes solo viajan directos, y el que no pueda salir se queda en tu teléfono.
- **Compartir packs con un contacto.** Desde la pestaña de Packs puedes enviar un paquete de conocimiento que ya tienes a uno de tus contactos, por el mismo canal cifrado de teléfono a teléfono. El teléfono que lo recibe comprueba el hash SHA-256 del paquete antes de importarlo. Solo ocurre cuando tocas para compartir, y nunca usa internet.

Cada conexión por Wi-Fi local también aparece en el registro de red.

## Entrada por voz

Si descargas el modelo de voz Whisper (unos 148 MB, desde Ajustes), el dictado lo usa primero: el audio se graba en un archivo temporal, se pasa a texto en tu teléfono y se borra al terminar la sesión, y nunca sale del teléfono. Sin ese modelo, por defecto, el dictado solo funciona con un reconocedor de voz que trabaja en tu teléfono (Android 12 o posterior, si el teléfono lo tiene), así que el audio no sale de él. Si tu teléfono solo tiene el servicio de voz del sistema (de Google o del fabricante), el dictado queda apagado salvo que apagues Ajustes › Voz › «Solo reconocimiento en el teléfono». Ese servicio puede mandar tu audio a internet y tratarlo según su propia política.

El modo conversación (el chip Conversación del chat) usa este mismo dictado, con las mismas reglas: escucha, deja de grabar solo cuando terminas de hablar, responde en voz alta y vuelve a escuchar, y no usa la red por su cuenta. Nunca escucha mientras habla, y se cierra cuando tocas Terminar, dices «terminar», te quedas callado dos veces seguidas, sales del chat o de la app, o una respuesta necesita un toque en la pantalla. Si la cierras mientras aún empieza a escuchar, la grabación que iba a empezar se para y su audio se borra.

La lectura en voz alta usa la voz Kokoro si la descargas (Ajustes › Voz: el modelo Kokoro, unos 177 MB, y la voz de tu idioma, de medio mega): el texto se convierte en sonido en tu teléfono y nunca sale de él. Sin ella, o si no cabe en la memoria libre en ese momento, o si falla, la lectura usa la voz del sistema. NIDO descarta las voces que el motor marca como de red y prefiere las que funcionan en el teléfono. No todos los motores dicen cuál es cuál: con uno que no lo dice, la voz que use puede mandar el texto a internet (Ajustes › Voz explica cómo elige NIDO entre sus voces).

## Permisos

- **Bluetooth y dispositivos cercanos**: emparejar y enviar mensajes entre teléfonos.
- **Internet**: las descargas que inicias (modelos de IA, paquetes de conocimiento y mapas sin red). Es el permiso que permite a NIDO llegar a internet, y solo se usa para esas descargas. Android lo concede al instalar, sin diálogo.
- **Estado de la red y Wi-Fi local**: leer el estado de la red y unirse al grupo multicast local, para que dos NIDO en el mismo Wi-Fi o punto de acceso puedan encontrarse por la ruta de respaldo. Android también los concede al instalar, sin diálogo.
- **Superposiciones bloqueadas**: en Android 12 y posteriores NIDO pide al sistema ocultar las capas de otras apps mientras está en pantalla, para que nadie pueda dibujar un botón falso sobre una confirmación.
- **Ubicación, solo con Mapa y brújula abierto o cuando la pides en el chat** («¿dónde estoy?», «el hospital más cercano», «llévame a la farmacia»): para mostrar dónde estás en un mapa que descargaste. NIDO usa el GPS del teléfono solo por satélites: no pide ubicación por red ni datos de GPS asistido. Tu posición se queda en la memoria del teléfono mientras esa pantalla está abierta: no se envía a ningún sitio, no se guarda y no se escribe en ningún registro. En el chat, NIDO la lee una sola vez y solo queda la respuesta que pediste en esa conversación, cifrada en tu teléfono como el resto. Buscar en el mapa, el lugar al que vas y la ruta hasta él también se calculan en el teléfono y solo están en la memoria mientras la guía está activa: no se envía ni se guarda nada. Puedes negarla y seguir usando los mapas descargados y la brújula. En versiones antiguas de Android (10 y 11, y anteriores), Android además exige este permiso para buscar dispositivos Bluetooth; ahí NIDO no lee tu ubicación para el Bluetooth.
- **Micrófono**: entrada por voz, solo mientras dictas, con el modo conversación abierto mientras NIDO te escucha, o cuando alguien toma su turno en el traductor cara a cara (nunca mientras NIDO habla). Lo que se dice en el traductor no se guarda: se va al cerrarlo. El botón «Hablar» del widget de la pantalla de inicio, y el botón del asistente del teléfono si eliges a NIDO como asistente, abren NIDO en modo conversación. Los dos lo hacen cuando tú tocas; ninguna otra app puede encender el micrófono de NIDO por el widget.
- **Cámara, en dos sitios y solo cuando tú lo pides.** En «Explícame este papel», al tocar «Hacer una foto», NIDO abre la aplicación de cámara de tu teléfono. La foto va a la caché privada de NIDO, no a tu galería; se lee en el teléfono y se borra enseguida, y el texto que tenía se va al cerrar esa pantalla. En la práctica de RCP, si activas el medidor: para medir el ritmo de tus compresiones sobre un cojín o un maniquí. Cada fotograma se reduce al momento a unos pocos números (cuánto se movió la imagen) y se descarta. Ninguna imagen se guarda, se muestra ni se envía, y la cámara se apaga cuando la práctica se detiene.
- **Notificaciones**: recordatorios, el resumen diario si lo activas y un aviso cuando llega un mensaje NIDO con la app en segundo plano. Ninguno sale en la pantalla de bloqueo: los ves al desbloquear el teléfono. El aviso de mensaje nunca muestra quién escribe ni qué: solo «Nuevo mensaje NIDO».
- **Alarmas exactas**: para que un recordatorio suene a la hora que fijaste, no cuando Android lo crea oportuno. Android te pide permitirlo en su propia pantalla de ajustes.
- **Tu teléfono, cuando le pides a NIDO que lo use**: para abrir una app por su nombre, NIDO lee en ese momento los nombres de las apps del menú de tu teléfono. No guarda esa lista ni la envía a ningún sitio. Para poner una alarma se lo pide a la app de reloj (Android lo concede al instalar, sin diálogo), y no puede leer ni borrar las alarmas que ya tengas. La linterna, el volumen y la música no necesitan permiso. Un interruptor en Ajustes lo apaga todo.
- **Servicio de Mensajes NIDO**: un servicio en primer plano, con el aviso fijo «Mensajes NIDO — Listo para recibir mensajes de tus contactos», que mantiene viva la escucha por Bluetooth y Wi-Fi local para que los mensajes de tus contactos lleguen con la app en segundo plano. Arranca la primera vez que abres Mensajes NIDO y aceptas sus condiciones, y desde entonces sigue en marcha mientras viva el proceso de la app. Cerrar la pantalla de Mensajes NIDO no lo detiene; eliminar todos los datos (Ajustes → Respaldos y recuperación → Zona de peligro → Eliminar todos los datos y restablecer) sí, igual que forzar la detención o desinstalar la app. Tras reiniciar el teléfono queda apagado hasta que vuelves a abrir Mensajes NIDO.
- **Servicio «Descargando en NIDO»**: un servicio en primer plano, con el aviso «Descargando en NIDO» y debajo «La descarga sigue aunque cambies de app.», que mantiene en marcha una descarga que iniciaste (un modelo, un paquete de conocimiento o un mapa) cuando sales de la app. Empieza con la primera descarga y para con la última. Declarado ante Android como sincronización de datos.
- **Servicio «NIDO está respondiendo»**: un servicio en primer plano que Android muestra mientras el modelo del teléfono termina una respuesta con la app en segundo plano; se detiene cuando la respuesta acaba. Declarado ante Android como uso especial, con esa frase como finalidad escrita.
- **Exención de batería, solo si la aceptas**: lo pide un diálogo del propio Android; sin él, Android congela NIDO en segundo plano al rato y el enlace entre teléfonos se corta.
- **Arranque tras reiniciar** (heredado de la librería de notificaciones): para que los recordatorios programados se rearmen después de reiniciar el teléfono.
- **Vibración** (heredada de la librería de háptica): la vibración breve en las confirmaciones y el botón de pánico.
- **Huella o rostro (biometría)**: si tu teléfono tiene bloqueo de pantalla, NIDO pide a Android que confirme que eres tú —con tu huella, tu rostro o el PIN o patrón del teléfono— al abrir la app, y antes de mostrar, copiar o usar tu clave de respaldo, restaurar un respaldo o rotar tus claves. La comprobación la hace Android en su propia pantalla: NIDO nunca ve, recibe ni guarda tu huella ni tu rostro, solo el sí o el no de Android. Es una puerta de acceso, no un cifrado extra: tus datos se cifran con una clave del Keystore de Android la uses o no. Si el teléfono no tiene ningún bloqueo puesto, NIDO te avisa y no puede ofrecer esta puerta.
- **Calendario y contactos**, si los concedes: para que el agente los lea en el teléfono cuando se lo pides. No se suben a ningún lado.

## Tus controles

- Borra cualquier chat, memoria, documento o contacto desde la app.
- Cuatro exportaciones pueden salir por la hoja de compartir de Android, siempre porque tocas Exportar o Compartir y eliges tú el destino: tu archivo de respaldo cifrado, una colección de documentos exportada como JSON, la exportación de la Telemetría de ejecución (solo tiempos y rutas, sin texto de mensajes) y los resultados de la evaluación de modelos. NIDO nunca los envía por su cuenta.
- Borra todo desde Ajustes → Zona de peligro, o desinstalando la app. Eso borra también los respaldos locales hechos desde Ajustes; las copias que guardaste fuera (Descargas, otra app) quedan fuera de NIDO y siguen ahí. El texto que copiaste al portapapeles del sistema (por ejemplo el código de emparejamiento, que lleva tu nombre y tus claves públicas) también queda fuera de NIDO: el borrado no limpia el portapapeles. La llave del respaldo es la excepción: NIDO la borra del portapapeles por sí mismo, 60 segundos después de copiarla si NIDO sigue en pantalla, o al volver a NIDO si antes pasaste a otra app (Android no deja que una app en segundo plano limpie el portapapeles). Si NIDO se cierra antes, o en versiones de Android anteriores a la 13, puede quedar una copia en el portapapeles o en el historial del teclado.
- Botón de pánico opcional (Ajustes → Seguridad): mantenerlo 3 segundos borra todos los datos de NIDO de una vez, sin pedir huella.
- NIDO pide a tu teclado que no aprenda de lo que escribes en la app (teclado incógnito). Los teclados principales lo respetan; NIDO no puede obligar a uno que lo ignore.
- Crea un respaldo cifrado y guarda tú la clave. Si pierdes la clave, nadie puede recuperar los datos, tampoco quienes mantienen el proyecto.

## Reportar respuestas y denunciar contactos

Cada respuesta de la IA tiene un botón **Reportar**. Al tocarlo se abre tu propia app de correo con un borrador dirigido al proyecto (la pregunta, la respuesta y la versión de la app) y, cuando el borrador se abre, la respuesta queda marcada como reportada en tu teléfono. NIDO no lo envía: tú lo lees, lo editas y decides si lo mandas. Si no se abre ninguna app de correo, no se marca nada y puedes volver a intentarlo. La marca se queda en tu teléfono y se borra con el chat.

En Mensajes NIDO puedes **bloquear** a cualquier contacto (nada de lo que envíe te llega, y tú no puedes enviarle nada; la conversación se queda en tu teléfono) y **denunciar** a un contacto: como con las respuestas, tu app de correo se abre con un borrador que solo lleva el nombre del contacto y los primeros caracteres de su huella pública, nunca tus mensajes, y cuando se abre la denuncia queda marcada en tu teléfono. Antes de usar Mensajes NIDO por primera vez, la app enseña una tarjeta corta de condiciones que tienes que aceptar.

## Menores

NIDO no está dirigido a menores de 13 años.

## Cambios y contacto

Los cambios a esta política se hacen en este archivo y quedan en el historial del repositorio. Preguntas o reportes: abre un issue en https://github.com/Nido007-cmyk/Nido/issues, o sigue [SECURITY.md](SECURITY.md) para temas de seguridad.
