/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * useTalk.ts: la charla del traductor cara a cara, por turnos.
 *
 * Una frase es oír, traducir y decir. Aquí se ordena para que la otra persona
 * espere lo menos posible: el modelo de oír se abre mientras alguien habla y se
 * queda abierto, la traducción se ve según se escribe, y lo que no corre prisa
 * (la vuelta, para quien habló) va cuando la voz ya acabó.
 *
 * «Conversar» encadena los turnos sin tocar nada: NIDO oye en qué lengua se
 * habla y con eso sabe de quién es la frase. No escucha mientras habla él.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { llamaEngine } from "../inference/LlamaEngine";
import type { CatalogModel } from "../models/manifest";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { makeRoomToListen } from "../translate/talkRoom";
import { primeTranslator, translateBack, translateTalk, TranslatorBusyError, writtenTranslation, type Doubt, type TalkLang, type TranslatorStyle } from "../translate/translate";
import { dropTranslator, installedTranslator, isTranslatorFile, loadTranslator, translatorAssets } from "../translate/translatorModel";
import type { UrgentPhrase } from "../translate/urgentPhrases";
import { dictationProblem } from "../voice/speechLanguage";
import { speakAloud, stopSpeaking } from "../voice/tts";
import { cancelListening, installedWhisper, startListening, stopListening } from "../voice/VoiceInput";
import { coolWhisper, warmWhisperId } from "../voice/whisperDictation";

export type Side = "near" | "far";
export const other = (s: Side): Side => (s === "near" ? "far" : "near");

export interface Turn {
  id: number;
  side: Side;
  text: Partial<Record<TalkLang, string>>;
  from: TalkLang;
  to: TalkLang;
  state: "translating" | "done" | "failed";
  by?: "phrase" | "model";
  doubts: Doubt[];
  /** Lo que se entendió, de vuelta en la lengua de quien habló: es lo único que puede juzgar. */
  back?: string;
  checking?: boolean;
  /** Por qué no se tradujo. */
  why?: "noModel" | "busy" | "failed";
}

export type Hearing = { side: Side | "both"; phase: "preparing" | "listening" | "writing" } | null;
export type HearProblem = { side: Side | "both"; key: string; settings?: boolean } | null;

/** En una charla se contesta deprisa: algo menos que en el dictado, sin cortar a quien respira. */
export const TALK_SILENCE_MS = 900;
/** «Conversar» aguanta como un minuto de silencio, que en una consulta es normal, y lo dice al pararse. */
const QUIET_ROUNDS = 6;
/** Lo de antes que se le cuenta a quien traduce. */
const REMEMBERED = 3;

const reason = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function useTalk({ langs, ensureModel }: { langs: Record<Side, TalkLang>; ensureModel: () => Promise<boolean> }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [hearing, setHearing] = useState<Hearing>(null);
  const [problem, setProblem] = useState<HearProblem>(null);
  const [speaking, setSpeaking] = useState<Side | null>(null);
  const [conversing, setConversing] = useState(false);
  /** Si falta el modelo hecho para traducir, se ofrece; si no cabe ahora, se dice. */
  const [offer, setOffer] = useState<CatalogModel | null>(null);
  const [noRoom, setNoRoom] = useState(false);

  const alive = useRef(true);
  const nextId = useRef(1);
  const said = useRef<Turn[]>([]);
  const translator = useRef<Promise<CatalogModel | null> | null>(null);
  const abort = useRef<AbortController | null>(null);
  /** La vuelta en marcha: hay que dejar que el modelo pare antes de pedirle otra cosa. */
  const backing = useRef<Promise<unknown> | null>(null);
  const stopped = useRef(false);
  const listening = useRef(false);
  const chatting = useRef(false);
  const endSpeech = useRef<(() => void) | null>(null);
  said.current = turns;

  useEffect(() => {
    alive.current = true;
    translator.current = installedTranslator().catch((e: unknown) => {
      console.warn(`[traductor] no se pudo mirar si está descargado: ${reason(e)}`);
      return null;
    });
    void translator.current.then((own) => {
      if (!alive.current) return;
      if (!own) return setOffer(translatorAssets()[0] ?? null);
      // Se carga ya, mientras las dos personas se colocan: la primera frase no espera.
      void loadTranslator(llamaEngine, own);
    });
    return () => {
      alive.current = false;
      chatting.current = false;
      abort.current?.abort();
      void cancelListening();
      stopSpeaking();
      // El modelo de traducir no contesta en el chat, y el de oír ocupa memoria: al salir dejan su sitio.
      void dropTranslator(llamaEngine).catch((e: unknown) => console.warn(`[traductor] sigue cargado: ${reason(e)}`));
      void coolWhisper();
    };
  }, []);

  const hush = useCallback(() => {
    stopSpeaking();
    setSpeaking(null);
    endSpeech.current?.();
  }, []);

  /** Lo lee en voz alta, en la lengua de quien escucha. Acaba cuando la voz calla. */
  const say = useCallback((text: string, lang: TalkLang, side: Side): Promise<void> => {
    endSpeech.current?.();
    setSpeaking(side);
    return new Promise((resolve) => {
      const end = () => {
        if (endSpeech.current === end) {
          endSpeech.current = null;
          if (alive.current) setSpeaking(null);
        }
        resolve();
      };
      endSpeech.current = end;
      void speakAloud(text, end, { language: lang });
    });
  }, []);

  const update = useCallback((id: number, patch: Partial<Turn>) => {
    if (alive.current) setTurns((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }, []);

  const dropBack = useCallback(async () => {
    if (!backing.current) return;
    abort.current?.abort();
    await backing.current;
  }, []);

  /** Quién va a traducir, ya cargado. null: no hay modelo ninguno. */
  const getReady = useCallback(async (): Promise<TranslatorStyle | null> => {
    const own = await translator.current;
    if (own) {
      let fits = await loadTranslator(llamaEngine, own);
      if (!fits && warmWhisperId() !== null) {
        // Los dos a la vez no caben en este teléfono: se turnan.
        await coolWhisper();
        fits = await loadTranslator(llamaEngine, own);
      }
      if (alive.current) setNoRoom(!fits);
      if (fits) return "translator";
    }
    return (await ensureModel()) ? "chat" : null;
  }, [ensureModel]);

  /** Lo último que se habló, contado a quien va a traducir lo que diga `side`. */
  const beforeFor = useCallback(
    (side: Side, from: TalkLang) =>
      said.current
        .filter((x) => x.state === "done" && x.text[from])
        .slice(-REMEMBERED)
        .map((x) => ({ by: x.side === side ? ("me" as const) : ("you" as const), text: x.text[from]! })),
    [],
  );

  /** Mientras alguien habla, el traductor va leyendo lo que no depende de lo que diga. */
  const readAhead = useCallback(
    async (side: Side) => {
      await backing.current;
      const loaded = llamaEngine.isLoaded && isTranslatorFile(llamaEngine.getModelInfo()?.filename);
      if (!alive.current || !loaded || !listening.current || backing.current) return;
      const control = new AbortController();
      abort.current = control;
      const going = primeTranslator(llamaEngine, langs[other(side)], beforeFor(side, langs[side]), control.signal).catch((e: unknown) => {
        if (!control.signal.aborted) console.warn(`[traductor] sin adelantar: ${reason(e)}`);
      });
      backing.current = going;
      void going.then(() => {
        if (backing.current === going) backing.current = null;
      });
    },
    [langs, beforeFor],
  );

  /** Una intervención: lo dicho, su traducción y la voz para la otra persona. Acaba cuando la voz calla. */
  const add = useCallback(
    async (side: Side, words: string, ready?: UrgentPhrase): Promise<void> => {
      const text = words.trim();
      if (!text) return;
      hush();
      setProblem(null);
      const from = langs[side];
      const to = langs[other(side)];
      const id = nextId.current++;
      const written = ready ? ready.text[to] : writtenTranslation(text, from, to);
      const base = { id, side, from, to, doubts: [] };
      if (written) {
        setTurns((all) => [...all, { ...base, text: { [from]: text, [to]: written }, state: "done", by: "phrase" }]);
        return say(written, to, other(side));
      }
      const before = beforeFor(side, from);
      setTurns((all) => [...all, { ...base, text: { [from]: text }, state: "translating" }]);
      await dropBack();
      const control = new AbortController();
      abort.current = control;
      try {
        const style = await getReady();
        if (!style) return update(id, { state: "failed", why: "noModel" });
        const t0 = Date.now();
        const r = await translateTalk(llamaEngine, text, from, to, control.signal, style, {
          before,
          onPartial: (partial) => !control.signal.aborted && update(id, { text: { [from]: text, [to]: partial } }),
        });
        if (control.signal.aborted || !alive.current) return;
        console.debug(`[traductor] traducir: ${Date.now() - t0} ms`);
        update(id, { text: { [from]: text, [to]: r.text }, state: "done", by: r.by, doubts: r.doubts, ...(r.by === "model" ? { checking: true } : {}) });
        // Con dudas no se lee sola en voz alta: primero se mira.
        if (r.doubts.length === 0) await say(r.text, to, other(side));
        if (r.by !== "model" || control.signal.aborted || !alive.current) return update(id, { checking: false });
        // La vuelta va después de la voz, para no quitarle el teléfono. Si alguien habla antes, se deja.
        const going = translateBack(llamaEngine, r.text, from, to, control.signal, style).catch((e: unknown) => {
          if (!control.signal.aborted) console.warn(`[traductor] sin vuelta: ${reason(e)}`);
          return undefined;
        });
        backing.current = going;
        void going.then((back) => {
          if (backing.current === going) backing.current = null;
          update(id, { checking: false, back: control.signal.aborted ? undefined : back });
        });
      } catch (e) {
        update(id, { state: "failed", why: e instanceof TranslatorBusyError ? "busy" : "failed" });
      }
    },
    [langs, getReady, say, hush, update, dropBack, beforeFor],
  );

  /** Oye una frase. Con «both», la lengua que oye el dictado dice de quién es. */
  const hear = useCallback(
    async (side: Side | "both"): Promise<{ side: Side; text: string } | { trouble: HearProblem }> => {
      hush();
      setProblem(null);
      stopped.current = false;
      setHearing({ side, phase: "preparing" });
      // Si no se sabe en qué lengua fue («no», «ok»), contesta quien no habló el último.
      const last = said.current[said.current.length - 1];
      let who: Side = side === "both" ? (last ? other(last.side) : "near") : side;
      let trouble: HearProblem = null;
      let words: string | null = null;
      try {
        await makeRoomToListen(llamaEngine, dropBack);
        if (!alive.current) return { trouble: null };
        setHearing({ side, phase: "listening" });
        let t0 = 0;
        words = await startListening(
          (e) => {
            if (!alive.current) return;
            if (e.type === "start") {
              listening.current = true;
              void readAhead(who);
            }
            if (e.type === "transcribing") {
              listening.current = false;
              t0 = Date.now();
              // Oír y traducir a la vez tarda más: la vuelta que quede se deja.
              void dropBack();
              setHearing({ side, phase: "writing" });
            }
            if (e.type === "language" && side === "both") who = e.language === langs.far ? "far" : "near";
            if (e.type === "result" && t0 > 0) console.debug(`[traductor] escribir lo oído: ${Date.now() - t0} ms`);
            if (e.type === "fallback") setHearing({ side, phase: "listening" });
            if (e.type === "noSpeech") trouble = { side, key: "silence" };
            if (e.type === "error" && !stopped.current) {
              const kind = dictationProblem(e.code);
              trouble = { side, key: kind, settings: kind !== "silence" && kind !== "busy" };
            }
          },
          { language: langs[who], handsFree: true, keepOpen: true, silenceMs: TALK_SILENCE_MS, ...(side === "both" ? { among: [langs.near, langs.far] } : {}) },
        );
      } catch (e) {
        console.warn(`[traductor] no se pudo escuchar: ${reason(e)}`);
        trouble = { side, key: "failed", settings: true };
      }
      listening.current = false;
      if (alive.current) setHearing(null);
      if (words?.trim()) return { side: who, text: words };
      // Se oyó algo y no se entendió, o no se oyó nada: se dice qué hacer.
      return { trouble: trouble ?? (stopped.current ? null : { side, key: "silence" }) };
    },
    [langs, hush, dropBack, readAhead],
  );

  const translating = turns[turns.length - 1]?.state === "translating";
  const busy = hearing !== null || translating;

  /** El micrófono de una mitad: un toque para hablar y otro para acabar. */
  const listen = useCallback(
    async (side: Side) => {
      if (hearing?.side === side && hearing.phase === "listening") {
        stopped.current = true;
        await stopListening();
        return;
      }
      if (busy || chatting.current) return;
      impact(ImpactFeedbackStyle.Light);
      const heard = await hear(side);
      if (!alive.current) return;
      if ("text" in heard) await add(heard.side, heard.text);
      else setProblem(heard.trouble);
    },
    [hearing, busy, hear, add],
  );

  const endConversation = useCallback(() => {
    chatting.current = false;
    setConversing(false);
    abort.current?.abort();
    hush();
    void cancelListening();
  }, [hush]);

  /** Conversar sin tocar: oír, traducir y decir, un turno detrás de otro. */
  const converse = useCallback(async () => {
    if (chatting.current) return endConversation();
    if (busy) return;
    impact(ImpactFeedbackStyle.Light);
    // Solo el dictado de NIDO dice en qué lengua se habló; el de Android, no.
    if ((await installedWhisper()).length === 0) return setProblem({ side: "both", key: "needsEars", settings: true });
    chatting.current = true;
    setConversing(true);
    let quiet = 0;
    while (alive.current && chatting.current && quiet < QUIET_ROUNDS) {
      const heard = await hear("both");
      if (!alive.current || !chatting.current) break;
      if ("text" in heard) {
        quiet = 0;
        await add(heard.side, heard.text);
      } else if (heard.trouble === null || heard.trouble.key === "silence") quiet++;
      else {
        setProblem(heard.trouble);
        break;
      }
    }
    if (alive.current && chatting.current && quiet >= QUIET_ROUNDS) setProblem({ side: "both", key: "nobody" });
    chatting.current = false;
    if (alive.current) setConversing(false);
  }, [busy, hear, add, endConversation]);

  const stopTranslating = useCallback(() => {
    abort.current?.abort();
    setTurns((all) => all.filter((x) => x.state !== "translating"));
  }, []);

  /** Lo que se oyó mal se corrige a mano: sale la frase vieja y entra la nueva. */
  const correct = useCallback(
    async (id: number, text: string) => {
      const old = said.current.find((x) => x.id === id);
      if (!old || busy) return;
      setTurns((all) => all.filter((x) => x.id !== id));
      await add(old.side, text);
    },
    [busy, add],
  );

  return { turns, hearing, problem, setProblem, speaking, conversing, offer, noRoom, busy, translating, add, say, hush, listen, converse, correct, stopTranslating };
}
