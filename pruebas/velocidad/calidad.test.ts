import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { assembleChatMessages, chatTurnPrefix, type ChatMessage } from "../../src/rag/pure";
import { getPersonality } from "../../src/constants/personalities";
import { defaultTokenCounter } from "../../src/agent/loop/contextBudget";
import { verbatimStart } from "../../src/ui/chat/verbatimWindow";
// Datos inventados: solo se aciertan leyendo la fuente, y la respuesta se comprueba sola.
type L = "es" | "en" | "pt";
const A: Record<L, { f: (n: string, v: string) => string; q: string; v: string[]; ok?: (v: string) => string }[]> = {
  es: [
    { f: (n, v) => `${n} abrió sus puertas en ${v}, tras tres años de obras.`, q: "¿En qué año abrió?", v: ["1931", "1974", "1888", "1962"] },
    { f: (n, v) => `La entrada general cuesta ${v} pesos y los menores no pagan.`, q: "¿Cuánto cuesta la entrada?", v: ["85", "140", "65", "230"] },
    { f: (n, v) => `Está a ${v} metros sobre el nivel del mar.`, q: "¿A qué altura está?", v: ["1840", "312", "2675", "940"] },
    { f: (n, v) => `La directora actual es ${v}, nombrada en primavera.`, q: "¿Quién la dirige ahora?", v: ["Berta Olmos", "Inés Quiroga", "Clara Montiel", "Rosa Tejada"] },
    { f: (n, v) => `Cierra todos los ${v} por limpieza.`, q: "¿Qué día cierra?", v: ["lunes", "martes", "jueves", "domingos"], ok: (v) => v.slice(0, 5) },
  ],
  en: [
    { f: (n, v) => `${n} opened in ${v} after three years of works.`, q: "What year did it open?", v: ["1931", "1974", "1888", "1962"] },
    { f: (n, v) => `General admission is ${v} dollars and children enter free.`, q: "How much is admission?", v: ["85", "14", "65", "23"] },
    { f: (n, v) => `It stands ${v} metres above sea level.`, q: "How high above the sea is it?", v: ["1840", "312", "2675", "940"] },
    { f: (n, v) => `Its current director is ${v}, appointed in spring.`, q: "Who runs it now?", v: ["Berta Olmos", "Ines Quiroga", "Clara Montiel", "Rosa Tejada"] },
    { f: (n, v) => `It closes every ${v} for cleaning.`, q: "Which day is it closed?", v: ["Monday", "Tuesday", "Thursday", "Sunday"] },
  ],
  pt: [
    { f: (n, v) => `${n} abriu em ${v}, depois de três anos de obras.`, q: "Em que ano abriu?", v: ["1931", "1974", "1888", "1962"] },
    { f: (n, v) => `A entrada geral custa ${v} reais e crianças não pagam.`, q: "Quanto custa a entrada?", v: ["85", "14", "65", "23"] },
    { f: (n, v) => `Fica a ${v} metros acima do nível do mar.`, q: "A que altitude fica?", v: ["1840", "312", "2675", "940"] },
    { f: (n, v) => `A diretora atual é ${v}, nomeada na primavera.`, q: "Quem dirige agora?", v: ["Berta Olmos", "Inês Quiroga", "Clara Montiel", "Rosa Tejada"] },
    { f: (n, v) => `Fecha toda ${v} para limpeza.`, q: "Em que dia fecha?", v: ["segunda", "terça", "quinta", "sexta"] },
  ],
};
const N: Record<L, string[]> = { es: ["El Museo Andrade", "El Jardín Zavala", "La Biblioteca Peral", "El Teatro Lumbre"], en: ["The Andrade Museum", "The Zavala Garden", "The Peral Library", "The Lumbre Theatre"], pt: ["O Museu Andrade", "O Jardim Zavala", "A Biblioteca Peral", "O Teatro Lumbre"] };
const p = getPersonality("succinct");
const fmt = (m: ChatMessage[], gen: boolean) => m.map((x) => `<|im_start|>${x.role}\n${x.content}<|im_end|>\n`).join("") + (gen ? "<|im_start|>assistant\n" : "<|im_start|>user\n");
it("examen", () => {
  const out: unknown[] = [];
  for (const l of ["es", "en", "pt"] as L[]) N[l].forEach((n, i) => A[l].forEach((a, j) => {
    const val = (k: number) => A[l][k]!.v[(i + k) % 4]!;
    const other = N[l][(i + 1) % 4]!;
    const mk = (name: string, d: number, t: string) => ({ chunkId: name + t, title: name, body: A[l].filter((_, k) => k % 2 === (t === "a" ? 0 : 1)).map((x) => x.f(name, x.v[(i + d + A[l].indexOf(x)) % 4]!)).join(" "), source: "Guía", score: 1, matchType: "lexical" });
    const chunks = [mk(n, 0, "a"), mk(n, 0, "b"), mk(other, 1, "a")] as never[];
    const turns: { role: "user" | "assistant"; text: string }[] = [];
    // Conversaciones de una, tres y cinco preguntas antes.
    for (let k = 1; k <= [1, 3, 5][(i + j) % 3]!; k++) { const o = (j + k) % 5; turns.push({ role: "user", text: k === 1 ? `${n}: ${A[l][o]!.q}` : A[l][o]!.q }, { role: "assistant", text: A[l][o]!.f(n, val(o)) }); }
    const budget = { nCtx: 4096, reserveGeneration: 512 };
    const go = (t: typeof turns) => assembleChatMessages(a.q, chunks, p.systemPrompt, { summary: null, turns: t }, p.styleReminder, false, budget);
    const now = turns.slice(verbatimStart(turns.length)); const full = go(now);
    const pre = chatTurnPrefix({ systemPrompt: p.systemPrompt, history: { summary: null, turns: now }, sources: "sources", budget, currentTokens: defaultTokenCounter(full.at(-1)!.content) });
    out.push({ hoy: fmt(go([...turns, { role: "user", text: a.q }].slice(-6) as typeof turns), true), full: fmt(full, true), pre: fmt(pre, false), ok: (a.ok ?? ((v: string) => v))(val(j)) });
  }));
  writeFileSync("pruebas/velocidad/calidad.json", JSON.stringify(out)); console.log(out.length);
});
