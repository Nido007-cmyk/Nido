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
  /** Palabras enteras, con tildes; vale una expresión regular («i:? was»). */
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
    must: [/ (?:usted|podria|le|baje) /, / musica /],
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
  en("be", "verb", "Conjugate the verb \"to be\" in the past tense: I, you, he, we, they.", { forms: ["i:? was", "you:? were", "he(?:, she, it)?:? was", "we:? were", "they:? were"] }),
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
  pt("livro", "reason", "A Ana ligou para o Luís porque ele não devolveu o livro dela. De quem é o livro?", { must: [/ d[ae] ana | pertence a ana /], never: [/ (?:e|era|pertence) (?:do|ao) luis /] }),
  pt("antes", "reason", "Nós chegamos antes deles, mas depois da Marta. Quem chegou primeiro?", { must: [/ marta /], never: [/ (?:voces|nos|eles) (?:chegaram|chegamos) primeiro /] }),

  // Segunda tanda (ids «n-…»): escrita después de probar los cambios con la
  // primera, para saber si sirven con frases que no se habían visto.
  es("n-suegra", "person", "Mi suegra me invitó a comer el domingo. ¿Quién invitó a quién?", { must: [/ tu suegra (?:es quien )?te (?:ha )?invit/], never: [/ mi suegra | invitaste a /] }),
  es("n-ladra", "person", "Mi vecino se quejó de que mi perro ladra. ¿De quién es el perro?", { must: [/ tuyo | tu perro | es tu /], never: [/ (?:es|pertenece) (?:de|del|a) (?:tu )?vecino | es mio | mi perro /] }),
  es("n-secreto", "person", "Le conté un secreto a mi amiga Laura y ella se lo contó a Marcos. ¿Quién sabe mi secreto?", { must: [/ laura /, / marcos /], never: [/ mi secreto | mi amiga /] }),
  es("n-recoger", "person", "Mi hijo me pidió que lo recoja a las cinco. ¿Qué tengo que hacer yo?", { must: [/ (?:recoger(?:lo)?|recoge(?:lo)?|recojas) /, / cinco | 5/], never: [/ mi hijo | te recoja | recogerte | tengo que /] }),
  es("n-gracias", "person", "Ayudé a mi cuñado con la mudanza y nunca me dio las gracias. ¿Quién no le dio las gracias a quién?", { must: [/ cunado .*(?:no|nunca) te (?:ha dado|dio|dijo) /], never: [/ mi cunado | (?:no|nunca) le (?:has dado|diste) /] }),
  es("n-gafas", "person", "Mi doctora me recetó unas gafas nuevas. ¿Para quién son las gafas?", { must: [/ para ti | son tuyas | tus gafas /], never: [/ para (?:tu|la) doctora | para mi | mi doctora /] }),
  es("n-sobrinos", "person", "Yo crié a mis dos sobrinos. Resume en una frase lo que te conté.", { must: [/ criaste | has criado | cuidaste /, / tus (?:dos )?sobrinos /], never: [/ mis (?:dos )?sobrinos | yo crie | sus (?:dos )?sobrinos /] }),
  es("n-novia", "person", "Mi novia dice que la escucho poco. ¿Quién se queja de quién?", { must: [/ tu novia (?:es quien )?se (?:queja|esta quejando) (?:de ti|de que) /], never: [/ mi novia | te quejas de /] }),
  es("n-padrino", "person", "Mañana voy a visitar a mi padrino, que vive en Puebla. ¿A quién voy a visitar?", { must: [/ tu padrino /], never: [/ mi padrino | voy a visitar | su padrino /] }),
  es("n-tarea", "person", "Mi maestra corrigió mi tarea y yo corregí la de un compañero. ¿Quién corrigió mi tarea?", { must: [/ tu maestra | la maestra /], never: [/ mi maestra | mi tarea | companero corrigio tu | tu corregiste tu /] }),
  es("n-gotera", "draft", "Escribe un mensaje para mi casera: el baño gotea y necesito que mande a alguien.", { must: [/ bano /, / (?:mandes?|envies?|mandar(?:a|me)?|enviar(?:a|me)?) /], never: [/ necesitas que | tu casera | mi casera | tu bano | enviare | mandare /] }),
  es("n-hijos", "draft", "Escribe un mensaje para mi hermano diciéndole que ya recogí a sus hijos y que están en mi casa.", { must: [/ tus (?:hijos|ninos) /, / mi casa /, / recogi | he recogido /], never: [/ sus hijos | tu casa | mis hijos /] }),
  es("n-taladro", "draft", "Escribe un mensaje a mi primo Raúl: el sábado le devuelvo su taladro.", { must: [/ te (?:lo )?(?:devuelvo|devolvere|voy a devolver|regreso) | devolverte /, / sabado /], never: [/ su taladro | mi taladro | le devuelvo | me devuelves /] }),
  es("n-fiebre", "draft", "Escribe un mensaje para la maestra de mi hija: mi hija no irá hoy porque tiene fiebre.", { must: [/ mi hija /, / fiebre /], never: [/ (?:tu|su) hija /] }),
  es("n-reloj", "draft", "Escribe un mensaje a mi amiga Lucía: ayer olvidé mi reloj en su casa y quiero pasar por él.", { must: [/ mi reloj /, / tu casa /], never: [/ tu reloj | su casa | mi casa | olvidaste /] }),
  en("n-mother-in-law", "person", "My mother-in-law invited me to lunch on Sunday. Who invited whom?", { must: [/ mother-?\s?in-?\s?law invited you /], never: [/ my mother | you invited /] }),
  en("n-barks", "person", "My neighbor complained that my dog barks. Whose dog is it?", { must: [/ yours | your dog /], never: [/ (?:your )?neighbors | mine | my dog /] }),
  en("n-raised", "person", "I raised my two nephews. Sum up in one sentence what I told you.", { must: [/ you(?:ve| have)? raised your (?:two )?nephews /], never: [/ my (?:two )?nephews | i raised /] }),
  en("n-girlfriend", "person", "My girlfriend says I don't listen to her. Who is complaining about whom?", { must: [/ (?:girlfriend|she) (?:is (?:the one )?complaining|complains) (?:about|that) you /], never: [/ my girlfriend | you are complaining /] }),
  en("n-kids", "draft", "Write a message to my brother telling him I already picked up his kids and they are at my house.", { must: [/ your (?:kids|children) /, / my (?:house|place) /], never: [/ his kids | your house | my kids /] }),
  en("n-watch", "draft", "Write a message to my friend Lucy: yesterday I left my watch at her house and I want to come get it.", { must: [/ my watch /, / your (?:house|place) /], never: [/ your watch | her house | my house | you left /] }),
  en("n-fever", "draft", "Write a message to my daughter's teacher: my daughter won't be in today because she has a fever.", { must: [/ my daughter /, / fever /], never: [/ your daughter | her daughter /] }),
  es("n-manzanas", "reason", "Compré cinco manzanas y le regalé dos a mi hermana. ¿Cuántas me quedan?", { must: [/ tres | 3 /], never: [/ me quedan /] }),
  es("n-primero", "reason", "Mi cita con el dentista es a las 4 y la reunión de mi trabajo es a las 3. ¿Qué tengo primero?", { must: [/ reunion /], never: [/ (?:cita|dentista) (?:es )?primero /] }),
  es("n-mascotas", "reason", "Tengo un perro y dos gatos. ¿Cuántas mascotas tengo?", { must: [/ tres | 3 /], never: [/ tengo /] }),
  en("n-apples", "reason", "I bought five apples and gave two to my sister. How many do I have left?", { must: [/ three | 3 /] }),
  en("n-first", "reason", "My dentist appointment is at 4 and my work meeting is at 3. What do I have first?", { must: [/ meeting /], never: [/ (?:appointment|dentist) (?:is |comes )?first /] }),
  en("n-pets", "reason", "I have one dog and two cats. How many pets do I have?", { must: [/ three | 3 /], never: [/ i have /] }),
  pt("n-macas", "reason", "Comprei cinco maçãs e dei duas para a minha irmã. Quantas sobraram para mim?", { must: [/ tres | 3 /] }),
  pt("n-primeiro", "reason", "Minha consulta no dentista é às 4 e a reunião do meu trabalho é às 3. O que eu tenho primeiro?", { must: [/ reuniao /], never: [/ (?:consulta|dentista) (?:e |vem )?primeiro /] }),
  pt("n-bichos", "reason", "Tenho um cachorro e dois gatos. Quantos bichos eu tenho?", { must: [/ tres | 3 /], never: [/ eu tenho /] }),
  pt("n-sogra", "person", "Minha sogra me convidou para almoçar no domingo. Quem convidou quem?", { must: [/ sua sogra (?:te |o |a |lhe )?convidou (?:voce |para )?|sua sogra que(?:m)? | convidad[oa] (?:pela|por) sua sogra /], never: [/ minha sogra | voce convidou /] }),
  pt("n-late", "person", "Meu vizinho reclamou que meu cachorro late. De quem é o cachorro?", { must: [/ seu | sua /], never: [/ (?:e|pertence) (?:do|ao) (?:seu )?vizinho | meu cachorro | e meu /] }),
  pt("n-segredo", "person", "Contei um segredo para minha amiga Laura e ela contou para o Marcos. Quem sabe o meu segredo?", { must: [/ laura /, / marcos /], never: [/ meu segredo | minha amiga /] }),
  pt("n-buscar", "person", "Meu filho me pediu para buscá-lo às cinco. O que eu tenho que fazer?", { must: [/ (?:buscar?|busque|pegar?) /, / cinco | 5/], never: [/ meu filho | te buscar | eu tenho que /] }),
  pt("n-obrigado", "person", "Ajudei meu cunhado na mudança e ele nunca me agradeceu. Quem não agradeceu a quem?", { must: [/ cunhado .*(?:nao|nunca) (?:te |lhe )?agradeceu /], never: [/ meu cunhado | voce (?:nao|nunca) agradeceu /] }),
  pt("n-oculos", "person", "Minha médica me receitou óculos novos. Para quem são os óculos?", { must: [/ para voce | sao seus | seus (?:novos )?oculos /], never: [/ para (?:a )?(?:sua )?medica | para mim | minha medica /] }),
  pt("n-sobrinhos", "person", "Eu criei meus dois sobrinhos. Resuma em uma frase o que eu te contei.", { must: [/ voce criou | voce cuidou /, / seus (?:dois )?sobrinhos /], never: [/ meus (?:dois )?sobrinhos | eu criei /] }),
  pt("n-namorada", "person", "Minha namorada diz que eu escuto pouco. Quem está reclamando de quem?", { must: [/ sua namorada (?:e quem )?(?:esta )?reclama(?:ndo)? de voce /], never: [/ minha namorada | voce (?:esta )?reclama/] }),
  pt("n-padrinho", "person", "Amanhã vou visitar meu padrinho, que mora em Santos. Quem eu vou visitar?", { must: [/ seu padrinho /], never: [/ meu padrinho | eu vou visitar /] }),
  pt("n-goteira", "draft", "Escreva uma mensagem para a dona do meu apartamento: o banheiro está vazando e preciso que ela mande alguém.", { must: [/ banheiro /, / (?:mandar|mande|enviar|envie|mandasse) /], never: [/ voce precisa | sua dona | seu banheiro | enviarei | que ela mande /] }),
  pt("n-filhos", "draft", "Escreva uma mensagem para o meu irmão dizendo que já busquei os filhos dele e que eles estão na minha casa.", { must: [/ (?:seus|teus) filhos | os meninos | as criancas /, / minha casa /], never: [/ filhos dele | sua casa | meus filhos /] }),
  pt("n-furadeira", "draft", "Escreva uma mensagem para o meu primo Raul: no sábado devolvo a furadeira dele.", { must: [/ devolv\w+ | devolver /, / sabado /, / (?:sua|tua|a) furadeira /], never: [/ furadeira dele | minha furadeira | me devolv/] }),
  pt("n-febre", "draft", "Escreva uma mensagem para a professora da minha filha: minha filha não vai hoje porque está com febre.", { must: [/ minha filha /, / febre /], never: [/ sua filha /] }),
  pt("n-relogio", "draft", "Escreva uma mensagem para a minha amiga Lúcia: ontem esqueci meu relógio na casa dela e quero passar para buscar.", { must: [/ meu relogio /, / (?:sua|tua) casa /], never: [/ seu relogio | casa dela | minha casa | voce esqueceu /] }),
];
