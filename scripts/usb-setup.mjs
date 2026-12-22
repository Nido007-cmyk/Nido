#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 BOAR contributors (original scripts/usb-setup.mjs)
 * Copyright (c) 2026 NIDO contributors (modifications)
 * See LICENSE file for details.
 */

// Prepara un teléfono con NIDO sin que se conecte nunca a internet: esta
// computadora baja lo que elijas, lo comprueba y lo manda por el cable USB.
// La mitad del teléfono es src/models/usbImport.ts. Guía: docs/USB_SETUP.md.
//
//   node scripts/usb-setup.mjs                      (pregunta todo, en es/en/pt)
//   node scripts/usb-setup.mjs --list               (lo que se puede mandar)
//   node scripts/usb-setup.mjs --yes [--language es|en|pt] [--add <id>]…
//        [--install | --apk <fichero.apk>] [--serial <id>] [--downloads <carpeta>]
//
// No hace falta `npm install`: solo Node y adb. Lee el catálogo y las reglas de
// la propia app (src/models, src/rag), así que recomienda lo mismo que NIDO.
// Nada de aquí desinstala NIDO ni borra datos del teléfono.

import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PKG = "team.nido.app";
const FILES = `/sdcard/Android/data/${PKG}/files`;
const DIR = `${FILES}/usb-import`;
/** La primera versión que recibe por USB. */
export const FIRST_VERSION = "0.1.157";
/** La huella de la firma de NIDO (docs/SIGNING.md). */
export const SIGNER = "4B:D7:3B:2F:31:CE:7E:66:FF:3E:2C:03:CD:2F:F4:4E:AB:B3:8D:C9:E6:EE:F1:78:D8:AD:77:95:B5:01:60:CF";
/** Lo que el teléfono deja libre al terminar (USB_SPACE_MARGIN en la app). */
export const MARGIN = 500 * 1024 * 1024;

class Stop extends Error {}
const stop = (message) => {
  throw new Stop(message);
};

// ---- Lo que se dice, en los tres idiomas -----------------------------------------------------------------------------

export const TEXT = {
  es: {
    title: "NIDO por USB: un teléfono listo sin conectarlo nunca a internet",
    intro: "Esta computadora baja lo que elijas, lo comprueba y se lo manda al teléfono por el cable.",
    no: "n",
    yes: "s",
    phone: "El teléfono",
    noAdb: "Falta adb, la herramienta con la que una computadora habla con un Android. Instálala y empieza de nuevo:\n  Windows   winget install Google.PlatformTools\n  macOS     brew install android-platform-tools\n  Linux     sudo apt install adb   (Fedora: sudo dnf install android-tools)",
    noPhone: "No veo ningún teléfono. En el teléfono:\n  1. Ajustes, Acerca del teléfono: toca «Número de compilación» siete veces.\n  2. Ajustes, Sistema, Opciones para desarrolladores: activa «Depuración por USB».\n  3. Conéctalo a esta computadora con un cable que pase datos.",
    unauthorized: "El teléfono pregunta si confías en esta computadora. Desbloquéalo y toca «Permitir».",
    lookAgain: "Pulsa Enter para volver a mirar (Ctrl+C para salir).",
    whichPhone: "¿Cuál?",
    manyPhones: "Hay más de un teléfono conectado: di cuál con --serial (salen con `adb devices`).",
    facts: (m, a, ram, free) => `${m}, Android ${a}, ${ram} de memoria, ${free} libres`,
    oldAndroid: (a) => `Este teléfono tiene Android ${a}. NIDO recibe por USB desde Android 11, donde ninguna otra app puede escribir en su carpeta.`,
    app: "NIDO en el teléfono",
    has: (v) => `Tiene NIDO ${v}.`,
    hasNot: "Todavía no tiene NIDO.",
    tooOld: (v) => `Tiene NIDO ${v}, que aún no recibe por USB: hace falta la ${FIRST_VERSION} o una posterior. Al actualizar no se pierde nada.`,
    download: "Bajar e instalar la última versión publicada",
    ownApk: "Instalar un fichero .apk que ya tengo",
    apkPath: "¿Dónde está el fichero .apk?",
    needsApp: "Instala NIDO primero, o usa --install (la última publicada) o --apk <fichero>.",
    noFile: (f) => `No existe ${f}`,
    installing: "Instalando. Mira el teléfono: puede pedirte permiso.",
    installed: (v) => `NIDO ${v} instalado.`,
    otherSigner: "El NIDO de este teléfono lleva otra firma, así que este no lo puede actualizar. Si es una compilación tuya, instala tu propia versión nueva.",
    refused: "El teléfono no dejó instalar. Vuelve a intentarlo mirando la pantalla: algunos preguntan solo unos segundos.\n  En Xiaomi, Redmi y POCO activa antes «Instalar vía USB» en las opciones para desarrolladores.",
    noRoomApk: "No hay sitio en el teléfono para instalar NIDO. Libera espacio y vuelve a intentarlo.",
    installFailed: (e) => `No se pudo instalar: ${e}`,
    noRelease: "No pude leer la lista de versiones publicadas. Baja el .apk tú y usa --apk <fichero>.",
    signed: "La firma es la oficial de NIDO.",
    notSigned: "Ojo: este NIDO no lleva la firma oficial. Es normal si lo compilaste tú; si no, desinstálalo y pon el publicado.",
    what: "Qué mandar",
    legend: "Lo marcado con ✓ es lo recomendado para este teléfono.",
    groups: { llm: "Modelos que escriben las respuestas", corpus: "Para saber más", map: "Mapas", extra: "Voz y fotos" },
    always: (n) => `El buscador (${n}) va siempre: sin él, NIDO no encuentra nada en su biblioteca.`,
    pick: "Enter para lo recomendado, o los números que quieras (por ejemplo 1,8,11-13):",
    badPick: (p) => `«${p}» no está en la lista.`,
    needsModel: "Elige al menos un modelo: NIDO todavía no tiene ninguno.",
    unknownId: (id) => `${id} no está en el catálogo (míralo con --list).`,
    summary: "Resumen",
    total: "En total",
    room: (n, f) => `El teléfono necesita ${n} libres mientras guarda todo; tiene ${f}.`,
    noRoom: (n) => `No cabe: libera ${n} en el teléfono o elige menos.`,
    go: "¿Lo bajo y lo mando?",
    nothing: "No se mandó nada.",
    downloading: "Bajar y comprobar",
    ready: (n) => `${n}: ya estaba bajado y está bien`,
    fetching: (n, s) => `${n} (${s})`,
    badDownload: (n) => `${n} no se bajó bien. Vuelve a empezar: sigue donde iba.`,
    damaged: (n) => `${n} llegó dañado y se borró. Vuelve a empezar para bajarlo otra vez.`,
    sending: "Mandar al teléfono",
    openFirst: "Abriendo NIDO una vez, para que cree su carpeta…",
    neverOpened: "NIDO no se abrió en el teléfono. Ábrelo tú una vez y vuelve a empezar.",
    cantWrite: "El teléfono no me deja escribir en la carpeta de NIDO.",
    sendFailed: (n) => `Se cortó al mandar ${n}. Vuelve a empezar: sigue donde iba.`,
    taking: "NIDO lo guarda",
    unlock: "NIDO está abierto en el teléfono. Desbloquéalo y déjalo en pantalla hasta que termine.",
    waiting: "NIDO todavía no empieza: mira si espera tu huella o tu PIN.",
    gaveUp: "NIDO lleva 15 minutos sin decir nada. Los ficheros ya están en el teléfono: los guarda en cuanto lo abras.",
    copying: (n, d, t) => `guardando ${n}: ${d} de ${t}`,
    indexing: "preparando la biblioteca",
    failedRoom: (n) => `NIDO se quedó sin sitio: necesita ${n} libres. Borra algo del teléfono y toca «Intentar otra vez» en NIDO.`,
    failed: (e) => `NIDO no pudo terminar: ${e}. En el teléfono, toca «Intentar otra vez».`,
    leftOut: "No entraron estos ficheros. Vuelve a empezar para mandarlos otra vez:",
    done: "Listo. NIDO ya tiene lo que necesita: puedes desconectar el cable y poner el modo avión.",
    clean: (s) => `¿Borro los ${s} bajados en esta computadora? Guardados sirven para preparar otro teléfono.`,
    kept: (d) => `Se quedan en ${d}`,
    cleaned: "Borrados.",
    stopped: "Se detuvo: ",
    oldNode: (v) => `Hace falta Node 22.18 o posterior; esta computadora tiene ${v}. Instálalo desde nodejs.org.`,
    voice: "Voz natural",
    photos: "Preguntar sobre fotos",
    photosWith: (m) => `Preguntar sobre fotos con ${m}`,
  },
  en: {
    title: "NIDO over USB: a phone that's ready without ever going online",
    intro: "This computer downloads what you pick, checks it and sends it to the phone over the cable.",
    no: "n",
    yes: "y",
    phone: "The phone",
    noAdb: "adb is missing: it's the tool a computer uses to talk to an Android phone. Install it and start again:\n  Windows   winget install Google.PlatformTools\n  macOS     brew install android-platform-tools\n  Linux     sudo apt install adb   (Fedora: sudo dnf install android-tools)",
    noPhone: "I can't see a phone. On the phone:\n  1. Settings, About phone: tap \"Build number\" seven times.\n  2. Settings, System, Developer options: turn on \"USB debugging\".\n  3. Plug it into this computer with a cable that carries data.",
    unauthorized: "The phone is asking if you trust this computer. Unlock it and tap \"Allow\".",
    lookAgain: "Press Enter to look again (Ctrl+C to quit).",
    whichPhone: "Which one?",
    manyPhones: "More than one phone is connected: say which with --serial (`adb devices` lists them).",
    facts: (m, a, ram, free) => `${m}, Android ${a}, ${ram} of memory, ${free} free`,
    oldAndroid: (a) => `This phone runs Android ${a}. NIDO takes files over USB from Android 11 on, where no other app can write to its folder.`,
    app: "NIDO on the phone",
    has: (v) => `It has NIDO ${v}.`,
    hasNot: "It doesn't have NIDO yet.",
    tooOld: (v) => `It has NIDO ${v}, which can't take files over USB yet: it needs ${FIRST_VERSION} or later. Updating keeps everything.`,
    download: "Download and install the latest published version",
    ownApk: "Install an .apk file I already have",
    apkPath: "Where is the .apk file?",
    needsApp: "Install NIDO first, or use --install (the latest published one) or --apk <file>.",
    noFile: (f) => `${f} doesn't exist`,
    installing: "Installing. Watch the phone: it may ask for permission.",
    installed: (v) => `NIDO ${v} installed.`,
    otherSigner: "The NIDO on this phone is signed with another key, so this one can't update it. If it's a build of your own, install your own newer version.",
    refused: "The phone didn't allow the install. Try again while watching the screen: some phones only ask for a few seconds.\n  On Xiaomi, Redmi and POCO, first turn on \"Install via USB\" in the developer options.",
    noRoomApk: "The phone has no room to install NIDO. Free some space and try again.",
    installFailed: (e) => `Couldn't install: ${e}`,
    noRelease: "I couldn't read the list of published versions. Download the .apk yourself and use --apk <file>.",
    signed: "The signature is NIDO's official one.",
    notSigned: "Careful: this NIDO doesn't carry the official signature. That's expected if you built it; if not, uninstall it and install the published one.",
    what: "What to send",
    legend: "Marked with ✓: recommended for this phone.",
    groups: { llm: "Models that write the answers", corpus: "To know more", map: "Maps", extra: "Voice and photos" },
    always: (n) => `The search model (${n}) always goes: without it NIDO can't find anything in its library.`,
    pick: "Enter for the recommended ones, or the numbers you want (for example 1,8,11-13):",
    badPick: (p) => `"${p}" isn't on the list.`,
    needsModel: "Pick at least one model: NIDO doesn't have one yet.",
    unknownId: (id) => `${id} isn't in the catalogue (see --list).`,
    summary: "Summary",
    total: "Total",
    room: (n, f) => `The phone needs ${n} free while it puts everything away; it has ${f}.`,
    noRoom: (n) => `It doesn't fit: free ${n} on the phone or pick less.`,
    go: "Download it and send it?",
    nothing: "Nothing was sent.",
    downloading: "Download and check",
    ready: (n) => `${n}: already downloaded, and it's good`,
    fetching: (n, s) => `${n} (${s})`,
    badDownload: (n) => `${n} didn't download completely. Start again: it picks up where it was.`,
    damaged: (n) => `${n} arrived damaged and was deleted. Start again to download it once more.`,
    sending: "Send to the phone",
    openFirst: "Opening NIDO once, so it creates its folder…",
    neverOpened: "NIDO didn't open on the phone. Open it once yourself and start again.",
    cantWrite: "The phone won't let me write to NIDO's folder.",
    sendFailed: (n) => `Sending ${n} was cut off. Start again: it picks up where it was.`,
    taking: "NIDO puts it away",
    unlock: "NIDO is open on the phone. Unlock it and keep it on screen until it finishes.",
    waiting: "NIDO hasn't started yet: check whether it's waiting for your fingerprint or PIN.",
    gaveUp: "NIDO has said nothing for 15 minutes. The files are already on the phone: it takes them in when you open it.",
    copying: (n, d, t) => `saving ${n}: ${d} of ${t}`,
    indexing: "setting up the library",
    failedRoom: (n) => `NIDO ran out of room: it needs ${n} free. Delete something from the phone and tap "Try again" in NIDO.`,
    failed: (e) => `NIDO couldn't finish: ${e}. On the phone, tap "Try again".`,
    leftOut: "These files didn't get in. Start again to send them once more:",
    done: "Done. NIDO has what it needs: you can unplug the cable and turn on airplane mode.",
    clean: (s) => `Delete the ${s} downloaded on this computer? Kept, they set up another phone.`,
    kept: (d) => `They stay in ${d}`,
    cleaned: "Deleted.",
    stopped: "Stopped: ",
    oldNode: (v) => `This needs Node 22.18 or later; this computer has ${v}. Install it from nodejs.org.`,
    voice: "Natural voice",
    photos: "Ask about photos",
    photosWith: (m) => `Ask about photos with ${m}`,
  },
  pt: {
    title: "NIDO por USB: um celular pronto sem nunca se conectar à internet",
    intro: "Este computador baixa o que você escolher, confere e envia para o celular pelo cabo.",
    no: "n",
    yes: "s",
    phone: "O celular",
    noAdb: "Falta o adb, a ferramenta com que um computador fala com um Android. Instale e comece de novo:\n  Windows   winget install Google.PlatformTools\n  macOS     brew install android-platform-tools\n  Linux     sudo apt install adb   (Fedora: sudo dnf install android-tools)",
    noPhone: "Não vejo nenhum celular. No celular:\n  1. Configurações, Sobre o telefone: toque sete vezes em «Número da versão».\n  2. Configurações, Sistema, Opções do desenvolvedor: ative a «Depuração USB».\n  3. Conecte a este computador com um cabo que passe dados.",
    unauthorized: "O celular está perguntando se você confia neste computador. Desbloqueie e toque em «Permitir».",
    lookAgain: "Aperte Enter para olhar de novo (Ctrl+C para sair).",
    whichPhone: "Qual deles?",
    manyPhones: "Há mais de um celular conectado: diga qual com --serial (aparecem com `adb devices`).",
    facts: (m, a, ram, free) => `${m}, Android ${a}, ${ram} de memória, ${free} livres`,
    oldAndroid: (a) => `Este celular tem Android ${a}. O NIDO recebe por USB a partir do Android 11, onde nenhum outro app pode escrever na pasta dele.`,
    app: "O NIDO no celular",
    has: (v) => `Tem o NIDO ${v}.`,
    hasNot: "Ainda não tem o NIDO.",
    tooOld: (v) => `Tem o NIDO ${v}, que ainda não recebe por USB: precisa ser a ${FIRST_VERSION} ou mais nova. Atualizar não apaga nada.`,
    download: "Baixar e instalar a última versão publicada",
    ownApk: "Instalar um arquivo .apk que já tenho",
    apkPath: "Onde está o arquivo .apk?",
    needsApp: "Instale o NIDO primeiro, ou use --install (a última publicada) ou --apk <arquivo>.",
    noFile: (f) => `${f} não existe`,
    installing: "Instalando. Olhe o celular: ele pode pedir permissão.",
    installed: (v) => `NIDO ${v} instalado.`,
    otherSigner: "O NIDO deste celular tem outra assinatura, então este não consegue atualizá-lo. Se você mesmo compilou, instale a sua própria versão nova.",
    refused: "O celular não deixou instalar. Tente de novo olhando a tela: alguns só perguntam por alguns segundos.\n  Em Xiaomi, Redmi e POCO, ative antes «Instalar via USB» nas opções do desenvolvedor.",
    noRoomApk: "Não há espaço no celular para instalar o NIDO. Libere espaço e tente de novo.",
    installFailed: (e) => `Não deu para instalar: ${e}`,
    noRelease: "Não consegui ler a lista de versões publicadas. Baixe o .apk e use --apk <arquivo>.",
    signed: "A assinatura é a oficial do NIDO.",
    notSigned: "Atenção: este NIDO não tem a assinatura oficial. É normal se você mesmo compilou; se não, desinstale e coloque o publicado.",
    what: "O que enviar",
    legend: "O que está com ✓ é o recomendado para este celular.",
    groups: { llm: "Modelos que escrevem as respostas", corpus: "Para saber mais", map: "Mapas", extra: "Voz e fotos" },
    always: (n) => `O buscador (${n}) vai sempre: sem ele, o NIDO não encontra nada na biblioteca.`,
    pick: "Enter para o recomendado, ou os números que quiser (por exemplo 1,8,11-13):",
    badPick: (p) => `«${p}» não está na lista.`,
    needsModel: "Escolha pelo menos um modelo: o NIDO ainda não tem nenhum.",
    unknownId: (id) => `${id} não está no catálogo (veja com --list).`,
    summary: "Resumo",
    total: "No total",
    room: (n, f) => `O celular precisa de ${n} livres enquanto guarda tudo; tem ${f}.`,
    noRoom: (n) => `Não cabe: libere ${n} no celular ou escolha menos.`,
    go: "Posso baixar e enviar?",
    nothing: "Nada foi enviado.",
    downloading: "Baixar e conferir",
    ready: (n) => `${n}: já estava baixado e está certo`,
    fetching: (n, s) => `${n} (${s})`,
    badDownload: (n) => `${n} não baixou direito. Comece de novo: continua de onde parou.`,
    damaged: (n) => `${n} chegou danificado e foi apagado. Comece de novo para baixar outra vez.`,
    sending: "Enviar para o celular",
    openFirst: "Abrindo o NIDO uma vez, para ele criar a pasta…",
    neverOpened: "O NIDO não abriu no celular. Abra você mesmo uma vez e comece de novo.",
    cantWrite: "O celular não me deixa escrever na pasta do NIDO.",
    sendFailed: (n) => `O envio de ${n} foi interrompido. Comece de novo: continua de onde parou.`,
    taking: "O NIDO guarda tudo",
    unlock: "O NIDO está aberto no celular. Desbloqueie e deixe na tela até terminar.",
    waiting: "O NIDO ainda não começou: veja se está esperando a sua digital ou o seu PIN.",
    gaveUp: "O NIDO está há 15 minutos sem dizer nada. Os arquivos já estão no celular: ele guarda quando você abrir.",
    copying: (n, d, t) => `guardando ${n}: ${d} de ${t}`,
    indexing: "preparando a biblioteca",
    failedRoom: (n) => `Faltou espaço para o NIDO: ele precisa de ${n} livres. Apague algo do celular e toque em «Tentar de novo» no NIDO.`,
    failed: (e) => `O NIDO não conseguiu terminar: ${e}. No celular, toque em «Tentar de novo».`,
    leftOut: "Estes arquivos não entraram. Comece de novo para enviar outra vez:",
    done: "Pronto. O NIDO já tem o que precisa: pode desligar o cabo e ativar o modo avião.",
    clean: (s) => `Apago os ${s} baixados neste computador? Guardados, servem para preparar outro celular.`,
    kept: (d) => `Ficam em ${d}`,
    cleaned: "Apagados.",
    stopped: "Parou: ",
    oldNode: (v) => `É preciso ter o Node 22.18 ou mais novo; este computador tem ${v}. Instale em nodejs.org.`,
    voice: "Voz natural",
    photos: "Perguntar sobre fotos",
    photosWith: (m) => `Perguntar sobre fotos com ${m}`,
  },
};

// ---- Reglas (con pruebas en usb-setup.test.mjs) ----------------------------------------------------------------------

export function parseArgs(argv, t = TEXT.en) {
  const o = { add: [], language: null, serial: null, apk: null, downloads: null, install: false, list: false, yes: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const key = a.slice(2);
    if (["--list", "--yes", "--install"].includes(a)) o[key] = true;
    else if (["--add", "--language", "--serial", "--apk", "--downloads"].includes(a)) {
      const v = argv[++i];
      if (v === undefined) stop(`${a}?`);
      if (key === "add") o.add.push(v);
      else o[key] = v;
    } else stop(`${a}?`);
  }
  if (o.language && !TEXT[o.language]) stop("--language es | en | pt");
  return o;
}

/** El idioma del sistema, si es uno de los tres. */
export function systemLanguage(locale = Intl.DateTimeFormat().resolvedOptions().locale) {
  const l = String(locale).slice(0, 2).toLowerCase();
  return TEXT[l] ? l : "en";
}

/** ¿Es `version` (0.1.157, 0.1.157-alpha) la `min` o una posterior? */
export function atLeast(version, min = FIRST_VERSION) {
  const n = (v) => (String(v).match(/\d+/g) ?? []).slice(0, 3).map(Number);
  const [a, b] = [n(version), n(min)];
  if (a.length < 3) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}

/** Bytes libres según `df -k` (la columna de lo disponible). */
export function freeBytes(df) {
  const cols = (df.trim().split("\n").pop() ?? "").trim().split(/\s+/);
  const kb = Number(cols[3]);
  return cols.length >= 4 && Number.isFinite(kb) ? kb * 1024 : null;
}

export function totalRam(meminfo) {
  const m = meminfo.match(/MemTotal:\s+(\d+)\s+kB/);
  return m ? Number(m[1]) * 1024 : null;
}

/** La firma de la app instalada, según `pm get-app-links` (Android 12 o posterior); null si no lo dice. */
export function signerOf(text) {
  return text.match(/Signatures:\s*\[([0-9A-F:]{95})/i)?.[1].toUpperCase() ?? null;
}

/** «1,3, 5-7» → [1,3,5,6,7]; lanza lo que no esté entre 1 y `max`. */
export function parsePicks(text, max) {
  const out = new Set();
  for (const part of text.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    const [a, b] = m ? [Number(m[1]), Number(m[2] ?? m[1])] : [0, 0];
    if (a < 1 || b > max || a > b) throw new RangeError(part);
    for (let i = a; i <= b; i++) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}

export const fileOf = (asset) => basename(asset.filename);

/**
 * Lo que se puede mandar, en el orden en que se enseña. Una opción puede ser más
 * de un fichero: la voz natural son el modelo y la voz de cada idioma. Lo que ya
 * viaja dentro de la app no sale.
 */
export function choicesFor({ app, language, ram, names }) {
  const t = TEXT[language];
  const search = app.defaultEmbeddingIdForLanguage(language);
  const shown = app.MODEL_CATALOG.filter((a) => !a.hidden);
  const of = (kind) => shown.filter((a) => a.kind === kind).sort((a, b) => a.sizeBytes - b.sizeBytes);
  const name = (a) => names[a.id.replace(/-e5$/, "").replace(/\./g, "_")] ?? a.label;
  const one = (group, a, recommended = false) => ({ group, id: a.id, name: name(a), assets: [a], recommended });
  const best = app.preselectLlmId(ram ?? 0);
  const voice = of("voice").find((a) => a.id === `kokoro-voice-${language}`);
  return [
    ...of("llm").map((a) => one("llm", a, a.id === best)),
    ...of("corpus")
      .filter((a) => a.format === "sqlite-pack" && app.packIdForEmbedding(a.id, search) === a.id)
      .filter((a) => !app.BUNDLED_PACK_BASE_IDS.includes(a.id.replace(/-e5$/, "")))
      .map((a) => one("corpus", a, true)),
    ...of("map").map((a) => one("map", a)),
    ...of("speech").map((a) => one("extra", a, true)),
    ...of("tts").map((a) => ({ ...one("extra", a), name: t.voice, assets: voice ? [a, voice] : [a] })),
    ...of("projector").map((a) => {
      const eyes = shown.find((m) => m.id === a.projectorFor);
      // Los ojos de un modelo que también conversa se mandan solos: ese modelo se elige arriba.
      return eyes?.kind === "vision"
        ? { ...one("extra", a), id: eyes.id, name: t.photos, assets: [eyes, a] }
        : { ...one("extra", a), name: t.photosWith(eyes?.label ?? a.projectorFor) };
    }),
  ];
}

/** Los ficheros de lo elegido, con el buscador delante y sin repetir. */
export function filesFor(app, language, picked) {
  const search = app.MODEL_CATALOG.find((a) => a.id === app.defaultEmbeddingIdForLanguage(language));
  return [...new Set([search, ...picked.flatMap((c) => c.assets)])];
}

/** Lo que el teléfono necesita libre: lo que falta por mandar, la copia más grande y un margen. */
export function roomNeeded(assets, alreadyThere = new Set()) {
  const sizes = assets.map((a) => a.sizeBytes);
  return assets.reduce((n, a) => n + (alreadyThere.has(a.id) ? 0 : a.sizeBytes), 0) + Math.max(0, ...sizes) + MARGIN;
}

/** import.json, que se manda al final: con él NIDO sabe que ya está todo (parseUsbNote). */
export function noteFor({ transfer, language, assets }) {
  return { transfer, language, model: assets.find((a) => a.kind === "llm")?.id ?? null, files: assets.map(fileOf) };
}

/** El estado que escribe NIDO, solo si es de este envío. */
export function ownStatus(text, transfer) {
  try {
    const s = JSON.parse(text);
    return s?.transfer === transfer ? s : null;
  } catch {
    return null; // todavía no lo escribió, o lo está escribiendo
  }
}

/** Por qué no se instaló, en palabras. */
export function installProblem(output, t) {
  if (/UPDATE_INCOMPATIBLE|SIGNATURES_DO_NOT_MATCH/.test(output)) return t.otherSigner;
  if (/USER_RESTRICTED|canceled by user|ABORTED/i.test(output)) return t.refused;
  if (/INSUFFICIENT_STORAGE/.test(output)) return t.noRoomApk;
  return t.installFailed(output.trim().split("\n").pop());
}

/** La versión publicada más nueva que trae su APK y la huella para comprobarlo. */
export function latestRelease(releases) {
  for (const r of releases) {
    const apk = r.assets?.find((a) => a.name === "app-release.apk");
    const sha = r.assets?.find((a) => a.name === "app-release.apk.sha256");
    if (!r.draft && apk && sha) return { tag: r.tag_name, url: apk.browser_download_url, size: apk.size, shaUrl: sha.browser_download_url };
  }
  return null;
}

// ---- La app, tal cual: el catálogo y sus recomendaciones --------------------------------------------------------------

async function loadApp() {
  const { registerHooks, stripTypeScriptTypes } = await import("node:module");
  process.removeAllListeners("warning"); // Node avisa de que leer TypeScript es una función reciente: a quien lo usa no le dice nada
  registerHooks({
    resolve: (s, context, next) =>
      s === "ram-monitor" // la memoria del teléfono se lee por el cable, no con el módulo nativo
        ? { shortCircuit: true, url: "data:text/javascript,export const getAvailableMemory=()=>0,getDeviceTotalRamBytes=()=>0,getMemoryInfo=()=>null,getProcessorCount=()=>0;" }
        : next(/^\.\.?\//.test(s) && !/\.\w+$/.test(s) ? `${s}.ts` : s, context),
    load: (url, context, next) =>
      url.endsWith(".ts") ? { shortCircuit: true, format: "module", source: stripTypeScriptTypes(readFileSync(new URL(url), "utf8"), { mode: "transform" }) } : next(url, context),
  });
  const load = (p) => import(pathToFileURL(join(ROOT, p)).href);
  const parts = await Promise.all(["src/models/manifest.ts", "src/models/defaultModel.ts", "src/models/firstRunPacks.ts", "src/rag/packVariants.ts"].map(load));
  return Object.assign({}, ...parts);
}
const namesIn = (language) => JSON.parse(readFileSync(join(ROOT, `src/i18n/locales/${language}.json`), "utf8")).catalogNames;

// ---- adb y descargas ---------------------------------------------------------------------------------------------------

/** adb, aunque no esté en el PATH: el de Android Studio, o el que se descomprimió junto a NIDO. */
function findAdb() {
  const exe = process.platform === "win32" ? "adb.exe" : "adb";
  const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), "Android/Sdk"), join(homedir(), "Library/Android/sdk"), process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Android/Sdk"), ROOT];
  const found = sdk.filter(Boolean).map((d) => join(d, "platform-tools", exe)).find((f) => existsSync(f));
  return [exe, found].filter(Boolean).find((f) => spawnSync(f, ["version"]).status === 0) ?? null;
}

let adbPath = "adb";
function adb(serial, args, show = false) {
  const r = spawnSync(adbPath, [...(serial ? ["-s", serial] : []), ...args], { encoding: "utf8", stdio: ["ignore", show ? "inherit" : "pipe", "pipe"] });
  return { ok: r.status === 0, out: (r.stdout ?? "").replace(/\r/g, ""), err: r.stderr ?? "" };
}
const sh = (serial, command) => adb(serial, ["shell", command]).out.trim();
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const sha256 = (file) =>
  new Promise((done, fail) => {
    const h = createHash("sha256");
    createReadStream(file).on("data", (d) => h.update(d)).on("end", () => done(h.digest("hex"))).on("error", fail);
  });

/** Un fichero en la carpeta de descargas: lo baja si falta, sigue donde iba y comprueba su huella. */
async function fetchChecked({ name, label, url, size, sha }, folder, t, gb) {
  mkdirSync(folder, { recursive: true });
  const dest = join(folder, name);
  const have = () => (existsSync(dest) ? statSync(dest).size : 0);
  const had = have() === size;
  if (have() > size) rmSync(dest);
  if (!had) {
    console.log(`  ${t.fetching(label, gb(size))}`);
    // curl viene con Windows, macOS y Linux: sigue descargas a medias y respeta el proxy del sistema.
    spawnSync("curl", ["-fL", "--retry", "5", "--retry-delay", "2", "-C", "-", "-#", "-o", dest, url], { stdio: ["ignore", "inherit", "inherit"] });
  }
  if (have() !== size) stop(t.badDownload(label));
  if ((await sha256(dest)) !== sha.toLowerCase()) {
    rmSync(dest);
    stop(t.damaged(label));
  }
  if (had) console.log(`  ${t.ready(label)}`);
  return dest;
}

// ---- El recorrido ------------------------------------------------------------------------------------------------------

async function main() {
  const system = TEXT[systemLanguage()];
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 18)) stop(system.oldNode(process.versions.node));
  const o = parseArgs(process.argv.slice(2), system);
  const app = await loadApp();
  let language = o.language ?? systemLanguage();
  const gb = (bytes) => {
    const [n, unit] = bytes >= 1e9 ? [bytes / 1e9, "GB"] : [bytes / 1e6, "MB"];
    return `${(language === "en" ? n.toFixed(n < 10 ? 1 : 0) : n.toFixed(n < 10 ? 1 : 0).replace(".", ","))} ${unit}`;
  };
  const bold = (s) => (process.stdout.isTTY ? `\n\x1b[1m${s}\x1b[0m` : `\n${s}`);
  const show = (list, numbered) => {
    let group = null;
    list.forEach((c, i) => {
      if (c.group !== group) console.log(`  ${TEXT[language].groups[(group = c.group)]}`);
      const size = gb(c.assets.reduce((n, a) => n + a.sizeBytes, 0));
      console.log(`  ${numbered ? String(i + 1).padStart(3) : ""} ${c.recommended ? "✓" : " "} ${c.name.padEnd(60)} ${size.padStart(8)}${numbered ? "" : `   --add ${c.id}`}`);
    });
  };
  if (o.list) return show(choicesFor({ app, language, ram: null, names: namesIn(language) }), false);

  const rl = o.yes ? null : createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (q, def = "") => (rl ? (await rl.question(`${q} `)).trim() || def : def);
  const askYes = async (q, def) => {
    const t = TEXT[language];
    return (await ask(`${q} (${t.yes}/${t.no})`, def ? t.yes : t.no)).toLowerCase().startsWith(t.yes);
  };
  /** Un número de la lista, contando desde 0; Enter es `def`. Otra cosa se vuelve a preguntar. */
  const askOne = async (q, count, def = 0) => {
    for (;;) {
      const n = Number(await ask(`${q} [${def + 1}]`, String(def + 1)));
      if (Number.isInteger(n) && n >= 1 && n <= count) return n - 1;
    }
  };
  try {
    if (rl && !o.language) {
      const all = Object.keys(TEXT);
      language = all[await askOne("1. Español   2. English   3. Português ", 3, all.indexOf(language))];
    }
    const t = TEXT[language];
    const downloads = resolve(o.downloads ?? join(homedir(), "nido-usb"));
    console.log(`${bold(t.title)}\n${t.intro}`);

    // 1. El teléfono
    console.log(bold(t.phone));
    adbPath = findAdb() ?? stop(t.noAdb);
    let serial = o.serial;
    for (;;) {
      const list = adb(null, ["devices"]).out.split("\n").slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c.length === 2);
      const ready = list.filter(([, state]) => state === "device").map(([id]) => id);
      if (serial ? ready.includes(serial) : ready.length === 1) {
        serial ??= ready[0];
        break;
      }
      if (!serial && ready.length > 1) {
        // Sin preguntas no se adivina: podrían ir gigas al teléfono de otro.
        if (!rl) stop(t.manyPhones);
        ready.forEach((id, i) => console.log(`  ${i + 1}. ${sh(id, "getprop ro.product.model")} (${id})`));
        serial = ready[await askOne(t.whichPhone, ready.length)];
        break;
      }
      const why = list.some(([, state]) => state === "unauthorized") ? t.unauthorized : t.noPhone;
      if (!rl) stop(why);
      console.log(why);
      await ask(t.lookAgain);
    }
    const android = sh(serial, "getprop ro.build.version.release");
    const ram = totalRam(sh(serial, "cat /proc/meminfo"));
    const free = freeBytes(sh(serial, "df -k /sdcard"));
    console.log(`  ${t.facts(sh(serial, "getprop ro.product.model"), android, ram ? gb(ram) : "?", free === null ? "?" : gb(free))}`);
    if (Number(sh(serial, "getprop ro.build.version.sdk")) < 30) stop(t.oldAndroid(android));

    // 2. NIDO en el teléfono
    console.log(bold(t.app));
    const version = () => sh(serial, `dumpsys package ${PKG} | grep -m1 versionName`).split("=")[1]?.trim() ?? null;
    let has = version();
    let apk = o.apk;
    let latest = o.install;
    if (!apk && !latest && !(has && atLeast(has))) {
      console.log(`  ${has ? t.tooOld(has) : t.hasNot}`);
      if (!rl) stop(t.needsApp);
      console.log(`  1. ${t.download}\n  2. ${t.ownApk}`);
      latest = (await askOne(" ", 2)) === 0;
      if (!latest) apk = (await ask(t.apkPath)).replace(/^["']|["']$/g, "").replace(/^~/, homedir());
    }
    if (latest) {
      const release = await fetch("https://api.github.com/repos/Nido007-cmyk/Nido/releases?per_page=20")
        .then((r) => (r.ok ? r.json() : []))
        .then(latestRelease)
        .catch(() => null);
      if (!release) stop(t.noRelease);
      const sha = (await (await fetch(release.shaUrl)).text()).trim().split(/\s+/)[0];
      apk = await fetchChecked({ name: `nido-${release.tag}.apk`, label: `NIDO ${release.tag}`, url: release.url, size: release.size, sha }, downloads, t, gb);
    }
    if (apk) {
      if (!existsSync(apk)) stop(t.noFile(apk));
      console.log(`  ${t.installing}`);
      const r = adb(serial, ["install", "-r", apk]);
      if (!r.ok || /Failure/.test(r.out)) stop(installProblem(r.err + r.out, t));
      has = version();
      console.log(`  ${t.installed(has)}`);
      if (!atLeast(has)) stop(t.tooOld(has));
    } else console.log(`  ${t.has(has)}`);
    const signer = signerOf(sh(serial, `pm get-app-links ${PKG}`));
    if (signer) console.log(`  ${signer === SIGNER ? t.signed : t.notSigned}`);
    // NIDO crea su carpeta la primera vez que se abre. Creada desde aquí, sus carpetas de arriba quedarían cerradas para él.
    const isThere = () => sh(serial, `[ -d ${FILES} ] && echo si`) === "si";
    const open = () => adb(serial, ["shell", `monkey -p ${PKG} -c android.intent.category.LAUNCHER 1`]);
    const firstTime = !isThere();
    if (firstTime) {
      console.log(`  ${t.openFirst}`);
      open();
      for (let i = 0; i < 30 && !isThere(); i++) await wait(1000);
      if (!isThere()) stop(t.neverOpened);
    }

    // 3. Qué mandar
    console.log(bold(t.what));
    const choices = choicesFor({ app, language, ram, names: namesIn(language) });
    let picked = choices.filter((c) => c.recommended);
    if (o.add.length) picked = o.add.map((id) => choices.find((c) => c.id === id || c.id === `${id}-e5`) ?? stop(t.unknownId(id)));
    else if (rl) {
      console.log(`  ${t.legend}`);
      show(choices, true);
      console.log(`  ${t.always(gb(filesFor(app, language, [])[0].sizeBytes))}`);
      for (;;) {
        const answer = await ask(t.pick);
        try {
          if (answer) picked = parsePicks(answer, choices.length).map((n) => choices[n - 1]);
        } catch (e) {
          console.log(`  ${t.badPick(e.message)}`);
          continue;
        }
        if (!firstTime || picked.some((c) => c.group === "llm")) break;
        console.log(`  ${t.needsModel}`);
      }
    }

    // 4. Resumen
    const assets = filesFor(app, language, picked);
    const names = namesIn(language);
    const label = (a) => names[a.id.replace(/-e5$/, "").replace(/\./g, "_")] ?? a.label;
    const sizeThere = (a) => Number(sh(serial, `stat -c %s ${DIR}/${fileOf(a)} 2>/dev/null`)) || 0;
    const there = new Set(assets.filter((a) => sizeThere(a) === a.sizeBytes).map((a) => a.id));
    const need = roomNeeded(assets, there);
    console.log(bold(t.summary));
    assets.forEach((a) => console.log(`  ${label(a).padEnd(62)} ${gb(a.sizeBytes).padStart(8)}`));
    console.log(`  ${t.total.padEnd(62)} ${gb(assets.reduce((n, a) => n + a.sizeBytes, 0)).padStart(8)}`);
    if (free !== null) {
      console.log(`  ${t.room(gb(need), gb(free))}`);
      if (free < need) stop(t.noRoom(gb(need - free)));
    }
    if (!(await askYes(t.go, true))) return console.log(t.nothing);

    // 5. Bajar y comprobar en esta computadora
    console.log(bold(t.downloading));
    const local = new Map();
    for (const a of assets) local.set(a.id, await fetchChecked({ name: fileOf(a), label: label(a), url: app.pinnedSourceUrl(a), size: a.sizeBytes, sha: a.sha256 }, downloads, t, gb));

    // 6. Mandar. El recado va al final: NIDO no empieza con un envío a medias.
    console.log(bold(t.sending));
    if (!adb(serial, ["shell", `mkdir -p ${DIR} && chmod 777 ${DIR}; rm -f ${DIR}/import.json ${DIR}/status.json; [ -d ${DIR} ]`]).ok) stop(t.cantWrite);
    for (const a of assets) {
      if (there.has(a.id)) continue;
      console.log(`  ${t.fetching(label(a), gb(a.sizeBytes))}`);
      adb(serial, ["push", local.get(a.id), `${DIR}/${fileOf(a)}`], true);
      if (sizeThere(a) !== a.sizeBytes) stop(t.sendFailed(label(a)));
    }
    const transfer = randomUUID();
    const tmp = mkdtempSync(join(tmpdir(), "nido-usb-"));
    writeFileSync(join(tmp, "import.json"), JSON.stringify(noteFor({ transfer, language, assets })));
    const noted = adb(serial, ["push", join(tmp, "import.json"), `${DIR}/import.json`]).ok;
    rmSync(tmp, { recursive: true, force: true });
    if (!noted) stop(t.cantWrite);

    // 7. NIDO los guarda. Los mira al desbloquearse: ya abierto, pasa primero por la pantalla de inicio.
    console.log(bold(t.taking));
    adb(serial, ["shell", "input keyevent KEYCODE_WAKEUP; input keyevent KEYCODE_HOME"]);
    await wait(1500);
    open();
    console.log(`  ${t.unlock}`);
    let last = "";
    let heard = Date.now();
    let reminded = Date.now();
    for (;;) {
      await wait(2000);
      const s = ownStatus(sh(serial, `cat ${DIR}/status.json 2>/dev/null`), transfer);
      const file = s?.file && assets.find((a) => fileOf(a) === s.file);
      const line = !s ? "" : s.state === "copying" ? t.copying(file ? label(file) : s.file, gb(s.done), gb(s.total)) : s.state === "indexing" ? t.indexing : "";
      if (JSON.stringify(s) !== last) {
        last = JSON.stringify(s);
        heard = reminded = Date.now();
        if (line) process.stdout.write(process.stdout.isTTY ? `\r\x1b[K  ${line}` : `  ${line}\n`);
      } else if (!s && Date.now() - reminded > 60_000) {
        reminded = Date.now();
        console.log(`  ${t.waiting}`);
      }
      if (Date.now() - heard > 15 * 60_000) stop(t.gaveUp);
      if (s?.state === "failed") stop(s.reason === "space" ? t.failedRoom(gb(s.needed)) : t.failed(s.reason));
      if (s?.state === "done") {
        if (process.stdout.isTTY) process.stdout.write("\r\x1b[K");
        const out = Object.keys(s.leftOut ?? {});
        if (out.length) stop(`${t.leftOut} ${out.join(", ")}`);
        break;
      }
    }
    console.log(`  ${t.done}`);

    // 8. Lo bajado sirve para otro teléfono: solo se borra si lo pides.
    const total = gb([...local.values()].reduce((n, f) => n + statSync(f).size, 0));
    if (rl && (await askYes(t.clean(total), false))) {
      for (const f of local.values()) rmSync(f);
      console.log(`  ${t.cleaned}`);
    } else console.log(`  ${t.kept(downloads)}`);
  } catch (e) {
    if (e instanceof Stop) e.message = `\n${TEXT[language].stopped}${e.message}`;
    throw e;
  } finally {
    rl?.close();
  }
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
};
if (process.argv[1] && real(fileURLToPath(import.meta.url)) === real(process.argv[1])) {
  main().catch((e) => {
    console.error(e instanceof Stop ? e.message : e);
    process.exit(1);
  });
}
