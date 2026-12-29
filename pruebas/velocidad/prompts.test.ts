import { readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { assembleChatMessages, chatPublicPrefix, chatTurnPrefix, type ChatMessage, type TurnSources } from "../../src/rag/pure";
import { getPersonality } from "../../src/constants/personalities";
import { buildSystemPromptParts } from "../../src/agent/loop/agentPrompt";
// La misma cuenta que src/ui/chat/chatScreenModel.ts (que importa pantallas).
const verbatimStart = (n: number) => Math.floor(Math.max(0, n - 6) / 4) * 4;
import { defaultTokenCounter } from "../../src/agent/loop/contextBudget";
const corpus = JSON.parse(readFileSync("eval/corpus/corpus.json", "utf8")) as { title: string; body: string; source: string }[];
const p = getPersonality("succinct");
const src = (words: string[]) =>
  corpus.map((c) => ({ c, s: words.reduce((n, w) => n + (c.title.toLowerCase().includes(w) ? 5 : 0) + (c.body.toLowerCase().includes(w) ? 1 : 0), 0) }))
    .sort((a, b) => b.s - a.s).slice(0, 4).map(({ c }, i) => ({ chunkId: String(i), title: c.title, body: c.body, source: c.source, score: 1, matchType: "lexical" })) as never[];
type Q = { q: string; k?: string[]; kind?: TurnSources };
const C: Record<string, Q[]> = {
  es: [{ q: "¿Qué es un agujero negro?", k: ["black hole", "gravity"] }, { q: "¿Y se puede salir de uno?", k: ["black hole", "escape"] }, { q: "¿Quién propuso la idea primero?", k: ["black hole", "relativity"] }, { q: "¿Se puede ver uno con un telescopio?", k: ["telescope", "black hole"] }, { q: "¿Qué tan grande es el del centro de la galaxia?", k: ["galaxy", "black hole"] }, { q: "¿Y qué pasa con el tiempo cerca de él?", k: ["relativity", "time"] }],
  en: [{ q: "How does photosynthesis work?", k: ["photosynthesis", "chlorophyll"] }, { q: "What does chlorophyll do exactly?", k: ["chlorophyll", "photosynthesis"] }, { q: "Do plants breathe at night?", k: ["plant", "respiration"] }],
  pt: [{ q: "O que foi a Revolução Francesa?", k: ["french revolution", "revolution"] }, { q: "E o que aconteceu com o rei?", k: ["french revolution", "king"] }, { q: "Quanto tempo durou?", k: ["french revolution", "napoleon"] }],
  charla: [{ q: "Dame tres ideas para una tarde de lluvia con niños", kind: "plain" }, { q: "Dame tres ideas más, sin pantallas", kind: "plain" }, { q: "Dame ideas para hacerlo con niños de cuatro años", kind: "plain" }],
  sinfuentes: [{ q: "¿Cómo cambio la llanta de mi carro?", kind: "none" }, { q: "¿Y si no tengo gato?", kind: "none" }, { q: "¿Cuánto aire le pongo después?", kind: "none" }],
};
const fmt = (m: ChatMessage[], gen: boolean) => m.map((x) => `<|im_start|>${x.role}\n${x.content}<|im_end|>\n`).join("") + (gen ? "<|im_start|>assistant\n" : "<|im_start|>user\n");
it("arma", () => {
  const out: unknown[] = [];
  for (const [name, qs] of Object.entries(C)) {
    const turns: { role: "user" | "assistant"; text: string }[] = [];
    const T = qs.map((x, i) => {
      const kind = x.kind ?? "sources";
      const chunks = kind === "sources" ? src(x.k!) : [];
      const history = { summary: null, turns: turns.slice(verbatimStart(turns.length)) };
      const historyHoy = { summary: null, turns: [...turns, { role: "user" as const, text: x.q }].slice(-6) };
      const budget = { nCtx: 4096, reserveGeneration: 512 };
      const full = assembleChatMessages(x.q, chunks, p.systemPrompt, history, p.styleReminder, kind === "none", budget);
      const hoy = assembleChatMessages(x.q, chunks, p.systemPrompt, historyHoy, p.styleReminder, kind === "none", budget);
      const pre = chatTurnPrefix({ systemPrompt: p.systemPrompt, history, sources: kind, budget, currentTokens: defaultTokenCounter(full.at(-1)!.content) });
      turns.push({ role: "user", text: x.q }, { role: "assistant", text: `{{A${i + 1}}}` });
      return { hoy: fmt(hoy, true), pre: fmt(pre, false), full: fmt(full, true) };
    });
    out.push({ name, pub: `<|im_start|>system\n${chatPublicPrefix(p.systemPrompt)}`, turns: T });
  }
  const parts = buildSystemPromptParts("actuar", "", "es", "full");
  out.push({ name: "herramientas", pub: `<|im_start|>system\n${parts.publicPrefix}`, turns: [{ pre: "", full: fmt([{ role: "system", content: parts.full }, { role: "user", content: "Pásame a una nota lo que te dije antes" }], true) }] });
  writeFileSync("pruebas/velocidad/prompts.json", JSON.stringify(out));
  for (const o of out as { name: string; pub: string; turns: { pre: string; full: string }[] }[]) console.log(o.name, o.pub.length, o.turns.map((t) => [t.pre.length, t.full.length, t.full.startsWith(t.pre)].join("/")).join(" "));
});
