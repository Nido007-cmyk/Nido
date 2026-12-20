/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * User guide ("Aprende a usar NIDO") — structure and promises.
 *
 * The TEXT of every lesson lives in the locale files (guide.modules), so it
 * is translated like the rest of the app. This file says, for each lesson,
 * which agent tools it depends on (to tell the user when one is switched off
 * in Settings → Agent permissions and activity) and, for each example in order, which path
 * the app takes when it's sent. guideRouting.test.ts sends every example of
 * every language through the real routers: if a feature ever stops working
 * the way the guide promises, that test fails instead of the guide lying.
 *
 * Pure, no dependencies.
 */

export type GuideRoute =
  | "smallTalk" // instant reply (smallTalk.ts)
  | "selfKnowledge" // the app talking about itself (rag/selfKnowledge)
  | "calc" // calculator (actionRouter.extractCalcAction)
  | "reminderCreate" // reminder or timer (actionRouter)
  | "remember" // memory saves and questions (rememberRouter/memoryQuery)
  | "contact" // contacts / calls (contactRouter.extractContactAction)
  | "knowledge" // normal chat with the offline knowledge base
  | `tool:${string}`; // toolRouter.extractToolAction kind

export interface GuideLessonSpec {
  id: string;
  /** Agent tools this lesson needs (Settings → Agent permissions and activity). */
  tools?: string[];
  /** Expected path of each example, in the same order as in the locale files. */
  routes?: GuideRoute[];
}

export interface GuideModuleSpec {
  id: string;
  lessons: GuideLessonSpec[];
}

export const GUIDE_MODULES: GuideModuleSpec[] = [
  {
    id: "start",
    lessons: [
      { id: "chat", routes: ["smallTalk", "smallTalk", "smallTalk"] },
      { id: "emergency", routes: ["knowledge"] },
      // 0.1.117: la práctica de RCP de la pestaña Emergencia (sin chat).
      { id: "cpr" },
      {
        id: "quick",
        tools: ["device_time", "calculate", "convert_units"],
        routes: ["tool:time", "calc", "calc", "tool:convert", "tool:countdown", "tool:weekday"],
      },
    ],
  },
  {
    id: "organize",
    lessons: [
      { id: "reminders", tools: ["create_reminder"], routes: ["reminderCreate", "reminderCreate", "reminderCreate", "tool:reminderList"] },
      // Las tareas programadas viven en su tarjeta de Ajustes,
      // no en el chat: sin tools ni rutas, es función de
      // superficie (como packShare). Su gemela de PC es
      // tareas-programadas.
      { id: "scheduledTasks" },
      { id: "notes", tools: ["save_note", "list_notes", "read_note"], routes: ["tool:noteSave", "tool:noteSave", "tool:noteList", "tool:noteRead"] },
      // 0.1.117: borrar con palabras (las tres herramientas piden confirmación).
      {
        id: "cleanup",
        tools: ["delete_reminder", "delete_note", "delete_memory"],
        routes: ["tool:reminderDelete", "tool:noteDelete", "tool:memoryForget"],
      },
      {
        id: "memory",
        // L-1 (S-4, decisión 4): save_person se declara con
        // su paso: guardar a alguien como persona, no como dato.
        tools: ["remember_fact", "save_person"],
        routes: ["remember", "remember", "remember", "remember", "remember", "remember", "remember"],
      },
      {
        id: "calendar",
        tools: ["list_calendar_events", "create_calendar_event"],
        routes: ["tool:calendarList", "tool:calendarList", "tool:calendarCreate"],
      },
      { id: "contacts", tools: ["find_contact", "place_call", "send_sms"], routes: ["contact", "contact", "contact"] },
    ],
  },
  {
    id: "knowledge",
    lessons: [
      { id: "wikipedia", routes: ["knowledge", "knowledge"] },
      { id: "research", routes: ["knowledge", "knowledge"] },
      { id: "documents", routes: ["knowledge"] },
      { id: "scanned", routes: ["knowledge"] },
      { id: "multilingual" },
      // L-1 (S-4, decisión 7): analyze_table se declara con su paso.
      { id: "linksFiles", tools: ["open_app", "read_picked_file", "analyze_table"], routes: ["tool:openLink", "tool:pickFile"] },
      // 0.1.117: la Biblioteca (paquetes, paquete firmado desde archivo, lector de guías).
      { id: "library" },
      // 0.1.151: los mapas sin red (pantalla propia que se abre
      // desde el menú del chat). Sin ejemplos de chat: es
      // función de superficie, como library y packShare.
      { id: "maps" },
    ],
  },
  {
    id: "connect",
    lessons: [
      {
        id: "p2p",
        // L-1 (S-4, decisiones 13 y 14): aprobar y rechazar
        // tareas se declaran con su paso y su letra de seguridad.
        tools: ["nido_my_code", "nido_read_inbox", "nido_send_message", "nido_review_tasks", "nido_approve_task", "nido_reject_task"],
        routes: ["tool:nidoCode", "tool:nidoInbox", "tool:nidoSend", "tool:nidoTasks"],
      },
      // L-1 (S-4, decisión 16): compartir un pack con un
      // contacto. Sin tools: es función de superficie.
      { id: "packShare" },
      { id: "outside" },
      { id: "voice" },
      // 0.1.126 (etapa 3): preguntar sobre una foto.
      { id: "photos" },
    ],
  },
  {
    id: "privacy",
    lessons: [{ id: "offline", routes: ["selfKnowledge"] }, { id: "hardware" }, { id: "backup" }, { id: "erase" }, { id: "panic" }],
  },
  {
    id: "personalize",
    lessons: [{ id: "models" }, { id: "accel" }, { id: "tone" }, { id: "appearance" }, { id: "problems" }],
  },
];

/** Onboarding screen 2 examples, in order. */
export const ONBOARDING_ROUTES: GuideRoute[] = ["smallTalk", "calc", "reminderCreate"];

export function allLessonIds(): string[] {
  return GUIDE_MODULES.flatMap((m) => m.lessons.map((l) => `${m.id}.${l.id}`));
}
