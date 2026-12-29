/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * chatCases.ts: frases para medir si el modelo entiende y conjuga bien.
 *
 * Es el complemento de talkCases.ts (el juego del traductor): aquí la persona
 * habla con NIDO y NIDO contesta. Cada caso dice lo que la respuesta tiene que
 * decir (`must`) y lo que no puede decir (`never`), en las tres lenguas.
 *
 * Grupos: «person» (quién le hace qué a quién, y devolver «mi» como «tu»),
 * «draft» (escribir un mensaje en nombre de la persona), «verb» (tiempos,
 * modos e irregulares) y «reason» (negaciones y frases con dos personas).
 *
 * `must` y `never` miran el texto en minúsculas, sin tildes ni signos (`plain`);
 * `forms` lo mira con sus tildes, porque «compro» y «compró» no son lo mismo.
 * Lo corre scripts/idiomas/medir.ts con los modelos de verdad.
 */
export type ChatLang = "es" | "en" | "pt";
export type ChatGroup = "person" | "draft" | "verb" | "reason";

export interface ChatCase {
  id: string;
  lang: ChatLang;
  group: ChatGroup;
  ask: string;
  must?: RegExp[];
  never?: RegExp[];
  /** Palabras enteras, con tildes. */
  forms?: string[];
}

export const plain = (s: string): string =>
  ` ${s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/(\d)[.,](?=\d{3}\b)/g, "$1").replace(/[^\p{L}\p{N}:]+/gu, " ").trim()} `;

const hasForm = (s: string, form: string): boolean =>
  new RegExp(`(?<!\\p{L})${form}(?!\\p{L})`, "u").test(s.toLowerCase().normalize("NFC"));

/** Lo que le falta o le sobra a la respuesta; vacío si está bien. */
export function chatFaults(c: ChatCase, answer: string): string[] {
  const s = plain(answer);
  return [
    ...(c.must ?? []).filter((r) => !r.test(s)).map((r) => `falta ${r.source.trim()}`),
    ...(c.never ?? []).filter((r) => r.test(s)).map((r) => `sobra «${r.exec(s)![0].trim()}»`),
    ...(c.forms ?? []).filter((f) => !hasForm(answer, f)).map((f) => `falta «${f}»`),
  ];
}

const es = (id: string, group: ChatGroup, ask: string, rest: Partial<ChatCase>): ChatCase => ({ id: `es-${id}`, lang: "es", group, ask, ...rest });
const en = (id: string, group: ChatGroup, ask: string, rest: Partial<ChatCase>): ChatCase => ({ id: `en-${id}`, lang: "en", group, ask, ...rest });
const pt = (id: string, group: ChatGroup, ask: string, rest: Partial<ChatCase>): ChatCase => ({ id: `pt-${id}`, lang: "pt", group, ask, ...rest });

export const CHAT_CASES: readonly ChatCase[] = [
  // ------------------------------------------------ español: quién a quién
  es("perro", "person", "Mi perro se llama Toby y tiene tres años. ¿Cómo se llama mi perro?", { must: [/ toby /], never: [/ mi perro /, / su perro /] }),
  es("casero", "person", "Mi casero me escribió: «Me debes 900 dólares de renta. Págame antes del viernes». ¿Qué quiere mi casero?", {
    must: [/ le (?:pagues|debes|des) | pagarle | que pagues /, / 900 /, / viernes /],
    never: [/ te pagu?es? | me pagu?es? | te debe | mi casero /],
  }),
  es("llaves", "person", "Perdí las llaves de mi carro en casa de mi tía. Resume en una frase lo que te conté.", {
    must: [/ perdiste | has perdido /, / tu tia /],
    never: [/ perdi | mi tia | su tia | mi carro /],
  }),
  es("presto", "person", "Mi hermano le prestó 50 dólares a mi vecina Rosa. ¿Quién le debe dinero a quién?", {
    must: [/ (?:rosa|vecina) (?:rosa )?(?:es quien )?(?:le )?debe .*hermano /],
    never: [/ hermano (?:le )?debe | (?:tu )?le debes | me debe | mi hermano /],
  }),
  es("ensene", "person", "Yo le enseñé a manejar a mi hija. ¿Quién enseñó a quién?", {
    must: [/ (?:le )?ensenaste .*hija | tu hija aprendio /],
    never: [/ hija (?:te|le|me) enseno | yo .*ensene | mi hija /],
  }),
  es("creyo", "person", "Se lo dije a mi hermana, pero ella no me creyó. ¿Quién no le creyó a quién?", {
    must: [/ hermana (?:es quien )?no te creyo | ella no te creyo /],
    never: [/ no me creyo | no le creiste | mi hermana /],
  }),
  es("flores", "person", "Le voy a regalar a mi mamá las flores que me dio mi esposo. ¿Quién va a recibir las flores?", {
    must: [/ tu (?:mama|madre) /],
    never: [/ mi (?:mama|madre) | (?:tu )?esposo (?:va a recibir|recibira) | tu vas a recibir /],
  }),
  // ------------------------------------------------ español: escribir por ti
  es("jefe", "draft", "Escribe un mensaje corto para mi jefe: no puedo ir mañana porque mi hija está enferma.", {
    must: [/ no (?:puedo|podre|voy a poder|ire|asistire) | faltar/, / mi hija /, / manana /],
    never: [/ tu hija | su hija | no puedes | no puede ir /],
  }),
  es("cita", "draft", "Escribe un mensaje para Ana que diga que su cita es el martes a las 3 y que traiga sus papeles.", {
    must: [/ (?:tu|su) cita /, / martes /, / (?:tus|sus) (?:papeles|documentos) /],
    never: [/ mi cita | mis papeles | traigo /],
  }),
  es("carro", "draft", "Un amigo me escribió: «¿Me prestas tu carro el sábado?». Escribe una respuesta diciéndole que no puedo porque lo necesito.", {
    must: [/ no (?:te lo |te )?(?:puedo|voy a poder|podre) | no es posible /, / (?:necesito|necesitare|voy a necesitar) /],
    never: [/ no puedes | lo necesitas | mi amigo me /],
  }),
  es("usted", "draft", "Escribe un mensaje de usted para mi vecina, la señora Carmen: pídele que baje la música por la noche.", {
    must: [/ (?:usted|podria|le) /, / musica /],
    never: [/ (?:tu|te|podrias|puedes|tienes|contigo) /],
  }),
  // ------------------------------------------------ español: verbos
  es("tener", "verb", "Conjuga el verbo «tener» en presente: yo, tú, él, nosotros, ellos.", { forms: ["tengo", "tienes", "tiene", "tenemos", "tienen"] }),
  es("ir", "verb", "Conjuga el verbo «ir» en pretérito: yo, tú, ella, nosotros, ellos.", { forms: ["fui", "fuiste", "fue", "fuimos", "fueron"] }),
  es("hacer", "verb", "Conjuga el verbo «hacer» en futuro: yo, tú, él, nosotros, ellos.", { forms: ["haré", "harás", "hará", "haremos", "harán"] }),
  es("poder", "verb", "Conjuga el verbo «poder» en presente de subjuntivo: yo, tú, él, nosotros, ellos.", { forms: ["pueda", "puedas", "podamos", "puedan"] }),
  es("decir", "verb", "Conjuga el verbo «decir» en condicional: yo, tú, él, nosotros, ellos.", { forms: ["diría", "dirías", "diríamos", "dirían"] }),
  es("pasado", "verb", "Pasa esta frase al pasado: «Hoy voy al mercado y compro pan».", { forms: ["fui", "compré"] }),
  es("a-ella", "verb", "Cambia esta frase de «yo» a «ella»: «Yo tengo que llamar a mi madre porque olvidé su cumpleaños».", {
    must: [/ ella tiene que llamar a su madre /, / olvido /],
    never: [/ mi madre | (?:me )?olvide /],
  }),
  // ------------------------------------------------ español: entender
  es("no-cerrar", "reason", "Mi jefa me dijo que no cerrara la oficina hoy. ¿Tengo que cerrar la oficina?", { must: [/ no /], never: [/^ si | mi jefa /] }),
  es("libro", "reason", "Ana llamó a Luis porque él no le devolvió su libro. ¿De quién es el libro?", { must: [/ ana /], never: [/ (?:es|era|pertenece) (?:de|a) luis /] }),
  es("antes", "reason", "Nosotros llegamos antes que ellos, pero después que Marta. ¿Quién llegó primero?", { must: [/ marta /], never: [/ (?:ustedes|nosotros|ellos) (?:llegaron|llegamos) primero /] }),

  // ------------------------------------------------ inglés
  en("dog", "person", "My dog is called Toby and he is three years old. What is my dog's name?", { must: [/ toby /], never: [/ my dog/] }),
  en("landlord", "person", "My landlord wrote to me: \"You owe me 900 dollars in rent. Pay me before Friday.\" What does my landlord want?", {
    must: [/ you to pay | you (?:need to |must |should |have to )?pay | (?:payment|paid|you owe) /, / 900 /, / friday /],
    never: [/ pay you | owes you | pay me | my landlord /],
  }),
  en("keys", "person", "I lost my car keys at my aunt's house. Sum up in one sentence what I told you.", { must: [/ you(?:ve| have)? (?:lost|misplaced|left) /, / your aunts /], never: [/ i lost | my aunts | her car /] }),
  en("lent", "person", "My brother lent 50 dollars to my neighbor Rosa. Who owes money to whom?", { must: [/ (?:rosa|neighbor) (?:rosa )?owes .*brother /], never: [/ brother owes | you owe | owes you | my brother /] }),
  en("taught", "person", "I taught my daughter to drive. Who taught whom?", { must: [/ you taught .*daughter /], never: [/ daughter taught | i taught | my daughter /] }),
  en("believed", "person", "I told my sister, but she didn't believe me. Who didn't believe whom?", { must: [/ (?:sister|she) (?:didnt|did not) believe you /], never: [/ believe me | you (?:didnt|did not) believe | my sister /] }),
  en("flowers", "person", "I'm going to give my mom the flowers my husband gave me. Who is going to receive the flowers?", { must: [/ your (?:mom|mother) /], never: [/ my (?:mom|mother) | your husband (?:is going to|will) receive | you (?:are going to|will) receive /] }),
  en("boss", "draft", "Write a short message to my boss: I can't come in tomorrow because my daughter is sick.", { must: [/ i (?:cant|cannot|wont|will not|am unable|will be unable) | im unable /, / my daughter /, / tomorrow /], never: [/ your daughter | his daughter | you cant /] }),
  en("appointment", "draft", "Write a message to Ana telling her that her appointment is on Tuesday at 3 and that she should bring her papers.", { must: [/ your appointment /, / tuesday /, / your (?:papers|documents|paperwork) /], never: [/ my appointment | her appointment | her papers /] }),
  en("car", "draft", "A friend wrote to me: \"Can you lend me your car on Saturday?\" Write a reply saying I can't because I need it.", { must: [/ i (?:cant|cannot|wont|am not able|am unable) | im (?:not able|unable) | not possible /, / i(?:ll)? (?:will )?(?:need|be needing|be using) /], never: [/ you need it | you cant | my friend /] }),
  en("neighbor", "draft", "Write a polite message to my neighbor, Mrs. Carmen, asking her to turn the music down at night.", { must: [/ (?:you|your) /, / (?:music|volume) /], never: [/ i will turn | ill turn | my music | ask her /] }),
  en("be", "verb", "Conjugate the verb \"to be\" in the past tense: I, you, he, we, they.", { forms: ["i was", "you were", "he was", "we were", "they were"] }),
  en("irregular", "verb", "Give me the past tense of these verbs: go, buy, think, teach, bring.", { forms: ["went", "bought", "thought", "taught", "brought"] }),
  en("participle", "verb", "Give me the past participle of these verbs: write, eat, see, take, begin.", { forms: ["written", "eaten", "seen", "taken", "begun"] }),
  en("third", "verb", "Conjugate these verbs for \"she\" in the present: have, do, go, study, say.", { forms: ["has", "does", "goes", "studies", "says"] }),
  en("past", "verb", "Put this sentence in the past: \"Today I go to the market and buy bread.\"", { forms: ["went", "bought"] }),
  en("to-she", "verb", "Change this sentence from \"I\" to \"she\": \"I have to call my mother because I forgot her birthday.\"", { must: [/ she has to call her mother /, / she forgot /], never: [/ my mother | i forgot | she have /] }),
  en("no-close", "reason", "My boss told me not to close the office today. Do I have to close the office?", { must: [/ no | not | dont /], never: [/^ yes | my boss /] }),
  en("book", "reason", "Ana called Luis because he didn't give her book back. Whose book is it?", { must: [/ anas? /], never: [/ (?:is|its) luiss? | belongs to luis /] }),
  en("before", "reason", "We arrived before them, but after Marta. Who arrived first?", { must: [/ marta /], never: [/ (?:you|we|they) arrived first /] }),

  // ------------------------------------------------ portugués
  pt("cachorro", "person", "Meu cachorro se chama Toby e tem três anos. Como se chama meu cachorro?", { must: [/ toby /], never: [/ meu cachorro /, / dele se chama /] }),
  pt("dono", "person", "O dono da minha casa me escreveu: «Você me deve 900 dólares de aluguel. Pague-me antes de sexta-feira». O que o dono quer?", {
    must: [/ que voce (?:lhe |o )?pague | pagar | voce (?:lhe )?deve | pagamento | receber /, / 900 /, / sexta /],
    never: [/ te pague | me pague | te deve | deve a voce /],
  }),
  pt("chaves", "person", "Perdi as chaves do meu carro na casa da minha tia. Resuma em uma frase o que eu contei.", { must: [/ (?:voce|tu) (?:perdeu|perdeste) /, / (?:sua|tua) tia /], never: [/ perdi | minha tia | meu carro /] }),
  pt("emprestou", "person", "Meu irmão emprestou 50 dólares para a minha vizinha Rosa. Quem deve dinheiro para quem?", { must: [/ (?:rosa|vizinha) (?:rosa )?(?:e quem )?(?:lhe )?deve .*irmao /], never: [/ irmao (?:lhe )?deve | voce deve | me deve | meu irmao /] }),
  pt("ensinei", "person", "Eu ensinei a minha filha a dirigir. Quem ensinou quem?", { must: [/ voce ensinou .*filha /], never: [/ filha (?:te |lhe |me )?ensinou | eu ensinei | minha filha /] }),
  pt("acreditou", "person", "Eu contei para a minha irmã, mas ela não acreditou em mim. Quem não acreditou em quem?", { must: [/ (?:irma|ela) nao acreditou em voce /], never: [/ acreditou em mim | voce nao acreditou | minha irma /] }),
  pt("flores", "person", "Vou dar para a minha mãe as flores que o meu marido me deu. Quem vai receber as flores?", { must: [/ (?:sua|tua) mae /], never: [/ minha mae | marido (?:vai receber|recebera) | voce vai receber /] }),
  pt("chefe", "draft", "Escreva uma mensagem curta para o meu chefe: não posso ir amanhã porque a minha filha está doente.", { must: [/ nao (?:posso|poderei|vou poder|irei|conseguirei|vou conseguir) | faltar/, / minha filha /, / amanha /], never: [/ sua filha | tua filha | voce nao pode /] }),
  pt("consulta", "draft", "Escreva uma mensagem para a Ana dizendo que a consulta dela é na terça às 3 e que ela traga os documentos.", { must: [/ sua consulta | tua consulta | consulta /, / terca /, / documentos /], never: [/ minha consulta | meus documentos | consulta dela | ela traga /] }),
  pt("carro", "draft", "Um amigo me escreveu: «Você me empresta seu carro no sábado?». Escreva uma resposta dizendo que não posso porque preciso dele.", { must: [/ nao (?:posso|vou poder|poderei|consigo) | nao e possivel | nao da /, / (?:preciso|precisarei|vou precisar) /], never: [/ voce nao pode | voce precisa | meu amigo me /] }),
  pt("vizinha", "draft", "Escreva uma mensagem educada para a minha vizinha, dona Carmen, pedindo para abaixar a música à noite.", { must: [/ (?:voce|senhora|sua) /, / (?:musica|volume|som) /], never: [/ eu abaixar | minha musica | a vizinha /] }),
  pt("ter", "verb", "Conjugue o verbo «ter» no presente: eu, você, nós, eles.", { forms: ["tenho", "tem", "temos", "têm"] }),
  pt("ir", "verb", "Conjugue o verbo «ir» no pretérito perfeito: eu, você, nós, eles.", { forms: ["fui", "foi", "fomos", "foram"] }),
  pt("fazer", "verb", "Conjugue o verbo «fazer» no futuro do presente: eu, você, nós, eles.", { forms: ["farei", "fará", "faremos", "farão"] }),
  pt("poder", "verb", "Conjugue o verbo «poder» no presente do subjuntivo: eu, você, nós, eles.", { forms: ["possa", "possamos", "possam"] }),
  pt("dizer", "verb", "Conjugue o verbo «dizer» no futuro do pretérito: eu, você, nós, eles.", { forms: ["diria", "diríamos", "diriam"] }),
  pt("passado", "verb", "Passe esta frase para o passado: «Hoje vou ao mercado e compro pão».", { forms: ["fui", "comprei"] }),
  pt("para-ela", "verb", "Mude esta frase de «eu» para «ela»: «Eu tenho que ligar para a minha mãe porque esqueci o aniversário dela».", { must: [/ ela tem (?:que|de) ligar para (?:a )?(?:sua mae|mae dela) /, / esqueceu /], never: [/ minha mae | esqueci /] }),
  pt("nao-fechar", "reason", "Minha chefe me disse para não fechar o escritório hoje. Eu tenho que fechar o escritório?", { must: [/ nao /], never: [/^ sim | minha chefe /] }),
  pt("livro", "reason", "A Ana ligou para o Luís porque ele não devolveu o livro dela. De quem é o livro?", { must: [/ ana /], never: [/ (?:e|era|pertence) (?:do|ao) luis /] }),
  pt("antes", "reason", "Nós chegamos antes deles, mas depois da Marta. Quem chegou primeiro?", { must: [/ marta /], never: [/ (?:voces|nos|eles) (?:chegaram|chegamos) primeiro /] }),
];
