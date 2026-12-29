/**
 * Mide cómo entiende y conjuga un modelo de verdad (src/eval/lang/chatCases.ts).
 *
 *   npx tsx scripts/idiomas/medir.ts http://127.0.0.1:8080 [variantes] [semillas]
 *
 * Necesita un llama-server abierto con el modelo (`--jinja`). El prompt lo arma
 * el código de la app, sin copiarlo; el muestreo es el de la charla. Las
 * variantes son cambios del prompt que se comparan con el de hoy («app»).
 */
import { assembleChatMessages } from "../../src/rag/pure";
import { getPersonality } from "../../src/constants/personalities";
import { CHAT_CASES, chatFaults, type ChatCase } from "../../src/eval/lang/chatCases";

type Msg = { role: string; content: string };
const p = getPersonality("succinct");
const app = (c: ChatCase): Msg[] => assembleChatMessages(c.ask, [], p.systemPrompt, undefined, p.styleReminder, true);

const SYS: Record<string, string> = {
  es: "Eres NIDO, un asistente personal que funciona sin internet en el teléfono del usuario. Sus datos se guardan cifrados en su teléfono y solo esa persona puede verlos. Hablas español natural, cálido y correcto, y tratas a la persona de tú. Responde directo en dos o tres frases cortas, sin preámbulos ni listas si no hacen falta. Solo puedes responder con texto: nunca digas que hiciste algo que no puedes hacer. No inventes datos: si no sabes algo, dilo.",
  pt: "Você é o NIDO, um assistente pessoal que funciona sem internet no telefone do usuário. Os dados ficam criptografados no telefone e só essa pessoa pode vê-los. Você fala um português do Brasil natural, caloroso e correto, e trata a pessoa por você. Responda direto em duas ou três frases curtas, sem preâmbulos nem listas se não fizerem falta. Você só pode responder com texto: nunca diga que fez algo que não pode fazer. Não invente dados: se não souber algo, diga.",
  en: "You are NIDO, a personal assistant that runs without internet on the user's phone. Their data is stored encrypted on their phone and only they can see it. You speak natural, warm, correct English. Answer directly in two or three short sentences, with no preamble and no lists unless they are needed. You can only reply with text: never say you did something you can't do. Don't make up facts: if you don't know something, say so.",
};
/** Quién es «yo» y quién es «tú», en la lengua del turno. */
const RULE: Record<string, string> = {
  es: "Háblame de tú: si digo «mi perro», tú dices «tu perro». Lo que otra persona me pide, me lo pide a mí. Si te pido un mensaje, escríbelo como si fueras yo.",
  pt: "Fale comigo por você: se eu digo «meu cachorro», você diz «seu cachorro». O que outra pessoa me pede, pede a mim. Se eu pedir uma mensagem, escreva como se fosse eu.",
  en: "Talk to me as \"you\": if I say \"my dog\", you say \"your dog\". What another person asks of me, they ask of me. If I ask for a message, write it as if you were me.",
};
const REPLY: Record<string, string> = { es: "Responde en español.", pt: "Responda em português.", en: "" };

/** Tres ejemplos cortos delante de la pregunta, en la lengua del turno. */
const SHOTS: Record<string, [string, string][]> = {
  es: [
    ["Mi jefe me debe dos días de paga. ¿Quién le debe a quién?", "Tu jefe te debe a ti dos días de paga."],
    ["Le presté mi bicicleta a mi primo. ¿Quién tiene la bicicleta?", "Tu primo: tú le prestaste tu bicicleta."],
    ["Escribe un mensaje para mi prima: no puedo ir a su fiesta porque trabajo.", "Hola, prima. No puedo ir a tu fiesta porque trabajo. ¡Pásalo muy bien!"],
  ],
  pt: [
    ["Meu chefe me deve dois dias de pagamento. Quem deve para quem?", "Seu chefe deve a você dois dias de pagamento."],
    ["Emprestei minha bicicleta para o meu primo. Quem está com a bicicleta?", "Seu primo: você emprestou a sua bicicleta para ele."],
    ["Escreva uma mensagem para a minha prima: não posso ir à festa dela porque trabalho.", "Oi, prima. Não posso ir à sua festa porque trabalho. Aproveite muito!"],
  ],
  en: [
    ["My boss owes me two days of pay. Who owes whom?", "Your boss owes you two days of pay."],
    ["I lent my bike to my cousin. Who has the bike?", "Your cousin: you lent them your bike."],
    ["Write a message to my cousin: I can't go to her party because I'm working.", "Hi! I can't go to your party because I'm working. Have a great time!"],
  ],
};
const withShots = (m: Msg[], l: string): Msg[] => [m[0], ...SHOTS[l].flatMap(([q, a]) => [{ role: "user", content: q }, { role: "assistant", content: a }]), m[1]];

const VARIANTS: Record<string, (c: ChatCase) => Msg[]> = {
  app,
  // La regla de las personas, pegada a la orden del idioma.
  regla: (c) => {
    const m = app(c);
    return [m[0], { role: "user", content: m[1].content.replace(/\n\n\(Answer in \w+\.\)$/, "") + `\n\n(${[REPLY[c.lang], RULE[c.lang]].filter(Boolean).join(" ")})` }];
  },
  // Todo el prompt en la lengua del turno.
  lengua: (c) => [{ role: "system", content: SYS[c.lang] }, { role: "user", content: c.ask }],
  ejemplos: (c) => withShots(app(c), c.lang),
  "lengua-ejemplos": (c) => withShots([{ role: "system", content: SYS[c.lang] }, { role: "user", content: c.ask }], c.lang),
  "lengua-regla": (c) => [{ role: "system", content: SYS[c.lang] }, { role: "user", content: `${c.ask}\n\n(${RULE[c.lang]})` }],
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
  for (const name of names === "todas" ? Object.keys(VARIANTS) : names.split(",")) {
    const build = VARIANTS[name];
    if (!build) throw new Error(`variante desconocida: ${name}`);
    const tally = new Map<string, [number, number]>();
    const add = (k: string, ok: boolean): void => {
      const t = tally.get(k) ?? [0, 0];
      tally.set(k, [t[0] + (ok ? 1 : 0), t[1] + 1]);
    };
    for (const c of CHAT_CASES) {
      const messages = build(c);
      for (let s = 1; s <= seeds; s++) {
        const answer = await ask(url, messages, s);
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
