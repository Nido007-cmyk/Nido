/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Mide cómo entiende y conjuga un modelo de verdad (src/eval/lang/chatCases.ts).
 *
 *   npx tsx scripts/idiomas/medir.ts http://127.0.0.1:8080 [variantes] [semillas]
 *
 * Necesita un llama-server abierto con el modelo (`--jinja`). El prompt lo arma
 * el código de la app, sin copiarlo; el muestreo es el de la charla.
 *   app      lo que ve la persona: las respuestas al momento y el modelo con sus ejemplos
 *            (MODELO=id del catálogo)
 *   modelo   el modelo solo, sin ayudas
 *   antes    la app sin lo de src/agent/told: los ejemplos y las conjugaciones
 *   largo    la app con las instrucciones de siempre; aviso, las de siempre sin
 *            «no hay fuentes»; app-sin-ej y aviso-sin-ej, sin los dos ejemplos
 *   sin-pista, al-lado   lo mismo que «app» con la frase como se escribió, o con lo
 *            contado al lado; solo las frases en que cambia algo
 * JUEGO=casos (chatCases.ts, con las que se trabaja), examen o examen2
 * (chatExam.ts); LENGUA=es, en o pt para medir solo una.
 * scripts/idiomas/README.md guarda lo medido y lo que se probó y no sirvió.
 */
import { fixPersons, forModel } from "../../src/agent/told";
import { inOwnWords, shortInstructions } from "../../src/agent/told/ownWords";
import { fixPaySlip } from "../../src/lang/relay";
import { instantAnswer } from "../../src/agent/instant";
import { extractContactAction } from "../../src/agent/loop/contactRouter";
import { extractToolAction } from "../../src/agent/loop/toolRouter";
import { getPersonality } from "../../src/constants/personalities";
import { CHAT_CASES, chatFaults, type ChatCase } from "../../src/eval/lang/chatCases";
import { CHAT_EXAM, CHAT_EXAM_2, CHAT_EXAM_3 } from "../../src/eval/lang/chatExam";
import { personExamples } from "../../src/rag/personExamples";
import { assembleChatMessages } from "../../src/rag/pure";

type Msg = { role: string; content: string };
const p = getPersonality("succinct");
/** El id del catálogo del modelo que se mide: decide si lleva los ejemplos de las personas. */
const MODEL_ID = process.env.MODELO;
/** Las instrucciones cortas (ownWords.ts) o las de siempre, según lo que se mide. */
function prompt(c: ChatCase, name: string): Msg[] {
  const asked = name === "modelo" || name === "antes" || name === "sin-pista" ? c.ask : forModel(c.ask, name === "al-lado" ? "beside" : "in-place");
  const turns = name === "modelo" || /sin-ej/.test(name) ? [] : personExamples(c.ask, MODEL_ID);
  const own = ["modelo", "antes", "largo"].includes(name) ? null : inOwnWords(c.ask, c.lang);
  if (!own) return assembleChatMessages(asked, [], p.systemPrompt, { turns }, p.styleReminder, true);
  if (/^aviso/.test(name)) return assembleChatMessages(asked, [], p.systemPrompt, { turns }, "Everything you need is in this message. Answer directly in 1 or 2 sentences and keep the names, amounts and dates. If you are asked for a message, write only the message.", false);
  return assembleChatMessages(asked, [], shortInstructions(own), { turns }, undefined, false, undefined, undefined, true);
}

/** «Escríbele a mi hermana que…» abre el envío, con el texto a la vista: es lo que se juzga. */
function toSend(q: string): string | undefined {
  const sms = extractContactAction(q);
  if (sms?.kind === "sms") return sms.message ?? undefined;
  const action = extractToolAction(q, new Date(), { peek: true });
  return action?.kind === "nidoSend" ? (action.text ?? undefined) : undefined;
}

const SET: Record<string, readonly ChatCase[]> = { casos: CHAT_CASES, examen: CHAT_EXAM, examen2: CHAT_EXAM_2, examen3: CHAT_EXAM_3 };
const env = (k: string, or = ""): string => String(process.env[k] || or);
const cases = env("JUEGO", "casos,examen").split(",").flatMap((n) => [...(SET[n] ?? [])]).filter((c) => !env("LENGUA") || env("LENGUA").split(",").includes(c.lang));
const time = { calls: 0, promptTokens: 0, promptMs: 0, answerTokens: 0, answerMs: 0 };

async function ask(url: string, messages: Msg[], seed: number): Promise<string> {
  const temperature = Number(process.env.TEMP_CHARLA ?? "0.7");
  const r = await fetch(`${url}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages, seed, temperature, top_k: 20, top_p: 0.8, min_p: 0, repeat_penalty: 1.1, max_tokens: 220, cache_prompt: true, chat_template_kwargs: { enable_thinking: false } }),
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  const j = (await r.json()) as { choices: { message: { content: string } }[]; timings?: { prompt_n: number; prompt_ms: number; predicted_n: number; predicted_ms: number } };
  time.calls++;
  time.promptTokens += j.timings?.prompt_n ?? 0;
  time.promptMs += j.timings?.prompt_ms ?? 0;
  time.answerTokens += j.timings?.predicted_n ?? 0;
  time.answerMs += j.timings?.predicted_ms ?? 0;
  return j.choices[0].message.content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

async function main(): Promise<void> {
  const [url, names = "app", seedsArg = "3"] = process.argv.slice(2);
  if (!url) throw new Error("falta la dirección del llama-server");
  const seeds = Number(seedsArg);
  for (const name of names.split(",")) {
    if (!["app", "app-sin-ej", "aviso", "aviso-sin-ej", "largo", "modelo", "sin-pista", "al-lado", "antes"].includes(name)) throw new Error(`variante desconocida: ${name}`);
    const tally = new Map<string, [number, number]>();
    const add = (k: string, ok: boolean): void => {
      const t = tally.get(k) ?? [0, 0];
      tally.set(k, [t[0] + (ok ? 1 : 0), t[1] + 1]);
    };
    for (const c of cases) {
      const hit = name === "modelo" ? null : instantAnswer(c.ask, { now: new Date(), uiLang: c.lang });
      const isTold = hit !== null && ["message", "told", "rewrite"].includes(hit.kind);
      const said = name === "modelo" || (name === "antes" && isTold) ? undefined : name === "antes" ? hit?.text : (toSend(c.ask) ?? hit?.text);
      // Las que contesta la app sola son iguales en todas: se miden una vez, en «app».
      if (said && process.env.SOLO_MODELO && name !== "antes") continue;
      if ((name === "sin-pista" || name === "al-lado") && (said || forModel(c.ask) === c.ask)) continue;
      for (let s = 1; s <= seeds; s++) {
        const raw = said ?? (await ask(url, prompt(c, name), s));
        const answer = said || name === "modelo" ? raw : name === "antes" ? fixPaySlip(raw) : fixPersons(fixPaySlip(raw), c.ask, c.lang);
        const faults = chatFaults(c, answer);
        add(c.lang, faults.length === 0);
        add(`${c.lang}/${c.group}`, faults.length === 0);
        console.log(`@R ${JSON.stringify({ v: name, id: c.id, s, ok: faults.length === 0, faults, answer, ...(said ? { regla: true } : raw !== answer ? { raw } : {}) })}`);
      }
    }
    console.log(`@T ${name} ${[...tally].map(([k, [ok, n]]) => `${k}=${ok}/${n}`).join(" ")}`);
    console.log(`@V ${name} ${JSON.stringify(time)}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
