/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * chatComposition.test.ts — 0.1.24 (auditoría de alcanzabilidad, H-10):
 * las sondas de la auditoría convertidas en tests PERMANENTES.
 *
 * La auditoría mapeó 28 respondedores y encontró 21 con solo tests de
 * pieza: cada regex y cada handler verdes por separado, pero nadie
 * probaba el mensaje completo a través de la composición real de
 * ChatScreen — que es donde vivían todos los fallos (la puerta de la
 * 0.1.21, la frase de privacidad huérfana, el borrado EN desviado…).
 * Las 118 sondas vivían en /tmp: este archivo es su casa definitiva.
 *
 * Composición reproducida (send de ChatScreen, en orden):
 *   1. self-knowledge (answerKnowledgeQueryWithCategory)
 *   2. smalltalk (matchSmallTalk) si la KB no cazó
 *   3. puerta classifyIntent + sonda de memoria 0.1.23
 *   4. runAgentLoop con handlers grabadores, proveedores de notas y
 *      recordatorios en memoria, agenda de contactos doble y
 *      confirmación grabada (el usuario confirma: onConfirm → true)
 *   5. R-06 P2: la red a la salida del agente — si el loop salió por el
 *      modelo sin herramientas ante una pregunta
 *      (agentExitNeedsGroundingNet, la decisión real), el turno cae a
 *      la red de chat: recuperar (aquí, las fuentes que el test declara
 *      en netSources); con fuentes, la respuesta fundada; sin fuentes
 *      y pregunta de hechos, el «no lo sé» determinista.
 *      Adversaria H-06: el espejo pasa el mismo testigo que ChatScreen
 *      (la intención de ruta del turno: «recordar» = memoria), y la
 *      prosa servida desde la memoria inyectada no se desvía.
 * Si nada abre, el turno va a «conocimiento» (aquí: ruta marcada, sin
 * motor — la ruta RAG/modelo no es el objeto de estos tests).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { classifyIntent } from "./intent";
import { isGenericMemoryQuestionShape, memoryGateHit, memoryFullCoverageHit, memoryProbeWitness } from "./memoryQuery";
import { runAgentLoop, agentExitNeedsGroundingNet, type AgentEngine } from "./agentLoop";
import { noSourcesAnswer } from "../../rag/grounding";
import { choiceTurnKind, resolveChoiceReply, type ChoiceStore } from "./toolRouter";
import { answerKnowledgeQueryWithCategory } from "../../rag/selfKnowledge";
import { matchSmallTalk } from "./smallTalk";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { classifyTask, isRetrievalIrrelevant } from "../../routing/classify";
import { setDisabledTools } from "../tools/toolPermissions";

/** 0.1.25: la elección pendiente compartida por los turnos de un test. */
const choiceStore: ChoiceStore = { current: null };

type Lang = "es" | "en" | "pt";

const data = vi.hoisted(() => ({
  people: [] as Array<{ name: string; relationship?: string; notes?: string }>,
  facts: [] as Array<{ content: string; category: string }>,
  reminders: [] as Array<{ id: string; text: string; dueAt?: string }>,
  notes: [] as Array<{ id: string; title: string; body: string }>,
  calls: [] as Array<{ name: string; args: Record<string, unknown> }>,
  confirms: [] as Array<{ tool: string }>,
  failSaveFor: [] as string[],
}));

vi.mock("../memory/memoryStore", () => {
  // Auditoría 2026-12-15 (MF12): el store real devuelve también si lo creó.
  const m: Record<string, any> = {
  savePerson: vi.fn(async (p: { name: string; relationship?: string; notes?: string }) => {
    if (data.failSaveFor.includes(p.name)) throw new Error("disco lleno (simulado)");
    data.people.push(p);
    return p;
  }),
  saveFact: vi.fn(async (f: { content: string; category: string }) => {
    data.facts.push(f);
    return f;
  }),
  saveReminder: vi.fn(async (r: { text: string; dueAt?: string }) => {
    const saved = { id: `r${data.reminders.length + 1}`, ...r };
    data.reminders.push(saved);
    return saved;
  }),
  };
  m.saveReminderWithStatus = async (r: any) => ({ reminder: await m.saveReminder(r), created: true });
  return m;
});

function fakeEngine(): AgentEngine & { calls: unknown[][] } {
  const calls: unknown[][] = [];
  return {
    calls,
    generate: vi.fn(async (args: unknown) => {
      calls.push([args]);
      return "RESPUESTA DEL MODELO";
    }),
  };
}

const BOOK = [
  { name: "Ana", phones: ["+1 555 0100"] },
  { name: "Juan", phones: ["+1 555 0200"] },
];

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function makeHandlers() {
  const rec = (name: string, fn: (args: Record<string, unknown>) => Promise<string>) =>
    async (args: Record<string, unknown>) => {
      data.calls.push({ name, args });
      return fn(args);
    };
  return {
    device_time: rec("device_time", async () => "martes, 13 de octubre de 2026, 9:41"),
    calculate: rec("calculate", async () => "84"),
    convert_units: rec("convert_units", async (a) => `${a.value} ${a.from} = 154.32 ${a.to}`),
    save_note: rec("save_note", async (a) => {
      data.notes.push({ id: `n${data.notes.length + 1}`, title: String(a.title), body: String(a.body) });
      return `Nota guardada: «${a.title}»`;
    }),
    list_notes: rec("list_notes", async () =>
      data.notes.length ? data.notes.map((n) => `• ${n.title}`).join("\n") : "No hay notas guardadas.",
    ),
    read_note: rec("read_note", async (a) => data.notes.find((n) => n.id === a.id)?.body ?? "Nota no encontrada"),
    delete_note: rec("delete_note", async (a) => {
      const i = data.notes.findIndex((n) => n.id === a.id);
      if (i >= 0) data.notes.splice(i, 1);
      return "Nota borrada.";
    }),
    delete_reminder: rec("delete_reminder", async (a) => {
      const i = data.reminders.findIndex((r) => r.id === a.id);
      if (i >= 0) data.reminders.splice(i, 1);
      return "Recordatorio borrado.";
    }),
    create_reminder: rec("create_reminder", async (a) => {
      data.reminders.push({ id: `r${data.reminders.length + 1}`, text: String(a.text), dueAt: String(a.at) });
      return "Recordatorio creado.";
    }),
    create_calendar_event: rec("create_calendar_event", async (a) => `Evento creado: ${a.title}`),
    list_calendar_events: rec("list_calendar_events", async () => "• Dentista — viernes, 10:00"),
    place_call: rec("place_call", async (a) => `Abriendo el marcador con ${a.phone}…`),
    send_sms: rec("send_sms", async () => "Abriendo la app de mensajes…"),
    nido_send_message: rec("nido_send_message", async () => "Mensaje enviado."),
    nido_read_inbox: rec("nido_read_inbox", async () => "No tienes mensajes nuevos."),
    nido_my_code: rec("nido_my_code", async () => "Tu código de emparejamiento: NIDO-TEST"),
    nido_review_tasks: rec("nido_review_tasks", async () => "No hay tareas pendientes."),
  };
}

function snapshotFromStore() {
  return {
    facts: data.facts.map((f) => ({ ...f })),
    preferences: [] as Array<{ key: string; value: string }>,
    people: data.people.map((p) => ({ ...p })),
    recentLog: [] as Array<{ day: string; entry: string }>,
  };
}

type Route = "knowledge" | "smalltalk" | "agent";

/** Un turno del chat, tal como lo compone ChatScreen. */
async function send(
  text: string,
  lang: Lang,
  engine: AgentEngine,
  opts: { deepResearch?: boolean; netSources?: string[] } = {}
) {
  const kb = answerKnowledgeQueryWithCategory(text, lang);
  if (kb) return { route: "knowledge" as Route, response: kb.answer, toolUses: [] as Array<{ name: string }> };
  const st = matchSmallTalk(text, lang);
  if (st) return { route: "smalltalk" as Route, response: st.text, toolUses: [] as Array<{ name: string }> };

  let intent = classifyIntent(text);
  let probedSnapshot: ReturnType<typeof snapshotFromStore> | null = null;
  // ADV2-09: el testigo de la sonda, como en ChatScreen (true salvo
  // que la promoción de esta sonda no traiga el dato en su hecho).
  let probeWitness = true;
  // ADV2-10: espejo EXACTO de la sonda real (ChatScreen.tsx:1138–1151):
  // la snapshot se carga con la forma genérica O con forma de pregunta,
  // y la promoción es (forma && hit fuerte) || cobertura total. Antes
  // el espejo solo conocía la primera pierna y la familia de cobertura
  // — la que promueve sin primera persona — era invisible para esta
  // batería. Criterio permanente: toda rama nueva de la sonda real
  // entra a este espejo en la misma tanda que la crea.
  if (
    intent === "conversar" &&
    !opts.deepResearch &&
    (isGenericMemoryQuestionShape(text) || /^\s*¿|\?\s*$/.test(text))
  ) {
    const snap = snapshotFromStore();
    if ((isGenericMemoryQuestionShape(text) && memoryGateHit(text, snap)) || memoryFullCoverageHit(text, snap)) {
      intent = "recordar";
      probedSnapshot = snap;
      probeWitness = memoryProbeWitness(text, snap);
    }
  }
  // 0.1.25: espejo de la puerta de ChatScreen — con elección
  // pendiente, la respuesta entra al loop aunque clasifique conversar.
  const pendingChoice = choiceStore.current;
  if (pendingChoice && intent === "conversar") {
    if (choiceTurnKind(text, pendingChoice) !== "none") intent = "actuar";
    else choiceStore.current = null;
  }
  if (intent !== "recordar" && intent !== "actuar") {
    return { route: "knowledge" as Route, response: null, toolUses: [] as Array<{ name: string }> };
  }
  const result = await runAgentLoop(text, {
    engine,
    handlers: makeHandlers(),
    choiceStore,
    lang,
    loadMemory: async () => probedSnapshot ?? snapshotFromStore(),
    listNoteTitles: async () => data.notes.map((n) => ({ id: n.id, title: n.title })),
    listNotesFull: async () => data.notes.map((n) => ({ ...n })),
    listReminders: async () => data.reminders.map((r) => ({ id: r.id, text: r.text, dueAt: r.dueAt ?? null })),
    contactSearch: async (q: string) => ({
      ok: true as const,
      matches: BOOK.filter((c) => fold(c.name).includes(fold(q))),
    }),
    onConfirmTool: async (_d, action) => {
      if (action) data.confirms.push({ tool: action.tool });
      return true;
    },
  });
  // R-06 P2: espejo de la red de ChatScreen. La decisión es la real
  // (agentExitNeedsGroundingNet); lo simulado es solo el interior de
  // la rama de chat: con fuentes, la vía fundada sirve la frase de la
  // fuente (como sirvió la ruta fija verificada la pregunta de la
  // ronda); sin fuentes, desde la 0.1.90 (familia 4) la rama genera
  // con el modelo de chat — la abstención determinista sin fuentes
  // queda solo para salud/emergencia (noSourcesOutcome), que este
  // espejo no simula porque sus casos son de documentos.
  // Adversaria H-06: el testigo es la intención de ruta de ESTE espejo
  // (tras la sonda), como en ChatScreen es agentIntent.
  // ADV2-09: y cuando la promoción vino de la sonda, el dato debe
  // vivir en el hecho que promovió (probeWitness), igual que allí.
  if (agentExitNeedsGroundingNet(result, text, intent === "recordar" && probeWitness)) {
    const sources = opts.netSources ?? [];
    if (sources.length > 0) {
      return { route: "agent" as Route, response: sources.join("\n"), toolUses: result.toolUses, loopResponse: result.response, netted: true };
    }
    return { route: "agent" as Route, response: "RESPUESTA DEL MODELO DE CHAT", toolUses: result.toolUses, loopResponse: result.response, netted: true };
  }
  return { route: "agent" as Route, response: result.response, toolUses: result.toolUses };
}

const callsOf = (name: string) => data.calls.filter((c) => c.name === name);

beforeEach(() => {
  data.people.length = 0;
  data.facts.length = 0;
  data.reminders.length = 0;
  data.notes.length = 0;
  data.calls.length = 0;
  data.confirms.length = 0;
  data.failSaveFor.length = 0;
  choiceStore.current = null;
});

describe("composición — conocimiento y charla (las capas previas a la puerta)", () => {
  it("H-1: «¿Dónde guardas mis datos?» y sus formas EN/PT reciben la respuesta de privacidad", async () => {
    const engine = fakeEngine();
    const es = await send("¿Dónde guardas mis datos?", "es", engine);
    expect(es.route).toBe("knowledge");
    expect(es.response).toContain("este dispositivo");
    const en = await send("Where do you store my data?", "en", engine);
    expect(en.response).toContain("this device");
    const pt = await send("Onde você guarda meus dados?", "pt", engine);
    expect(pt.response).toContain("neste dispositivo");
    expect(engine.calls).toHaveLength(0);
  });

  it("capacidades e identidad por la KB, en los tres idiomas", async () => {
    const engine = fakeEngine();
    for (const [text, lang] of [
      ["¿qué puedes hacer?", "es"],
      ["what can you do", "en"],
      ["o que você pode fazer?", "pt"],
    ] as Array<[string, Lang]>) {
      const t = await send(text, lang, engine);
      expect(t.route).toBe("knowledge");
      expect(t.response).toBeTruthy();
    }
    expect(engine.calls).toHaveLength(0);
  });

  it("smalltalk no secuestra mensajes compuestos", async () => {
    const engine = fakeEngine();
    const hola = await send("hola", "es", engine);
    expect(hola.route).toBe("smalltalk");
    const compuesto = await send("hola, recuérdame comprar pan mañana a las 9", "es", engine);
    expect(compuesto.route).toBe("agent");
    expect(data.reminders).toHaveLength(1);
    expect(engine.calls).toHaveLength(0);
  });

  it("negativo: una pregunta general no entra al loop ni escribe nada", async () => {
    const engine = fakeEngine();
    const t = await send("¿cuál es la capital de España?", "es", engine);
    expect(t.route).toBe("knowledge");
    expect(t.response).toBeNull();
    expect(data.facts).toHaveLength(0);
    expect(data.reminders).toHaveLength(0);
    expect(engine.calls).toHaveLength(0);
  });

  it("Núcleo 3: «¿cuál es el número de emergencias en México?» es conocimiento, no un contacto", async () => {
    // Antes: el patrón «el número de» de contactos la clasificaba
    // actuar, el loop no encontraba extractor y el turno moría sin
    // respuesta. El número vive en las guías locales: es la ruta de
    // conocimiento la que lo sirve (response null = sigue a la
    // recuperación, como la capital de España de arriba).
    const engine = fakeEngine();
    const t = await send("¿cuál es el número de emergencias en México?", "es", engine);
    expect(t.route).toBe("knowledge");
    expect(engine.calls).toHaveLength(0);
    // El contacto de una persona sigue yendo al agente.
    const ana = await send("¿cuál es el número de Ana?", "es", fakeEngine());
    expect(ana.route).toBe("agent");
  });

  it("Núcleo 3: «¿Recuerdas qué dice el contrato…?» va a conocimiento, no muere en el respaldo de guardado", async () => {
    // Antes: REMEMBER_PATTERNS la clasificaba recordar, ningún
    // extractor de memoria traía nada (el dato vive en el documento,
    // no en los hechos) y el turno caía al respaldo «No pude guardar
    // eso automáticamente…» — la ruta de conocimiento ni corría.
    const engine = fakeEngine();
    const t = await send("¿Recuerdas qué dice el contrato sobre las vacaciones?", "es", engine);
    expect(t.route).toBe("knowledge");
    expect(t.response ?? "").not.toContain("No pude guardar");
    expect(engine.calls).toHaveLength(0);
    // La memoria genuina sigue yendo al agente como siempre.
    const mem = await send("¿Recuerdas cuál es mi color favorito?", "es", fakeEngine());
    expect(mem.route).toBe("agent");
  });
});

describe("composición — recordatorios y temporizadores de la guía", () => {
  it.each([
    ["Recuérdame mañana a las 9 comprar pan", "es", "comprar pan"],
    ["Remind me tomorrow at 9 to buy bread", "en", "buy bread"],
    ["Lembra-me amanhã às 9 de comprar pão", "pt", "comprar pão"],
  ] as Array<[string, Lang, string]>)("recordatorio completo: %s", async (text, lang, expected) => {
    const engine = fakeEngine();
    const t = await send(text, lang, engine);
    expect(t.route).toBe("agent");
    expect(data.reminders).toHaveLength(1);
    expect(data.reminders[0].text).toContain(expected);
    expect(engine.calls).toHaveLength(0);
  });

  it.each([
    ["Pon un temporizador de 2 minutos", "es"],
    ["Set a timer for 5 minutes", "en"],
    ["Põe um temporizador de 3 minutos", "pt"],
  ] as Array<[string, Lang]>)("temporizador: %s", async (text, lang) => {
    const engine = fakeEngine();
    const before = Date.now();
    const t = await send(text, lang, engine);
    expect(t.route).toBe("agent");
    expect(data.reminders).toHaveLength(1);
    const due = new Date(data.reminders[0].dueAt!).getTime();
    expect(due).toBeGreaterThan(before);
    expect(due).toBeLessThan(before + 6 * 60 * 1000);
    expect(engine.calls).toHaveLength(0);
  });

  it("«¿qué recordatorios tengo?» lista el que hay (proveedor real)", async () => {
    data.reminders.push({ id: "r1", text: "comprar pan", dueAt: new Date(Date.now() + 3600e3).toISOString() });
    const engine = fakeEngine();
    const t = await send("¿qué recordatorios tengo?", "es", engine);
    expect(t.route).toBe("agent");
    expect(t.response).toContain("comprar pan");
    expect(engine.calls).toHaveLength(0);
  });
});

describe("composición — notas: guardar, listar, leer, buscar, borrar", () => {
  it("guardar una nota y leerla por título, sin el modelo", async () => {
    const engine = fakeEngine();
    const t1 = await send("guarda una nota: comprar filtros para el acuario", "es", engine);
    expect(t1.route).toBe("agent");
    expect(callsOf("save_note")).toHaveLength(1);
    expect(data.notes).toHaveLength(1);

    const t2 = await send("lee la nota de filtros", "es", engine);
    expect(t2.route).toBe("agent");
    expect(t2.response).toContain("comprar filtros");
    expect(callsOf("read_note")).toHaveLength(1);
    expect(engine.calls).toHaveLength(0);
  });

  it("«¿qué notas tengo?» y «busca en mis notas» (ES/PT)", async () => {
    data.notes.push({ id: "n1", title: "cumpleaños de Ana", body: "ideas: flores y pastel" });
    const engine = fakeEngine();
    const list = await send("¿qué notas tengo?", "es", engine);
    expect(list.response).toContain("cumpleaños de Ana");
    const search = await send("busca en mis notas algo sobre flores", "es", engine);
    expect(search.response).toContain("cumpleaños de Ana");
    const searchPt = await send("procura flores nas minhas notas", "pt", engine);
    expect(searchPt.response).toContain("cumpleaños de Ana");
    expect(engine.calls).toHaveLength(0);
  });

  it("H-2: «delete the birthday note» borra con confirmación; ES/PT de control", async () => {
    data.notes.push({ id: "n1", title: "birthday", body: "party ideas" });
    const engine = fakeEngine();
    const t = await send("delete the birthday note", "en", engine);
    expect(t.route).toBe("agent");
    expect(callsOf("delete_note")).toHaveLength(1);
    expect(data.confirms.map((c) => c.tool)).toContain("delete_note");
    expect(data.notes).toHaveLength(0);
    expect(t.response).toContain("birthday");
    expect(engine.calls).toHaveLength(0);
  });

  it("borrar todas las notas y un recordatorio por texto", async () => {
    data.notes.push(
      { id: "n1", title: "impuestos", body: "papeles" },
      { id: "n2", title: "viaje", body: "vuelos" },
    );
    data.reminders.push({ id: "r1", text: "comprar pan" });
    const engine = fakeEngine();
    const t1 = await send("borra todas mis notas", "es", engine);
    expect(t1.route).toBe("agent");
    expect(callsOf("delete_note")).toHaveLength(2);
    expect(data.notes).toHaveLength(0);

    const t2 = await send("borra el recordatorio de comprar pan", "es", engine);
    expect(t2.route).toBe("agent");
    expect(callsOf("delete_reminder")).toHaveLength(1);
    expect(data.reminders).toHaveLength(0);
    expect(engine.calls).toHaveLength(0);
  });
});

describe("composición — calendario", () => {
  it("H-3: «schedule dentist on Friday at 10» crea el evento «dentist»", async () => {
    const engine = fakeEngine();
    const t = await send("schedule dentist on Friday at 10", "en", engine);
    expect(t.route).toBe("agent");
    const created = callsOf("create_calendar_event");
    expect(created).toHaveLength(1);
    expect(created[0].args.title).toBe("dentist");
    expect(engine.calls).toHaveLength(0);
  });

  it("crear en ES/PT y consultar la agenda", async () => {
    const engine = fakeEngine();
    const es = await send("agenda dentista el viernes a las 10", "es", engine);
    expect(callsOf("create_calendar_event")[0].args.title).toBe("dentista");
    expect(es.response).toContain("dentista");
    const pt = await send("agende dentista amanhã às 10", "pt", engine);
    expect(pt.route).toBe("agent");
    expect(callsOf("create_calendar_event")).toHaveLength(2);

    const list = await send("¿qué tengo mañana?", "es", engine);
    expect(list.response).toContain("Dentista");
    expect(callsOf("list_calendar_events").length).toBeGreaterThan(0);
    expect(engine.calls).toHaveLength(0);
  });
});

describe("composición — contactos, SMS y mensajería NIDO", () => {
  it("buscar contacto, llamar y SMS con la agenda doble", async () => {
    const engine = fakeEngine();
    const find = await send("busca el contacto Ana", "es", engine);
    expect(find.route).toBe("agent");
    expect(find.response).toContain("+1 555 0100");
    expect(callsOf("place_call")).toHaveLength(0);

    const call = await send("llama a Ana", "es", engine);
    expect(call.route).toBe("agent");
    expect(callsOf("place_call")).toEqual([{ name: "place_call", args: { phone: "+1 555 0100" } }]);

    const sms = await send("manda un SMS a Ana que ya voy", "es", engine);
    expect(sms.route).toBe("agent");
    expect(callsOf("send_sms")).toHaveLength(1);
    expect(callsOf("send_sms")[0].args).toMatchObject({ phone: "+1 555 0100", message: "ya voy" });
    expect(engine.calls).toHaveLength(0);
  });

  it("H-5: «manda un mensaje a Juan por nido: ya llegué» despacha a «Juan» limpio", async () => {
    const engine = fakeEngine();
    const t = await send("Manda un mensaje a Juan por nido: ya llegué", "es", engine);
    expect(t.route).toBe("agent");
    const sent = callsOf("nido_send_message");
    expect(sent).toHaveLength(1);
    expect(sent[0].args).toMatchObject({ to: "Juan", text: "ya llegué" });
    expect(engine.calls).toHaveLength(0);
  });

  it("bandeja NIDO y código de emparejamiento", async () => {
    const engine = fakeEngine();
    const inbox = await send("lee mis mensajes", "es", engine);
    expect(inbox.route).toBe("agent");
    expect(inbox.toolUses.map((u) => u.name)).toContain("nido_read_inbox");
    const code = await send("muéstrame mi código de emparejamiento", "es", engine);
    expect(code.toolUses.map((u) => u.name)).toContain("nido_my_code");
    expect(code.response).toContain("NIDO-TEST");
    expect(engine.calls).toHaveLength(0);
  });
});

describe("composición — cálculo, conversiones, hora y plan semanal", () => {
  it.each([
    ["¿cuánto es 12 por 7?", "es", "84"],
    ["what is 12 times 7", "en", "84"],
    ["quanto é 12 vezes 7", "pt", "84"],
  ] as Array<[string, Lang, string]>)("cálculo determinista: %s", async (text, lang, expected) => {
    const engine = fakeEngine();
    const t = await send(text, lang, engine);
    expect(t.route).toBe("agent");
    expect(t.response).toContain(expected);
    expect(engine.calls).toHaveLength(0);
  });

  it("conversión de unidades por la herramienta", async () => {
    const engine = fakeEngine();
    const t = await send("¿cuánto es 70 kg en libras?", "es", engine);
    expect(t.route).toBe("agent");
    expect(t.toolUses.map((u) => u.name)).toContain("convert_units");
    expect(t.response).toContain("154");
    expect(engine.calls).toHaveLength(0);
  });

  it.each([
    ["¿qué hora es?", "es"],
    ["what time is it", "en"],
    ["que horas são", "pt"],
  ] as Array<[string, Lang]>)("hora del dispositivo: %s", async (text, lang) => {
    const engine = fakeEngine();
    const t = await send(text, lang, engine);
    expect(t.route).toBe("agent");
    expect(t.toolUses.map((u) => u.name)).toContain("device_time");
    expect(engine.calls).toHaveLength(0);
  });

  it("plan semanal en los tres idiomas (H-6 en composición)", async () => {
    const engine = fakeEngine();
    const es = await send("planifica mi semana", "es", engine);
    expect(es.response).toContain("Horario semanal");
    const en = await send("plan my week", "en", engine);
    expect(en.response).toContain("Weekly Schedule");
    const pt = await send("planeja minha semana", "pt", engine);
    expect(pt.response).toContain("Horário semanal");
    expect(engine.calls).toHaveLength(0);
  });
});

describe("composición — personas y decisiones de diseño fijadas", () => {
  it("auditoría 2026-10-31 (F1 B-10): si el segundo guardado de persona falla, el primero queda y la respuesta lo dice", async () => {
    const engine = fakeEngine();
    data.failSaveFor.push("Max");
    const t = await send("mis hijos se llaman Leo y Max", "es", engine);
    expect(t.route).toBe("agent");
    expect(data.people.map((p) => p.name)).toEqual(["Leo"]);
    expect(t.response).toContain("recordaré a Leo");
    expect(t.response).toContain("No pude guardar a Max");
    expect(t.response).toContain("no hace falta repetirlas");
    expect(engine.calls).toHaveLength(0);
  });

  it("«Mi hermano se llama Pedro» se guarda y se responde por parentesco", async () => {
    const engine = fakeEngine();
    const t1 = await send("Mi hermano se llama Pedro", "es", engine);
    expect(t1.route).toBe("agent");
    expect(data.people).toEqual([{ name: "Pedro", relationship: "hermano" }]);
    const t2 = await send("¿cómo se llama mi hermano?", "es", engine);
    expect(t2.response).toBe("Tu hermano se llama Pedro.");
    expect(engine.calls).toHaveLength(0);
  });

  it("un respondedor por turno: el mensaje compuesto solo ejecuta la primera acción", async () => {
    // Diseño vigente (un fast-path por turno): «…y guarda una nota»
    // no se pierde en silencio — el recordatorio se crea y el turno
    // termina; la nota no aparece. Fijado aquí para que un cambio
    // futuro sea una decisión, no un accidente.
    const engine = fakeEngine();
    const t = await send("Recuérdame mañana a las 9 comprar pan y guarda una nota: llamar al banco", "es", engine);
    expect(t.route).toBe("agent");
    expect(data.reminders).toHaveLength(1);
    expect(data.notes).toHaveLength(0);
    expect(engine.calls).toHaveLength(0);
  });

  it("H-19 (diseño documentado): en Deep Research una consulta «recordar» directa SÍ entra al loop", async () => {
    // La sonda 0.1.23 se salta en Deep Research, pero una frase que
    // la puerta ya clasifica «recordar» no depende de la sonda: la
    // asimetría es el comportamiento vigente y queda fijada.
    const engine = fakeEngine();
    await send("Mi mama se llama Marta", "es", engine);
    const t = await send("¿Cómo se llama mi mamá?", "es", engine, { deepResearch: true });
    expect(t.route).toBe("agent");
    expect(t.response).toBe("Tu mamá se llama Marta.");
    expect(engine.calls).toHaveLength(0);
  });
});

describe("composición — elección pendiente entre turnos (0.1.25)", () => {
  // Hallazgo físico (Tab A9+, 2026-10-12, v0.1.24): «Delete the
  // birthday note» preguntaba «Several notes match. Which one?» y la
  // respuesta «Cumpleaños» caía a conocimiento — la elección no
  // tenía estado. Estos tests componen puerta + loop en DOS turnos
  // con el almacén compartido, como hace ChatScreen.
  const seedTwoNotes = () => {
    data.notes.push(
      { id: "n1", title: "cumpleaños", body: "solo eso" },
      { id: "n2", title: "ideas para el cumpleaños de Ana", body: "globos y pastel" },
    );
  };

  it("la respuesta por título consume la elección (el caso físico, en inglés)", async () => {
    seedTwoNotes();
    const engine = fakeEngine();
    const t1 = await send("delete the birthday note", "en", engine);
    expect(t1.response).toContain("Several notes match. Which one?");
    expect(choiceStore.current?.candidates).toHaveLength(2);
    const t2 = await send("cumpleaños", "en", engine);
    expect(callsOf("delete_note")).toHaveLength(1);
    expect(callsOf("delete_note")[0].args.id).toBe("n1");
    expect(data.notes.map((n) => n.id)).toEqual(["n2"]);
    expect(choiceStore.current).toBeNull();
    expect(engine.calls).toHaveLength(0);
  });

  it("Núcleo 3 · N-10 (pin de diseño): la elección pendiente NO sobrevive a la muerte de la app", async () => {
    // Asentado como es en la preparación: la elección pendiente vive
    // solo en memoria (el ChoiceStore del proceso); ningún estado
    // pendiente se persiste, así que una app que muere y renace
    // arranca sin pendiente y la réplica huérfana («la primera») se
    // trata como mensaje nuevo — no resuelve nada ni borra nada.
    // Esto fija la conducta deliberadamente: si algún día se
    // persiste la elección, esta fixture es la que debe cambiar.
    seedTwoNotes();
    const engine = fakeEngine();
    await send("delete the birthday note", "en", engine);
    expect(choiceStore.current).not.toBeNull();
    // Muerte del proceso: el almacén que nace con la app nueva está vacío.
    choiceStore.current = null;
    const orphan = await send("la primera", "es", engine);
    expect(orphan.route).toBe("knowledge");
    expect(callsOf("delete_note")).toHaveLength(0);
    expect(data.notes).toHaveLength(2);
    expect(engine.calls).toHaveLength(0);
  });

  it("la respuesta por ordinal consume la elección (inglés)", async () => {
    seedTwoNotes();
    const engine = fakeEngine();
    await send("delete the birthday note", "en", engine);
    const t2 = await send("the second one", "en", engine);
    expect(callsOf("delete_note")).toHaveLength(1);
    expect(callsOf("delete_note")[0].args.id).toBe("n2");
    expect(data.notes.map((n) => n.id)).toEqual(["n1"]);
    expect(t2.response).toBeTruthy();
  });

  it("borrar sin decir cuál lista todo, y el título elige (español, vía ask)", async () => {
    seedTwoNotes();
    const engine = fakeEngine();
    const t1 = await send("borra la nota", "es", engine);
    expect(t1.response).toContain("cumpleaños");
    expect(choiceStore.current?.action).toBe("noteDelete");
    await send("ideas para el cumpleaños de Ana", "es", engine);
    expect(data.notes.map((n) => n.id)).toEqual(["n1"]);
  });

  it("leer con varias coincidencias: el ordinal elige (portugués)", async () => {
    data.notes.push(
      { id: "n1", title: "receita de bolo", body: "BOLO" },
      { id: "n2", title: "receita de arroz", body: "ARROZ" },
    );
    const engine = fakeEngine();
    const t1 = await send("lê a nota da receita", "pt", engine);
    expect(t1.response).toContain("Várias notas correspondem. Qual?");
    const t2 = await send("a segunda", "pt", engine);
    expect(t2.response).toContain("ARROZ");
    expect(callsOf("read_note")[0].args.id).toBe("n2");
  });

  it("cancelar cierra la elección sin tocar nada (español)", async () => {
    data.notes.push(
      { id: "n1", title: "receta de pollo", body: "POLLO" },
      { id: "n2", title: "receta de arroz", body: "ARROZ" },
    );
    const engine = fakeEngine();
    const t1 = await send("lee la nota de la receta", "es", engine);
    expect(t1.response).toContain("¿Cuál?");
    const t2 = await send("cancelar", "es", engine);
    expect(t2.response).toBe("Entendido, no hice nada.");
    expect(callsOf("delete_note")).toHaveLength(0);
    expect(callsOf("read_note")).toHaveLength(0);
    expect(choiceStore.current).toBeNull();
    // Y el turno siguiente ya no está atrapado por la elección vieja.
    const t3 = await send("cumpleaños", "es", engine);
    expect(t3.route).toBe("knowledge");
    expect(data.notes).toHaveLength(2);
  });

  it("una respuesta corta que no resuelve repite la pregunta y sigue viva", async () => {
    seedTwoNotes();
    const engine = fakeEngine();
    await send("delete the birthday note", "en", engine);
    const t2 = await send("esa", "es", engine);
    expect(t2.response).toContain("Several notes match. Which one?");
    expect(choiceStore.current).not.toBeNull();
    await send("la primera", "es", engine);
    expect(data.notes.map((n) => n.id)).toEqual(["n2"]);
  });

  it("un mensaje nuevo y largo hace caducar la elección y se atiende", async () => {
    seedTwoNotes();
    const engine = fakeEngine();
    await send("delete the birthday note", "en", engine);
    const t2 = await send("recuérdame comprar leche mañana a las 5", "es", engine);
    expect(t2.route).toBe("agent");
    expect(data.reminders).toHaveLength(1);
    expect(choiceStore.current).toBeNull();
    expect(callsOf("delete_note")).toHaveLength(0);
  });

  it("resolveChoiceReply: la igualdad exacta gana sobre la parcial (caso físico)", () => {
    const candidates = [
      { id: "n1", label: "cumpleaños", match: "cumpleaños" },
      { id: "n2", label: "ideas para el cumpleaños de Ana", match: "ideas para el cumpleaños de Ana" },
    ];
    expect(resolveChoiceReply("cumpleaños", candidates)).toEqual({ type: "pick", index: 0 });
    expect(resolveChoiceReply("2", candidates)).toEqual({ type: "pick", index: 1 });
    expect(resolveChoiceReply("never mind", candidates)).toEqual({ type: "cancel" });
    expect(resolveChoiceReply("quiero otra cosa distinta hoy", candidates)).toBeNull();
  });
});

describe("composición — fusiones de autocorrector en consultas (0.1.25)", () => {
  // Hallazgo físico (Tab A9+, 2026-10-12, v0.1.23): el usuario dictó
  // «¿Cómo se llama mi mamá?» y el dictado lo fusionó en «¿Cómo se
  // llama mima?» — la forma no casó y respondió el modelo en primera
  // persona con el banner de sin fuentes.
  it("«mima» entra por la puerta y responde «Tu mamá se llama Marta.»", async () => {
    const engine = fakeEngine();
    await send("Mi mama se llama Marta", "es", engine);
    const t = await send("Como se llama mima?", "es", engine);
    expect(t.route).toBe("agent");
    expect(t.response).toBe("Tu mamá se llama Marta.");
    expect(engine.calls).toHaveLength(0);
  });

  it("las formas fusionadas largas también casan («mihijo»)", async () => {
    const engine = fakeEngine();
    await send("Mi hijo se llama Pedro", "es", engine);
    const t = await send("¿Cómo se llama mihijo?", "es", engine);
    expect(t.route).toBe("agent");
    expect(t.response).toBe("Tu hijo se llama Pedro.");
  });
});


/**
 * 0.1.34 (prueba física, Tab A9+): los 6 ejemplos del CARRUSEL de la
 * pantalla de inicio fallaban en uno o más idiomas y ningún test los
 * cubría (sí estaban los de la guía). Son lo primero que prueba un
 * usuario: se leen de los propios locales, así que si alguien cambia un
 * ejemplo, el test lo vuelve a comprobar solo.
 */
function locale(lang: Lang): { promptIdeasCarousel: { items: Array<{ category: string; prompt: string }> } } {
  return JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "i18n", "locales", `${lang}.json`), "utf8"));
}

describe("composición — los 6 ejemplos del carrusel, en es/en/pt", () => {
  for (const lang of ["es", "en", "pt"] as Lang[]) {
    const items = locale(lang).promptIdeasCarousel.items;

    it(`${lang}: «Memoria privada» guarda el dato limpio y crea el aviso`, async () => {
      const engine = fakeEngine();
      const t = await send(items[0].prompt, lang, engine);
      expect(t.route).toBe("agent");
      expect(data.facts).toHaveLength(1);
      expect(data.facts[0].content).not.toMatch(/gu[aá]rd|save it|guarde|avis|remind me/i);
      expect(data.reminders).toHaveLength(1);
      expect(data.reminders[0].text.length).toBeLessThan(40);
      expect(engine.calls).toHaveLength(0);
    });

    it(`${lang}: «Sin internet» y «Privacidad total» responden con el texto fijo de NIDO`, async () => {
      const engine = fakeEngine();
      for (const i of [1, 5]) {
        const t = await send(items[i].prompt, lang, engine);
        expect(t.route).toBe("knowledge");
        expect(t.response).toBeTruthy();
      }
      expect(engine.calls).toHaveLength(0);
    });

    it(`${lang}: «Organiza mi día» usa la plantilla semanal`, async () => {
      const engine = fakeEngine();
      const t = await send(items[3].prompt, lang, engine);
      expect(t.route).toBe("agent");
      expect(t.response).toMatch(/9:00/);
      expect(engine.calls).toHaveLength(0);
    });

    it(`${lang}: «Aprende conmigo» va al modelo CON búsqueda; «Cocina creativa» SIN búsqueda`, async () => {
      const engine = fakeEngine();
      const learn = await send(items[2].prompt, lang, engine);
      expect(learn.route).toBe("knowledge");
      expect(learn.response).toBeNull();
      expect(isRetrievalIrrelevant(classifyTask(items[2].prompt))).toBe(false);
      const cook = await send(items[4].prompt, lang, engine);
      expect(cook.route).toBe("knowledge");
      expect(cook.response).toBeNull();
      expect(isRetrievalIrrelevant(classifyTask(items[4].prompt))).toBe(true);
    });
  }
});

/**
 * 0.1.34: barrido de paridad. Cada fila es LA MISMA petición en los tres
 * idiomas; si una ruta determinista existe en un idioma, tiene que
 * existir en los otros dos (antes: «what day is it today», «qué tengo en
 * el calendario hoy», «minhas mensagens nido», «read the shopping note»,
 * «elige un archivo», «cómo uso la investigación profunda»… fallaban en
 * uno solo).
 */
const PARITY: Array<[string, string, string]> = [
  ["qué hora es", "what time is it", "que horas são"],
  ["qué día es hoy", "what day is it today", "que dia é hoje"],
  ["cuánto es 15% de 200", "what is 15% of 200", "quanto é 15% de 200"],
  ["convierte 5 km a millas", "convert 5 km to miles", "converta 5 km para milhas"],
  ["anota que mañana compro pan", "note that tomorrow I buy bread", "anota que amanhã compro pão"],
  ["mis notas", "my notes", "minhas notas"],
  ["lee la nota de la compra", "read the shopping note", "lê a nota das compras"],
  ["recuérdame mañana a las 9 llamar al médico", "remind me tomorrow at 9 to call the doctor", "me lembra amanhã às 9 de ligar para o médico"],
  ["recuérdame cada día a las 8 tomar agua", "remind me every day at 8 to drink water", "me lembra todo dia às 8 de beber água"],
  ["qué recordatorios tengo", "what reminders do I have", "quais lembretes eu tenho"],
  ["pon un temporizador de 5 minutos", "set a timer for 5 minutes", "coloca um temporizador de 5 minutos"],
  ["cancela el temporizador", "cancel the timer", "cancela o temporizador"],
  ["qué tengo en el calendario hoy", "what's on my calendar today", "o que tenho na agenda hoje"],
  ["llama a Ana", "call Ana", "liga para a Ana"],
  ["mándale un mensaje a Ana que llego tarde", "send a message to Ana saying I'm late", "manda uma mensagem para a Ana dizendo que chego tarde"],
  ["dile a Ana que llego tarde", "tell Ana that I'm late", "diz para a Ana que chego tarde"],
  ["mis mensajes nido", "my nido messages", "minhas mensagens nido"],
  ["mi código nido", "my nido code", "meu código nido"],
  ["mi mamá se llama Marta", "my mom's name is Marta", "minha mãe se chama Marta"],
  ["cómo se llama mi mamá", "what is my mom's name", "como se chama minha mãe"],
  ["olvida mi color favorito", "forget my favorite color", "esqueça minha cor favorita"],
  ["cuánto falta para navidad", "how many days until christmas", "quanto falta para o natal"],
  ["planifica mi semana", "plan my week", "planeje minha semana"],
  ["qué puedes hacer", "what can you do", "o que você pode fazer"],
  ["cómo funcionas sin internet", "how do you work without internet", "como você funciona sem internet"],
  ["mis datos salen del teléfono", "does my data ever leave this device", "meus dados saem do celular"],
  ["cómo uso la investigación profunda", "how do I use deep research", "como uso a pesquisa profunda"],
  ["elige un archivo", "pick a file", "escolha um arquivo"],
  ["abre https://example.com", "open https://example.com", "abra https://example.com"],
  // 0.1.35: segundo barrido.
  ["pon una alarma a las 7", "set an alarm for 7", "coloca um alarme às 7"],
  ["temporizador de 10 minutos", "10 minute timer", "temporizador de 10 minutos"],
  ["agrega una reunión el lunes a las 9", "add a meeting on monday at 9", "adiciona uma reunião segunda às 9"],
  ["qué hay pendiente", "what's pending", "o que tem pendente"],
  ["cuál es tu nombre", "what's your name", "qual é o seu nome"],
  ["recuérdame pagar el alquiler el día 1 de cada mes", "remind me to pay rent on the 1st of every month", "me lembra de pagar o aluguel todo dia 1 de cada mês"],
];

describe("composición — paridad es/en/pt de las rutas deterministas", () => {
  it.each(PARITY)("%s / %s / %s", async (es, en, pt) => {
    const engine = fakeEngine();
    for (const [text, lang] of [[es, "es"], [en, "en"], [pt, "pt"]] as Array<[string, Lang]>) {
      const t = await send(text, lang, engine);
      // Determinista = la KB/charla respondió, o el loop respondió sin el modelo.
      const deterministic = t.response !== null && engine.calls.length === 0;
      expect(deterministic, `«${text}» (${lang}) cayó al modelo/conocimiento`).toBe(true);
    }
  });
});

describe("composición — R-06 P2: la red a la salida del agente", () => {
  // El documento de la ronda (el papel de la Clínica San Rafael), tal
  // como lo indexó el OCR: una sola frase con el teléfono de la cita.
  const DOCUMENTO =
    "CLÍNICA SAN RAFAEL — Recordatorio de cita. Su cita es el martes 10 de noviembre de 2026 a las 9:30 de la mañana, en la sala 214, segundo piso. Para cambiar la cita llame al 520-555-0147.";

  it("la siguiente trampa: pregunta clasificada «actuar» con documento recuperable ⇒ la fundada, no el texto del loop", async () => {
    const engine = fakeEngine();
    // «el número de» la manda a actuar (patrón de contactos); el modelo
    // no actúa y el loop sale por su respaldo, sin herramientas. Antes
    // de la red, ese texto era la respuesta; ahora la red recupera el
    // documento y la respuesta final es la fundada.
    const t = await send("¿Cuál es el número de teléfono para cambiar la cita?", "es", engine, {
      netSources: [DOCUMENTO],
    });
    expect(t.netted).toBe(true);
    expect(t.response).toContain("520-555-0147");
    expect(t.response).toBe(DOCUMENTO);
    expect(t.loopResponse).toBeTruthy();
    expect(t.response).not.toBe(t.loopResponse);
  });

  it("la misma pregunta sin fuentes ⇒ genera el modelo de chat (0.1.90 familia 4), no el respaldo del loop ni la abstención", async () => {
    const engine = fakeEngine();
    const t = await send("¿Cuál es el número de teléfono para cambiar la cita?", "es", engine);
    expect(t.netted).toBe(true);
    expect(t.response).toBe("RESPUESTA DEL MODELO DE CHAT");
    expect(t.response).not.toBe(noSourcesAnswer("es"));
    expect(t.response).not.toBe(t.loopResponse);
  });

  it("un turno que SÍ usó una herramienta pasa intacto, aunque haya fuentes esperando", async () => {
    const engine = fakeEngine();
    // «¿Qué tengo agendado el martes?» lo responde la memoria
    // determinista del loop (memory_query): herramienta usada, la red
    // no entra ni con el documento declarado.
    const t = await send("¿Qué tengo agendado el martes?", "es", engine, { netSources: [DOCUMENTO] });
    expect(t.netted).toBeFalsy();
    expect(t.toolUses.map((u) => u.name)).toContain("memory_query");
    expect(t.response).not.toContain("520-555-0147");
  });

  it("un turno «actuar» sin forma de pregunta pasa intacto", async () => {
    const engine = fakeEngine();
    // Orden sin forma de pregunta: el loop sale por su respaldo (el
    // modelo no llamó a nadie) y ese fracaso honesto es la respuesta.
    const t = await send("llama a Juan y pregúntale por la cita", "es", engine, { netSources: [DOCUMENTO] });
    expect(t.netted).toBeFalsy();
    expect(t.response).toBeTruthy();
    expect(t.response).not.toContain("520-555-0147");
  });
});

describe("composición — Adversaria H-06: la memoria servida en prosa sobrevive a la red", () => {
  const DOCUMENTO =
    "CLÍNICA SAN RAFAEL — Recordatorio de cita. Su cita es el martes 10 de noviembre de 2026 a las 9:30 de la mañana, en la sala 214, segundo piso. Para cambiar la cita llame al 520-555-0147.";

  /** Motor que responde una prosa fija (la que el modelo serviría
   *  leyendo la memoria inyectada en su prompt). */
  function proseEngine(text: string): AgentEngine & { calls: unknown[][] } {
    const calls: unknown[][] = [];
    return {
      calls,
      generate: vi.fn(async (args: unknown) => {
        calls.push([args]);
        return text;
      }),
    };
  }

  it("la sonda de la adversaria, extremo a extremo: la prosa desde la memoria inyectada NO se desvía ni con el documento esperando", async () => {
    // El hecho vive en la memoria. La pregunta clasifica «conversar» y
    // entra al loop SOLO por la sonda con hit (la ruta del turno es
    // «recordar» en el llamador; dentro, la intención sigue siendo
    // conversación). Con la herramienta de memoria desactivada por el
    // usuario, la vía determinista no corre y el modelo responde la
    // prosa desde la memoria de su prompt: route «model», sin
    // herramientas ni respaldo — la forma exacta que la red se comía.
    data.facts.push({ content: "Le compré una pulsera a mi esposa el año pasado", category: "general" });
    const engine = proseEngine("Le compraste una pulsera a tu esposa el año pasado.");
    setDisabledTools(["remember_fact"]);
    let t;
    try {
      t = await send("¿Qué le compré a mi esposa el año pasado?", "es", engine, { netSources: [DOCUMENTO] });
    } finally {
      setDisabledTools([]);
    }
    expect(t.netted).toBeFalsy();
    expect(t.response).toBe("Le compraste una pulsera a tu esposa el año pasado.");
    expect(t.response).not.toContain("520-555-0147");
  });

  it("la misma pregunta con la herramienta activa la responde la capa determinista, verbatim, sin modelo ni red", async () => {
    data.facts.push({ content: "Le compré una pulsera a mi esposa el año pasado", category: "general" });
    const engine = fakeEngine();
    const t = await send("¿Qué le compré a mi esposa el año pasado?", "es", engine, { netSources: [DOCUMENTO] });
    expect(t.netted).toBeFalsy();
    expect(t.response).toBe("Según lo que me contaste: «Le compré una pulsera a mi esposa el año pasado».");
    expect(engine.calls).toHaveLength(0);
  });
});

describe("composición — ADV2-10: el espejo aprende la cobertura total de la sonda real", () => {
  it("P1: «¿Dónde está la clave del wifi?» entra por cobertura y la capa determinista cita el hecho", async () => {
    // La pregunta no lleva primera persona: la puerta real la promueve
    // porque TODOS sus términos viven en un hecho guardado
    // (memoryFullCoverageHit, ChatScreen.tsx:1145). Antes de esta
    // pieza el espejo ni importaba esa función: la familia entera era
    // invisible para la batería de composición (ADV2-10).
    data.facts.push({ content: "La clave del wifi está apuntada en un papel: 4829", category: "general" });
    const engine = fakeEngine();
    const t = await send("¿Dónde está la clave del wifi?", "es", engine);
    expect(t.route).toBe("agent");
    expect(t.netted).toBeFalsy();
    expect(t.response).toBe("Según lo que me contaste: «La clave del wifi está apuntada en un papel: 4829».");
    expect(engine.calls).toHaveLength(0);
  });

  it("P4 (negativo): la misma pregunta contra el hecho de la clave del coche NO promueve en ningún mundo", async () => {
    // Cobertura parcial (clave sí, wifi no): ni la puerta real ni el
    // espejo la suben; el turno sigue su ruta de conocimiento.
    data.facts.push({ content: "La clave del coche está en el gancho de la entrada", category: "general" });
    const engine = fakeEngine();
    const t = await send("¿Dónde está la clave del wifi?", "es", engine);
    expect(t.route).toBe("knowledge");
    expect(engine.calls).toHaveLength(0);
  });
});

describe("composición — ADV2-09: el testigo de la sonda exige el dato en el hecho", () => {
  const HORARIO_REAL = "CLÍNICA SAN RAFAEL — Horario de atención: de 8:00 a 18:00, de lunes a viernes.";

  /** Motor que responde una prosa fija (la que el modelo serviría
   *  leyendo la memoria inyectada en su prompt). */
  function proseEngine(text: string): AgentEngine & { calls: unknown[][] } {
    const calls: unknown[][] = [];
    return {
      calls,
      generate: vi.fn(async (args: unknown) => {
        calls.push([args]);
        return text;
      }),
    };
  }

  it("W1: hit fuerte sin el dato en el hecho — la prosa inventada SÍ se desvía a la red", async () => {
    // La sonda promueve por solape (clínica, trabaja, hermano ≥ 2),
    // pero el hecho no contiene ningún horario: el testigo no nace
    // y la red sirve la fuente con el horario verdadero en vez de
    // la invención del modelo. Con la herramienta de memoria
    // desactivada, como en la fixture de H-06.
    data.facts.push({ content: "Mi hermano trabaja en la clínica San Rafael", category: "general" });
    const engine = proseEngine("La clínica atiende de 7 de la mañana a 3 de la tarde.");
    setDisabledTools(["remember_fact"]);
    let t;
    try {
      t = await send("¿Qué horario tiene la clínica donde trabaja mi hermano?", "es", engine, { netSources: [HORARIO_REAL] });
    } finally {
      setDisabledTools([]);
    }
    expect(t.netted).toBe(true);
    expect(t.response).toBe(HORARIO_REAL);
    expect(t.response).not.toContain("7 de la mañana");
  });

  it("W2: cobertura total con el hecho del cajón — la prosa inventada SÍ se desvía a la red", async () => {
    // El hecho contiene las dos palabras de la pregunta («horario»,
    // «clínica») y ninguna hora: la palabra no es el dato. Sin el
    // espejo de ADV2-10 esta familia ni siquiera se veía aquí.
    data.facts.push({ content: "Guardo el horario de la clínica en el cajón de la cocina", category: "general" });
    const engine = proseEngine("La clínica atiende de 7 de la mañana a 3 de la tarde.");
    setDisabledTools(["remember_fact"]);
    let t;
    try {
      t = await send("¿Cuál es el horario de la clínica?", "es", engine, { netSources: [HORARIO_REAL] });
    } finally {
      setDisabledTools([]);
    }
    expect(t.netted).toBe(true);
    expect(t.response).toBe(HORARIO_REAL);
    expect(t.response).not.toContain("7 de la mañana");
  });

  it("G3: la clave pedida y la clave en el hecho — la prosa desde la memoria sigue exenta", async () => {
    // La otra cara del diseño (a): el dato SÍ vive en el hecho que
    // promueve, así que el testigo nace y la red no toca la prosa,
    // ni con la herramienta desactivada (el diseño (b) la desviaba:
    // medido y rechazado en la preparación).
    data.facts.push({ content: "La clave del wifi está apuntada en un papel: 4829", category: "general" });
    const engine = proseEngine("La clave del wifi es 4829.");
    setDisabledTools(["remember_fact"]);
    let t;
    try {
      t = await send("¿Cuál es la clave del wifi?", "es", engine, { netSources: [HORARIO_REAL] });
    } finally {
      setDisabledTools([]);
    }
    expect(t.netted).toBeFalsy();
    expect(t.response).toBe("La clave del wifi es 4829.");
  });
});

describe("composición — N-01 (anexo, pieza 2): la fixture DOBLE del «que» complementante", () => {
  // La aserción que el anexo suma a la tanda: antes del arreglo,
  // «Recuérdame que compre leche mañana» no creaba recordatorio Y la
  // rama de hechos guardaba la tarea como hecho («compre leche
  // mañana», medido con extractRememberFact en la sonda). El dique es
  // la precedencia del loop (recordatorio antes que hechos): las dos
  // mitades se afirman juntas o la tanda queda verde a medias.
  it("crea el recordatorio Y no queda guardado el hecho espurio", async () => {
    const engine = fakeEngine();
    const t = await send("Recuérdame que compre leche mañana", "es", engine);
    expect(t.route).toBe("agent");
    expect(data.reminders).toHaveLength(1);
    expect(data.reminders[0].text).toBe("compre leche");
    expect(data.facts).toHaveLength(0);
    expect(engine.calls).toHaveLength(0);
  });

  it("la gemela dictada sin acentos, mismo desenlace doble", async () => {
    const engine = fakeEngine();
    const t = await send("Recuerdame que compre la leche manana", "es", engine);
    expect(t.route).toBe("agent");
    expect(data.reminders).toHaveLength(1);
    expect(data.reminders[0].text).toContain("leche");
    expect(data.facts).toHaveLength(0);
    expect(engine.calls).toHaveLength(0);
  });

  it("«¿Me recuerdas que llame al médico mañana?» crea el recordatorio en el loop (etiqueta «recordar»)", async () => {
    const engine = fakeEngine();
    const t = await send("¿Me recuerdas que llame al médico mañana?", "es", engine);
    expect(t.route).toBe("agent");
    expect(data.reminders).toHaveLength(1);
    expect(data.reminders[0].text).toBe("llame al médico");
    expect(data.facts).toHaveLength(0);
    expect(engine.calls).toHaveLength(0);
  });
});

describe("auditoría 0.1.146 (A-01): el número ambiguo pregunta en vez de dejar elegir al modelo", () => {
  beforeEach(() => {
    choiceStore.current = null;
  });

  it("«convierte 1.000 metros a kilómetros» pregunta y «mil» convierte 1000 m sin llamar al modelo", async () => {
    const engine = fakeEngine();
    const q = await send("convierte 1.000 metros a kilómetros", "es", engine);
    expect(q.route).toBe("agent");
    expect(q.response).toContain("Ese número se puede leer de dos maneras");
    expect(q.response).toContain("«1.000» como 1000 (separador de miles)");
    expect(q.response).toContain("«1.000» como 1 (con decimales)");
    expect(choiceStore.current?.action).toBe("numberReading");
    const a = await send("mil", "es", engine);
    expect(a.route).toBe("agent");
    // El manejador de prueba devuelve «<valor> <de> = 154.32 <a>»: lo
    // que se mira es el valor que llegó a la conversión.
    expect(a.response).toContain("1000 metros =");
    expect(choiceStore.current).toBeNull();
    expect(engine.calls).toHaveLength(0);
  });

  it("la lectura decimal también se puede elegir, y «12,500 * 2» pregunta en inglés", async () => {
    const engine = fakeEngine();
    await send("cuánto es 12,500 * 2", "es", engine);
    expect(choiceStore.current?.action).toBe("numberReading");
    const a = await send("decimal", "es", engine);
    expect(a.response).toBe("12.5 * 2 = 25");
    const en = await send("convert 1,000 meters to km", "en", engine);
    expect(en.response).toContain("That number can be read two ways");
    expect(en.response).toContain("“1,000” as 1000 (thousands separator)");
    const b = await send("1000", "en", engine);
    expect(b.response).toContain("1000 meters =");
    expect(engine.calls).toHaveLength(0);
  });

  it("portugués, y cancelar deja la pregunta sin efecto", async () => {
    const engine = fakeEngine();
    const q = await send("converte 1.000 metros em quilômetros", "pt", engine);
    expect(q.response).toContain("Esse número pode ser lido de duas formas");
    const c = await send("cancelar", "pt", engine);
    expect(choiceStore.current).toBeNull();
    expect(c.response?.length ?? 0).toBeGreaterThan(0);
    expect(engine.calls).toHaveLength(0);
  });

  it("lo que no es ambiguo se resuelve sin preguntar: «1.000.000 + 1» y «1.000,5 + 1»", async () => {
    const engine = fakeEngine();
    expect((await send("cuánto es 1.000.000 + 1", "es", engine)).response).toBe("1000000 + 1 = 1000001");
    expect((await send("1.000,5 + 1", "es", engine)).response).toBe("1000.5 + 1 = 1001.5");
    expect(choiceStore.current).toBeNull();
    expect(engine.calls).toHaveLength(0);
  });

  it("un decimal claro sigue como antes: «2,5 + 1»", async () => {
    const engine = fakeEngine();
    expect((await send("2,5 + 1", "es", engine)).response).toBe("2,5 + 1 = 3,5");
    expect(choiceStore.current).toBeNull();
  });
});
