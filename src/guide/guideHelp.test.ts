/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { guideTopicFor, type GuideTopic } from "./guideHelp";

const OURS: ReadonlyArray<readonly [GuideTopic, string]> = [
  ["backup", "¿cómo hago un respaldo?"], ["backup", "how do I back up my data"], ["backup", "how do I make a backup"], ["backup", "como faço um backup"], ["backup", "cómo restauro mi respaldo en nido"], ["backup", "cómo paso mis datos a otro teléfono"], ["backup", "how do I move everything to my new phone"],
  ["erase", "cómo borro todo"], ["erase", "how do I delete all my data"], ["erase", "como apago tudo"],
  ["forget", "cómo borro lo que sabes de mí"], ["forget", "how do I make you forget what you know about me"],
  ["panic", "¿qué es el botón de pánico?"], ["panic", "what does the panic button do"],
  ["lock", "cómo pongo la huella"], ["lock", "how do I lock the app"], ["lock", "como ativo o bloqueio"],
  ["models", "cómo cambio el modelo"], ["models", "how do I download another model"], ["models", "como mudo o modelo de ia"],
  ["usb", "cómo instalo NIDO sin internet"], ["usb", "how do I install NIDO without internet"], ["usb", "como instalo o NIDO sem internet"], ["usb", "cómo paso modelos desde la computadora"], ["usb", "how do I send models from my computer"],
  ["usb", "cómo meto un modelo por USB"], ["usb", "como mando modelos pelo cabo USB"], ["usb", "how can I add a model over USB"],
  ["accel", "cómo activo la GPU"], ["accel", "how do I turn on the NPU"],
  ["appearance", "cómo cambio el tema oscuro"], ["appearance", "how do I change the language"], ["appearance", "cómo pongo la letra más grande"], ["appearance", "como mudo o idioma"], ["appearance", "how do I make the text bigger"],
  ["tone", "cómo cambio el tono"], ["tone", "how can I get shorter answers"],
  ["problems", "la app se cierra"], ["problems", "por qué va tan lento"], ["problems", "why is it so slow"], ["problems", "o app trava"],
  ["voice", "como apago la voz"], ["voice", "how do I turn off the voice"], ["voice", "cómo activo el modo manos libres"], ["voice", "cómo hago para que me leas las respuestas"], ["voice", "como ativo o ditado"],
  ["photos", "¿puedo preguntar sobre una foto?"], ["photos", "can I ask about a photo"], ["photos", "se puede usar con fotos?"],
  ["packShare", "cómo comparto un paquete con mi hermano"], ["packShare", "how do I share a pack with a friend"],
  ["p2p", "cómo conecto con otro NIDO"], ["p2p", "how do I send messages without internet"], ["p2p", "cómo mando un mensaje por bluetooth"],
  ["maps", "cómo agrego un mapa"], ["maps", "¿dónde están los mapas?"], ["maps", "how do I download a map of Tucson"], ["maps", "como baixo um mapa"], ["maps", "how do I update my maps"],
  ["wikipedia", "cómo descargo la Wikipedia"], ["wikipedia", "como baixo a wikipedia"],
  ["library", "cómo instalo un paquete"], ["library", "how do I add a knowledge pack"],
  ["documents", "cómo importo un documento"], ["documents", "how do I upload a pdf"], ["documents", "como adiciono um arquivo"],
  ["scanned", "¿puedo escanear un papel?"], ["scanned", "can I scan a receipt"],
  ["research", "cómo activo la investigación profunda"], ["research", "how do I use deep research"],
  ["scheduledTasks", "cómo hago una tarea programada"], ["scheduledTasks", "how do I set up a daily summary"],
  ["reminders", "cómo pongo un recordatorio"], ["reminders", "how do I set a reminder"], ["reminders", "como crio um lembrete"],
  ["notes", "cómo guardo una nota en NIDO"],
  ["calendar", "cómo agrego un evento al calendario"], ["calendar", "how do I add an event"],
  ["contacts", "how do I add a contact in nido"], ["contacts", "cómo busco un contacto"],
  ["cpr", "¿dónde practico RCP?"], ["cpr", "can I practice CPR"],
];

/** Preguntas de la vida, órdenes y urgencias: nada de esto es de la guía. */
const NOT_OURS = [
  "cómo cambio una llanta", "how do I change a tire", "cómo hago pan", "cómo hago RCP", "how do I do CPR", "cómo borro una mancha de vino",
  "cómo hago un respaldo del iPhone", "how do I back up my laptop", "cómo hago un respaldo para una silla", "cómo uso un mapa y una brújula", "how to read a map",
  "cómo se hace un mapa conceptual", "dónde está México en el mapa", "where is Tucson on the map", "cómo cambio el modelo de negocio", "cómo funciona un modelo climático",
  "how do I turn off the gas", "cómo apago un incendio", "cómo apago la luz", "how do I change my name", "cómo aprendo un idioma", "how do I learn a language",
  "cómo tomo notas en clase", "how do I take good notes", "cómo escribo una nota de duelo", "recuérdame hacer un respaldo mañana a las 9", "borra todo", "delete everything",
  "cómo borro mis datos de Facebook", "how do I delete my Google data", "por qué el cielo es azul", "por qué el internet va lento", "why is my car so slow",
  "cómo saco una foto con poca luz", "how do I take a photo of the moon", "cómo mando un paquete por correo", "how do I send a package to Mexico", "cómo envío un paquete a mi madre",
  "how do I add fractions", "dónde está el hospital más cercano", "cómo hablo con mi jefe", "how do I contact the police", "cómo uso un torniquete", "se puede tomar ibuprofeno con alcohol",
  "cómo cargo el teléfono con el cable", "how do I charge my phone with a cable", "cómo paso fotos desde la computadora", "cómo mando un archivo a la impresora por USB",
  "cómo quito el pin de la tarjeta sim", "how do I share my feelings", "cómo descargo el estrés", "qué es una copia de seguridad", "cómo guardo la calma", "cómo pongo una inyección",
];

describe("guideTopicFor: la pregunta de uso encuentra su lección", () => {
  it.each(OURS)("%s · %s", (topic, q) => expect(guideTopicFor(q)).toBe(topic));
  it.each(NOT_OURS)("no es de la guía: %s", (q) => expect(guideTopicFor(q)).toBeNull());
});
