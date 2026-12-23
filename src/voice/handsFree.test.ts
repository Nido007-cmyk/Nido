/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Modo conversación (manos libres): el bucle escuchar, pensar, hablar. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetHandsFreeForTests,
  HANDS_FREE_MAX_MISSES,
  isHandsFreeActive,
  isCourtesyOnly,
  isStopPhrase,
  normalizeUtterance,
  startHandsFree,
  turnOutcome,
  type HandsFreeDeps,
  type HandsFreeState,
  type HandsFreeTurn,
} from "./handsFree";
import type { VoiceEvent } from "./VoiceInput";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type Heard = string | null | { events: VoiceEvent[]; text: string | null };

/** Piezas falsas: lo que «se oye» y lo que «responde» cada turno, en orden. */
function fakes(heard: Heard[], turns: HandsFreeTurn[] = []) {
  const log: string[] = [];
  const states: HandsFreeState[] = [];
  let listening: ((t: string | null) => void) | null = null;
  const deps: HandsFreeDeps & { spoken: string[]; submitted: string[]; awake: boolean[] } = {
    spoken: [],
    submitted: [],
    awake: [],
    listen: vi.fn(async (onEvent) => {
      log.push("listen");
      const next = heard.shift();
      if (next === undefined) {
        // Sin más guion: la escucha queda abierta hasta que alguien la corte.
        return new Promise<string | null>((r) => {
          listening = r;
        });
      }
      if (next && typeof next === "object") {
        next.events.forEach(onEvent);
        return next.text;
      }
      return next;
    }),
    cancelListen: vi.fn(async () => {
      log.push("cancel");
      listening?.(null);
    }),
    submit: vi.fn(async (text: string): Promise<HandsFreeTurn> => {
      log.push(`submit:${text}`);
      deps.submitted.push(text);
      return turns.shift() ?? { kind: "answer", text: `respuesta a ${text}` };
    }),
    speak: vi.fn(async (text: string) => {
      log.push(`speak:${text}`);
      deps.spoken.push(text);
    }),
    stopSpeaking: vi.fn(() => {
      log.push("stopSpeaking");
    }),
    notice: (k) => `[${k}]`,
    keepAwake: (on) => {
      deps.awake.push(on);
    },
    onState: (s) => {
      states.push(s);
    },
    wait: async () => {},
  };
  return { deps, log, states };
}

beforeEach(() => __resetHandsFreeForTests());

describe("frases de parada", () => {
  it.each([
    "Terminar", "¡Basta!", "adiós", "vale, terminar", "Terminar, gracias", "Stop", "goodbye", "That's all",
    "ok bye", "tchau", "pode parar", "Chega", "eso es todo", "salir", "parar",
    // H-9: las órdenes largas que quedan en lugar de las palabras sueltas.
    "cerrar", "end conversation", "terminar a conversa",
    // V-3: «ya está» es frase de parada aunque «ya» sea también relleno.
    "ya está", "bueno, ya está", "ya está, gracias",
  ])("«%s» cierra la conversación", (t) => {
    expect(isStopPhrase(t)).toBe(true);
  });

  it.each([
    "para qué sirve esto", "Stop the timer", "termina la frase: hola", "adiós a la gripe, cómo", "", "gracias", "vale",
    // H-9: «para» y «sal» sueltas ya no paran (palabra corriente y ambigua).
    "para.", "nido, para", "sal", "sal, por favor",
    "bye the way, what time is it", "fin de semana en Lisboa",
    // V-3: «ya» como relleno suelto o dentro de una frase no para nada.
    "ya", "ya viene el autobús", "ya te dije que no",
    // H-9 (I-17): «para» y «sal» sueltas ya no paran el modo manos libres:
    // «sal» puede ser la sal de una receta que se está dictando, y «para»
    // es demasiado común como palabra entera. «parar» y «salir» siguen.
    "para.", "nido, para", "sal", "sal, por favor",
    // H-9 (resto): «fin», «cierra», «end» y «pare» sueltas son también
    // respuestas corrientes («¿cómo acaba?», «¿abro o cierro?», «que pare»)
    // y no cierran; las órdenes largas sí («cerrar», «end conversation»).
    "fin", "Fin.", "cierra", "cierra, por favor", "end", "End.", "pare", "pare, gracias",
  ])("«%s» no la cierra", (t) => {
    expect(isStopPhrase(t)).toBe(false);
  });

  it("normaliza tildes, signos y mayúsculas", () => {
    expect(normalizeUtterance("  ¡Adiós,   NIDO!  ")).toBe("adios nido");
  });
});

describe("cómo acabó el turno", () => {
  const user = { role: "user" as const, text: "hola" };
  it("la última respuesta nueva", () => {
    expect(turnOutcome([user, { role: "assistant", text: "Hola, ¿qué tal?" }], 0, false)).toEqual({ kind: "answer", text: "Hola, ¿qué tal?" });
  });
  it("una respuesta de antes no cuenta", () => {
    expect(turnOutcome([{ role: "assistant", text: "vieja" }, user], 1, false)).toEqual({ kind: "none" });
  });
  it("un chip esperando un toque manda", () => {
    expect(turnOutcome([user, { role: "assistant", text: "x" }], 0, true)).toEqual({ kind: "needsTap", text: "" });
  });
  it("botones de llamada: hay que tocarlos", () => {
    expect(turnOutcome([user, { role: "assistant", text: "Llama al 112", calls: [{}] }], 0, false)).toEqual({ kind: "needsTap", text: "Llama al 112" });
  });
  it("parada, fallo, tiempo agotado y respuesta vacía", () => {
    expect(turnOutcome([{ role: "assistant", text: "a", stopped: true }], 0, false)).toEqual({ kind: "stopped" });
    expect(turnOutcome([{ role: "assistant", text: "a", failed: true }], 0, false)).toEqual({ kind: "failed" });
    expect(turnOutcome([{ role: "assistant", text: "a", timedOut: true }], 0, false)).toEqual({ kind: "failed" });
    expect(turnOutcome([{ role: "assistant", text: "  " }], 0, false)).toEqual({ kind: "none" });
  });
});

describe("el bucle de la conversación", () => {
  it("escucha, envía, lee la respuesta y vuelve a escuchar, sin tocar nada", async () => {
    const { deps, log, states } = fakes(["¿Qué hora es en Tokio?", "¿Y en Lima?"]);
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(log.filter((l) => l === "listen")).toHaveLength(3));
    expect(log.slice(0, 6)).toEqual([
      "listen", "submit:¿Qué hora es en Tokio?", "speak:respuesta a ¿Qué hora es en Tokio?",
      "listen", "submit:¿Y en Lima?", "speak:respuesta a ¿Y en Lima?",
    ]);
    expect(states.slice(0, 4)).toEqual(["listening", "thinking", "speaking", "listening"]);
    expect(isHandsFreeActive()).toBe(true);
    expect(deps.awake).toEqual([true]);
    s.end();
    await expect(s.done).resolves.toBe("user");
  });

  it("nunca escucha mientras habla", async () => {
    let speaking = false;
    const { deps } = fakes(["uno", "dos"]);
    deps.speak = vi.fn(async () => {
      speaking = true;
      await new Promise((r) => setTimeout(r, 5));
      speaking = false;
    });
    const listen = deps.listen;
    deps.listen = vi.fn(async (onEvent) => {
      expect(speaking).toBe(false);
      return listen(onEvent);
    });
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(deps.listen).toHaveBeenCalledTimes(3));
    s.end();
  });

  it("Terminar mientras escucha: corta la escucha, apaga la pantalla encendida y no envía nada", async () => {
    const { deps, log, states } = fakes([]);
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(log).toEqual(["listen"]));
    s.end();
    await expect(s.done).resolves.toBe("user");
    expect(log).toEqual(["listen", "cancel"]);
    expect(deps.submit).not.toHaveBeenCalled();
    expect(deps.awake).toEqual([true, false]);
    expect(states.at(-1)).toBe("idle");
    expect(isHandsFreeActive()).toBe(false);
  });

  it("Terminar mientras habla: la lectura se para", async () => {
    const { deps, log } = fakes(["hola"]);
    let release: () => void = () => {};
    deps.speak = vi.fn(async (t: string) => {
      log.push(`speak:${t}`);
      await new Promise<void>((r) => {
        release = r;
      });
    });
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(log).toContain("speak:respuesta a hola"));
    s.end();
    expect(log.at(-1)).toBe("stopSpeaking");
    release();
    await expect(s.done).resolves.toBe("user");
    // La lectura cortada no vuelve a abrir la escucha.
    await new Promise((r) => setTimeout(r, 5));
    expect(log.filter((l) => l === "listen")).toHaveLength(1);
  });

  it("Terminar mientras piensa: la respuesta que llega después no se lee", async () => {
    const { deps, log } = fakes(["hola"]);
    let answer: (t: HandsFreeTurn) => void = () => {};
    deps.submit = vi.fn(() => new Promise<HandsFreeTurn>((r) => (answer = r)));
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(deps.submit).toHaveBeenCalled());
    s.end();
    answer({ kind: "answer", text: "tarde" });
    await new Promise((r) => setTimeout(r, 5));
    expect(deps.spoken).toEqual([]);
    expect(log.filter((l) => l === "listen")).toHaveLength(1);
  });

  it("H-8: Terminar mientras piensa corta también la respuesta en curso", async () => {
    const { deps } = fakes(["hola"]);
    deps.stopThinking = vi.fn();
    deps.submit = vi.fn(() => new Promise<HandsFreeTurn>(() => {}));
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(deps.submit).toHaveBeenCalled());
    s.end();
    await expect(s.done).resolves.toBe("user");
    expect(deps.stopThinking).toHaveBeenCalledTimes(1);
  });

  it("H-8: al pasar a segundo plano o salir del chat la respuesta sigue (no se corta)", async () => {
    for (const reason of ["background", "unmount"] as const) {
      __resetHandsFreeForTests();
      const { deps } = fakes(["hola"]);
      deps.stopThinking = vi.fn();
      deps.submit = vi.fn(() => new Promise<HandsFreeTurn>(() => {}));
      const s = startHandsFree(deps);
      await vi.waitFor(() => expect(deps.submit).toHaveBeenCalled());
      s.end(reason);
      await expect(s.done).resolves.toBe(reason);
      expect(deps.stopThinking, reason).not.toHaveBeenCalled();
    }
  });

  it("H-8: Terminar mientras escucha o habla no corta ningún turno", async () => {
    const { deps } = fakes([]);
    deps.stopThinking = vi.fn();
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(deps.listen).toHaveBeenCalled());
    s.end();
    await s.done;
    expect(deps.stopThinking).not.toHaveBeenCalled();
  });

  it("una frase de parada se despide y cierra sin enviarla", async () => {
    const { deps } = fakes(["Terminar, gracias"]);
    const s = startHandsFree(deps);
    await expect(s.done).resolves.toBe("stopPhrase");
    expect(deps.submit).not.toHaveBeenCalled();
    expect(deps.spoken).toEqual(["[goodbye]"]);
    expect(isHandsFreeActive()).toBe(false);
  });

  it(`tras ${HANDS_FREE_MAX_MISSES} escuchas seguidas sin voz avisa y cierra`, async () => {
    const { deps } = fakes([{ events: [{ type: "noSpeech" }], text: null }, ""]);
    const s = startHandsFree(deps);
    await expect(s.done).resolves.toBe("silence");
    expect(deps.spoken).toEqual(["[silence]"]);
    expect(deps.submit).not.toHaveBeenCalled();
  });

  it("un error del reconocedor no cuenta como silencio: cierra como fallo, no como silencio (V-2)", async () => {
    const err: Heard = { events: [{ type: "error", code: "ERROR_RECOGNIZER_BUSY", message: "busy" }], text: null };
    const { deps } = fakes([err, err]);
    const s = startHandsFree(deps);
    await expect(s.done).resolves.toBe("failed");
    // V-9: el aviso es el de no poder escuchar, no el de no poder responder.
    expect(deps.spoken).toEqual(["[listenFailed]"]);
    expect(deps.submit).not.toHaveBeenCalled();
  });

  it("si al reconocedor le falta el idioma, lo dice a la primera en vez de volver a escuchar (0.1.157)", async () => {
    for (const code of ["E_LANGUAGE_NOT_INSTALLED", "13"]) {
      const { deps } = fakes([{ events: [{ type: "error", code, message: "no es-US" }], text: null }]);
      await expect(startHandsFree(deps).done).resolves.toBe("failed");
      expect(deps.spoken).toEqual(["[languageMissing]"]);
    }
  });

  it("VN-16: con el dictado de NIDO descargado pero sin dictar, el aviso dice por qué", async () => {
    for (const [held, notice] of [["memory", "languageMissingMemory"], ["suspended", "languageMissingSuspended"], ["failed", "languageMissingFailed"]] as const) {
      const { deps } = fakes([{ events: [{ type: "error", code: "13", message: "no es-US", whisperHeld: held }], text: null }]);
      await expect(startHandsFree(deps).done).resolves.toBe("failed");
      expect(deps.spoken).toEqual([`[${notice}]`]);
    }
  });

  it("un error suelto entre silencios no gasta la cuenta de silencios (V-2)", async () => {
    const err: Heard = { events: [{ type: "error", code: "ERROR_AUDIO", message: "audio" }], text: null };
    const { deps } = fakes([err, { events: [{ type: "noSpeech" }], text: null }, "uno"]);
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(deps.submitted).toEqual(["uno"]));
    expect(s.isActive()).toBe(true);
    s.end();
  });

  it("una escucha vacía entre dos frases no cierra: la cuenta vuelve a cero", async () => {
    const { deps } = fakes([null, "uno", null, "dos"]);
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(deps.submitted).toEqual(["uno", "dos"]));
    expect(s.isActive()).toBe(true);
    s.end();
  });

  it("si la respuesta necesita un toque, la lee, avisa y cierra", async () => {
    const { deps } = fakes(["llama a urgencias"], [{ kind: "needsTap", text: "Llama al 112." }]);
    const s = startHandsFree(deps);
    await expect(s.done).resolves.toBe("needsTap");
    expect(deps.spoken).toEqual(["Llama al 112.", "[needsTap]"]);
  });

  it("si paras la respuesta, cierra sin decir nada", async () => {
    const { deps } = fakes(["hola"], [{ kind: "stopped" }]);
    const s = startHandsFree(deps);
    await expect(s.done).resolves.toBe("stopped");
    expect(deps.spoken).toEqual([]);
  });

  it("si el turno falla o no deja respuesta, avisa y cierra (no da vueltas)", async () => {
    for (const turn of [{ kind: "failed" }, { kind: "none" }] as HandsFreeTurn[]) {
      __resetHandsFreeForTests();
      const { deps } = fakes(["hola"], [turn]);
      const s = startHandsFree(deps);
      await expect(s.done).resolves.toBe("failed");
      expect(deps.spoken).toEqual(["[failed]"]);
    }
  });

  it("sin permiso de micrófono avisa y cierra", async () => {
    const { deps } = fakes([{ events: [{ type: "error", code: "E_PERMISSION_DENIED", message: "x" }], text: null }]);
    const s = startHandsFree(deps);
    await expect(s.done).resolves.toBe("micDenied");
    expect(deps.spoken).toEqual(["[micDenied]"]);
  });

  it("prepara cada escucha antes de abrirla", async () => {
    const { deps, log } = fakes(["uno"]);
    deps.prepareToListen = vi.fn(async () => {
      log.push("prepare");
    });
    const s = startHandsFree(deps);
    await vi.waitFor(() => expect(log.filter((l) => l === "listen")).toHaveLength(2));
    expect(log.slice(0, 2)).toEqual(["prepare", "listen"]);
    expect(log[log.indexOf("speak:respuesta a uno") + 1]).toBe("prepare");
    s.end();
  });

  it("cerrar dos veces no hace nada más", async () => {
    const ends: string[] = [];
    const { deps } = fakes([]);
    deps.onEnd = (r) => ends.push(r);
    const s = startHandsFree(deps);
    s.end("background");
    s.end("user");
    await expect(s.done).resolves.toBe("background");
    expect(ends).toEqual(["background"]);
    expect(deps.awake).toEqual([true, false]);
  });
});

describe("cableado en la pantalla del chat", () => {
  const read = (...p: string[]) => readFileSync(join(__dirname, "..", ...p), "utf8");

  it("con el modo abierto, la lectura automática no lee encima (la respuesta la lee el modo)", () => {
    const src = read("ui", "chat", "chatSend.ts");
    const calls = src.match(/speakAloud\([^)]*\)/g) ?? [];
    expect(calls.length).toBe(3);
    const guarded = src.match(/if \(enabled && !isHandsFreeActive\(\)\) speakAloud\(/g) ?? [];
    expect(guarded.length).toBe(calls.length);
  });

  it("lo dicho entra como dictado, sale por el envío normal y el turno se juzga con el estado asentado", () => {
    const src = read("ui", "ChatScreen.tsx");
    const block = src.slice(src.indexOf("const submitHandsFree"), src.indexOf("const handsFree = useHandsFree"));
    expect(block).toContain('updateInput(text, "dictated")');
    expect(block).toContain("sendTaskRef.current = send()");
    expect(block).toContain("turnOutcome(messages, waiting.before, staged != null)");
    // Con un turno en curso no se envía nada.
    expect(block).toMatch(/if \(generating \|\| inputValueRef\.current !== pending\.text\)/);
  });

  it("H-8: Terminar mientras piensa corta el turno con la parada normal (y lo que aún no entró ya no entra)", () => {
    const src = read("ui", "ChatScreen.tsx");
    const block = src.slice(src.indexOf("const stopHandsFreeTurn"), src.indexOf("const handsFree = useHandsFree"));
    expect(block).toContain("handsFreeSubmitRef.current = null");
    expect(block).toContain('pending.resolve({ kind: "stopped" })');
    expect(block).toContain("void stopGeneration()");
    expect(src).toMatch(/useHandsFree\(\{[^}]*stopTurn: stopHandsFreeTurn/);
  });
});

describe("un ruido largo no congela las manos libres (auditoría 2026-12-21)", () => {
  it("«you you you…», lo que Whisper se inventa con ruido, se resuelve al momento", () => {
    const t = performance.now();
    expect(isStopPhrase("you ".repeat(20_000))).toBe(false);
    expect(isStopPhrase(`${"you ".repeat(5_000)}stop listening${" please".repeat(5_000)}`)).toBe(true);
    expect(performance.now() - t).toBeLessThan(2_000); // antes: minutos
  });
});

describe("V-11 (auditoría del 23 dic): un «gracias» suelto no entra como mensaje", () => {
  it("se reconoce en los tres idiomas, y no dentro de una frase", () => {
    for (const t of ["Gracias.", "¡Muchas gracias!", "Gracias, NIDO.", "Thank you.", "Thanks", "Obrigado.", "Muito obrigada"]) expect(isCourtesyOnly(t), t).toBe(true);
    for (const t of ["Gracias por la receta, ¿y el postre?", "Thank you, now set an alarm", "Obrigado, e amanhã?", "Nido", "ok", ""]) expect(isCourtesyOnly(t), t).toBe(false);
  });

  it("en el modo conversación cuenta como silencio: no se manda y se vuelve a escuchar", async () => {
    const { deps } = fakes(["Gracias.", "¿Qué hora es?"]);
    const session = startHandsFree(deps);
    await vi.waitFor(() => expect(deps.submitted).toEqual(["¿Qué hora es?"]));
    session.end();
    await session.done;
  });

  it("dos «gracias» seguidos cierran como dos silencios", async () => {
    const { deps } = fakes(["Gracias.", "Thank you."]);
    const session = startHandsFree(deps);
    expect(await session.done).toBe("silence");
    expect(deps.submitted).toEqual([]);
  });
});
