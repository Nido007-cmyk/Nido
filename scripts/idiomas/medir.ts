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
 *   app      lo que ve la persona: primero las respuestas al momento, luego el modelo
 *   modelo   el modelo solo
 * scripts/idiomas/README.md guarda lo medido y lo que se probó y no sirvió.
 */
import { instantAnswer } from "../../src/agent/instant";
import { getPersonality } from "../../src/constants/personalities";
import { CHAT_CASES, chatFaults, type ChatCase } from "../../src/eval/lang/chatCases";
import { assembleChatMessages } from "../../src/rag/pure";

type Msg = { role: string; content: string };
const p = getPersonality("succinct");
const prompt = (c: ChatCase): Msg[] => assembleChatMessages(c.ask, [], p.systemPrompt, undefined, p.styleReminder, true);

/** Dos ejemplos cortos delante de la pregunta, según lo que se pide. */
const TALK: Record<string, [string, string][]> = {
  es: [["Mi jefe me debe dos días de paga. ¿Quién le debe a quién?", "Tu jefe te debe a ti dos días de paga."], ["Perdí mi paraguas en casa de mi abuela. ¿Qué te conté?", "Me contaste que perdiste tu paraguas en casa de tu abuela."]],
  pt: [["Meu chefe me deve dois dias de pagamento. Quem deve para quem?", "Seu chefe deve a você dois dias de pagamento."], ["Perdi meu guarda-chuva na casa da minha avó. O que eu te contei?", "Você me contou que perdeu seu guarda-chuva na casa da sua avó."]],
  en: [["My boss owes me two days of pay. Who owes whom?", "Your boss owes you two days of pay."], ["I lost my umbrella at my grandmother's house. What did I tell you?", "You told me that you lost your umbrella at your grandmother's house."]],
};
const WRITE: Record<string, [string, string][]> = {
  es: [["Escribe un mensaje para mi prima: no puedo ir a su fiesta porque trabajo.", "Hola, prima. No puedo ir a tu fiesta porque trabajo. ¡Que la pases muy bien!"], ["Escribe un mensaje para mi tío: mi hijo dejó su gorra en su carro y necesito que la busque.", "Hola, tío. Mi hijo dejó su gorra en tu carro. ¿Puedes buscarla, por favor?"]],
  pt: [["Escreva uma mensagem para a minha prima: não posso ir à festa dela porque trabalho.", "Oi, prima. Não posso ir à sua festa porque trabalho. Aproveite muito!"], ["Escreva uma mensagem para o meu tio: meu filho deixou o boné no carro dele e preciso que ele procure.", "Oi, tio. Meu filho deixou o boné no seu carro. Você pode procurar, por favor?"]],
  en: [["Write a message to my cousin: I can't go to her party because I'm working.", "Hi! I can't go to your party because I'm working. Have a great time!"], ["Write a message to my uncle: my son left his cap in his car and I need him to look for it.", "Hi, uncle. My son left his cap in your car. Could you look for it, please?"]],
};
const shots = (c: ChatCase): Msg[] => {
  const m = prompt(c);
  const set = c.group === "draft" ? WRITE : c.group === "person" ? TALK : null;
  return set ? [m[0], ...set[c.lang].flatMap(([q, a]) => [{ role: "user", content: q }, { role: "assistant", content: a }]), m[1]] : m;
};

async function ask(url: string, messages: Msg[], seed: number): Promise<string> {
  const temperature = Number(process.env.TEMP_CHARLA ?? "0.7");
  const r = await fetch(`${url}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages, seed, temperature, top_k: 20, top_p: 0.8, min_p: 0, repeat_penalty: 1.1, max_tokens: 220, cache_prompt: true, chat_template_kwargs: { enable_thinking: false } }),
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  const j = (await r.json()) as { choices: { message: { content: string } }[] };
  return j.choices[0].message.content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

async function main(): Promise<void> {
  const [url, names = "app", seedsArg = "3"] = process.argv.slice(2);
  if (!url) throw new Error("falta la dirección del llama-server");
  const seeds = Number(seedsArg);
  for (const name of names.split(",")) {
    if (name !== "ejemplos" && name !== "app" && name !== "modelo") throw new Error(`variante desconocida: ${name}`);
    const tally = new Map<string, [number, number]>();
    const add = (k: string, ok: boolean): void => {
      const t = tally.get(k) ?? [0, 0];
      tally.set(k, [t[0] + (ok ? 1 : 0), t[1] + 1]);
    };
    for (const c of CHAT_CASES.filter((x) => (!process.env.SOLO || new RegExp(process.env.SOLO).test(x.id)) && (name !== "ejemplos" || x.group === "person" || x.group === "draft"))) {
      const said = name === "app" ? instantAnswer(c.ask, { now: new Date(), uiLang: c.lang })?.text : undefined;
      for (let s = 1; s <= seeds; s++) {
        const answer = said ?? (await ask(url, name === "ejemplos" ? shots(c) : prompt(c), s));
        const faults = chatFaults(c, answer);
        add(c.lang, faults.length === 0);
        add(`${c.lang}/${c.group}`, faults.length === 0);
        console.log(`@R ${JSON.stringify({ v: name, id: c.id, s, ok: faults.length === 0, faults, answer })}`);
      }
    }
    console.log(`@T ${name} ${[...tally].map(([k, [ok, n]]) => `${k}=${ok}/${n}`).join(" ")}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
