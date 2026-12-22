/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * talk.ts (respuestas al momento): chistes, datos curiosos, adivinanzas,
 * trabalenguas, poemas y cuentos cortos.
 *
 * Un modelo pequeño cuenta mal un chiste y se inventa los datos curiosos.
 * Estos están escritos a mano: los datos se comprobaron uno a uno, los
 * trabalenguas y las adivinanzas son populares, y los poemas y los cuentos
 * son de NIDO.
 */
import { tr, type InstantCtx, type Lang } from "./text";

export const JOKES: Record<Lang, string[]> = {
  es: [
    "¿Qué hace una abeja en el gimnasio? ¡Zum-ba!",
    "¿Qué le dijo el cero al ocho? Bonito cinturón.",
    "¿Por qué está triste el libro de matemáticas? Porque tiene muchos problemas.",
    "«Doctor, veo doble». «Siéntese en esa silla, por favor». «¿En cuál de las dos?»",
    "¿Qué le dice un jardinero a otro? Nos vemos cuando podamos.",
    "¿Cuál es el café más peligroso? El ex-preso.",
    "¿Qué le dijo un techo a otro? Techo de menos.",
    "¿Cómo se despiden los químicos? Ácido un placer.",
    "¿Qué le dice un semáforo a otro? No me mires, que me estoy cambiando.",
    "¿Cuál es el animal más antiguo? La cebra: está en blanco y negro.",
    "¿Qué hace un perro con un taladro? Taladrando.",
    "¿Qué le dice un pato a otro? Estamos empatados.",
    "¿Cuál es la fruta más paciente? La pera: es-pera.",
    "¿Qué le dijo la cuchara a la gelatina? ¡No tiembles, cobarde!",
    "¿Por qué los pájaros vuelan al sur? Porque caminando tardarían muchísimo.",
    "¿Qué es un punto verde en la esquina de un cuarto? Un chícharo castigado.",
    "¿Cuántas estrellas hay en el cielo? Cincuenta: sin cuenta.",
    "¿Qué le dice una iguana a su gemela? Somos iguanitas.",
    "«Mesero, este filete tiene nervios». «Es normal: es la primera vez que se lo comen».",
    "¿Qué hace un pez en el mar? Nada.",
  ],
  en: [
    "Why did the scarecrow win an award? He was outstanding in his field.",
    "What did the zero say to the eight? Nice belt.",
    "Why did the math book look so sad? It had too many problems.",
    "What do you call cheese that isn't yours? Nacho cheese.",
    "Why don't eggs tell jokes? They'd crack each other up.",
    "How does the ocean say hi? It waves.",
    "Why did the bicycle fall over? It was two-tired.",
    "What do you call a bear with no teeth? A gummy bear.",
    "Why did the coffee file a police report? It got mugged.",
    "How do you organize a party in space? You planet.",
    "What do you call a sleeping bull? A bulldozer.",
    "Why are ghosts such bad liars? You can see right through them.",
    "What did one wall say to the other? I'll meet you at the corner.",
    "What's orange and sounds like a parrot? A carrot.",
    "Why did the golfer bring two pairs of pants? In case he got a hole in one.",
    "What do you get when you cross a snowman with a vampire? Frostbite.",
    "Why can't your nose be twelve inches long? Because then it would be a foot.",
    "What do you call a fish with no eyes? A fsh.",
    "When should you go to the dentist? At tooth-hurty.",
    "I have a joke about pizza, but it's a little cheesy.",
  ],
  pt: [
    "O que o zero disse para o oito? Belo cinto!",
    "Por que o livro de matemática está triste? Porque tem muitos problemas.",
    "O que o pato disse para a pata? Vem quá!",
    "Como o elétron atende o telefone? Próton!",
    "O que o tomate foi fazer no banco? Tirar extrato.",
    "Qual é o doce preferido do átomo? Pé de moléculas.",
    "Por que o pinheiro nunca se perde na floresta? Porque ele tem uma pinha.",
    "Qual é o rei dos queijos? O reiqueijão.",
    "Por que o jacaré tirou o filho da escola? Porque ele réptil de ano.",
    "Qual é o animal que não vale mais nada? O javali.",
    "O que um tijolo disse para o outro? Há um ciumento entre nós.",
    "O que é um pontinho verde no canto da sala? Uma ervilha de castigo.",
    "O que o cavalo foi fazer no telefone público? Passar um trote.",
    "«Doutor, estou vendo dobrado». «Sente-se naquela cadeira». «Em qual das duas?»",
    "O que a Lua disse ao Sol? Tão grande, e ainda não te deixam sair à noite!",
    "Qual é a fruta mais paciente? A pera: es-pera.",
    "O que o esqueleto pediu no restaurante? Costela.",
    "Por que a aranha usa a internet? Para cuidar da teia.",
  ],
};

/** El mismo dato en los tres idiomas. Cada uno está comprobado. */
export const FACTS: Array<Record<Lang, string>> = [
  { es: "Los pulpos tienen tres corazones y la sangre azul.", en: "Octopuses have three hearts and blue blood.", pt: "Os polvos têm três corações e sangue azul." },
  { es: "En Venus el día dura más que el año: tarda 243 días de los nuestros en girar sobre sí mismo y 225 en dar la vuelta al Sol.", en: "On Venus a day is longer than a year: it takes 243 Earth days to spin once and 225 to go around the Sun.", pt: "Em Vênus o dia dura mais que o ano: leva 243 dias nossos para girar em torno de si e 225 para dar a volta no Sol." },
  { es: "La luz del Sol tarda poco más de ocho minutos en llegar a la Tierra.", en: "Sunlight takes a little over eight minutes to reach Earth.", pt: "A luz do Sol leva pouco mais de oito minutos para chegar à Terra." },
  { es: "Para la botánica, el plátano es una baya y la fresa no lo es.", en: "Botanically, a banana is a berry and a strawberry isn't.", pt: "Para a botânica, a banana é uma baga e o morango não é." },
  { es: "Los tiburones son más antiguos que los árboles: ya nadaban hace más de 400 millones de años.", en: "Sharks are older than trees: they were swimming more than 400 million years ago.", pt: "Os tubarões são mais antigos que as árvores: já nadavam há mais de 400 milhões de anos." },
  { es: "Un bebé nace con unos 300 huesos y un adulto tiene 206: muchos se van uniendo al crecer.", en: "Babies are born with around 300 bones and adults have 206: many fuse together as we grow.", pt: "Um bebê nasce com cerca de 300 ossos e um adulto tem 206: muitos se unem com o crescimento." },
  { es: "El aire alrededor de un rayo se calienta a unos 30 000 grados: cinco veces más que la superficie del Sol.", en: "The air around a lightning bolt heats up to about 50,000 °F, five times hotter than the surface of the Sun.", pt: "O ar em volta de um raio esquenta até uns 30 mil graus: cinco vezes mais que a superfície do Sol." },
  { es: "La Luna se aleja de la Tierra casi cuatro centímetros cada año.", en: "The Moon drifts away from Earth by about an inch and a half every year.", pt: "A Lua se afasta da Terra quase quatro centímetros por ano." },
  { es: "Las mariposas saborean con las patas.", en: "Butterflies taste with their feet.", pt: "As borboletas sentem o gosto com as patas." },
  { es: "La Torre Eiffel puede crecer unos 15 centímetros en verano, porque el calor dilata el hierro.", en: "The Eiffel Tower can grow about six inches in summer, because heat makes iron expand.", pt: "A Torre Eiffel pode crescer uns 15 centímetros no verão, porque o calor dilata o ferro." },
  { es: "Los wómbats hacen caca en forma de cubo.", en: "Wombats have cube-shaped poop.", pt: "Os vombates fazem cocô em forma de cubo." },
  { es: "Los flamencos son rosados por lo que comen: de pequeños son grises.", en: "Flamingos are pink because of what they eat: they start out gray.", pt: "Os flamingos são cor-de-rosa por causa do que comem: quando filhotes, são cinzentos." },
  { es: "Una nube de algodón normalita pesa unas 500 toneladas. Flota porque ese peso está repartido en gotitas muy pequeñas.", en: "An ordinary fluffy cloud weighs about 500 tons. It floats because that weight is spread over tiny droplets.", pt: "Uma nuvem comum, dessas de algodão, pesa umas 500 toneladas. Flutua porque esse peso está espalhado em gotinhas minúsculas." },
  { es: "La guerra más corta de la historia duró menos de una hora: fue entre el Reino Unido y Zanzíbar, en 1896.", en: "The shortest war in history lasted less than an hour: Britain against Zanzibar, in 1896.", pt: "A guerra mais curta da história durou menos de uma hora: Reino Unido contra Zanzibar, em 1896." },
  { es: "Las huellas dactilares de los koalas se parecen tanto a las nuestras que cuesta distinguirlas al microscopio.", en: "Koala fingerprints are so much like ours that they're hard to tell apart under a microscope.", pt: "As impressões digitais dos coalas são tão parecidas com as nossas que é difícil distinguir no microscópio." },
  { es: "El corazón de una ballena azul pesa unos 180 kilos.", en: "A blue whale's heart weighs about 400 pounds.", pt: "O coração de uma baleia-azul pesa uns 180 quilos." },
  { es: "La miel bien cerrada casi no se echa a perder: tiene tan poca agua que las bacterias no pueden crecer.", en: "Honey in a sealed jar hardly ever spoils: it has so little water that bacteria can't grow.", pt: "O mel bem fechado quase não estraga: tem tão pouca água que as bactérias não conseguem crescer." },
  { es: "Rusia tiene once husos horarios: cuando en un extremo se acuestan, en el otro se están levantando.", en: "Russia has eleven time zones: when one end is going to bed, the other is getting up.", pt: "A Rússia tem onze fusos horários: quando numa ponta vão dormir, na outra estão acordando." },
  { es: "Una hormiga puede cargar entre 10 y 50 veces su propio peso.", en: "An ant can carry between 10 and 50 times its own weight.", pt: "Uma formiga consegue carregar entre 10 e 50 vezes o próprio peso." },
  { es: "Las nutrias marinas a veces duermen agarradas de la mano para no separarse con la corriente.", en: "Sea otters sometimes hold hands while they sleep so they don't drift apart.", pt: "As lontras-marinhas às vezes dormem de mãos dadas para a correnteza não separá-las." },
];

export const RIDDLES: Record<Lang, Array<{ q: string; a: string; ok: RegExp }>> = {
  es: [
    { q: "Cuanto más le quitas, más grande es. ¿Qué es?", a: "Un agujero.", ok: /\b(?:agujero|hoyo|hueco|pozo)\b/ },
    { q: "Tengo ciudades sin casas, ríos sin agua y montañas sin árboles. ¿Qué soy?", a: "Un mapa.", ok: /\bmapa\b/ },
    { q: "Se moja mientras seca. ¿Qué es?", a: "La toalla.", ok: /\btoalla\b/ },
    { q: "Tiene dientes y no come. ¿Qué es?", a: "El peine.", ok: /\b(?:peine|peineta|serrucho|sierra)\b/ },
    { q: "Tiene agujas y no cose. ¿Qué es?", a: "El reloj.", ok: /\breloj\b/ },
    { q: "Vuelo de noche, duermo de día y nunca verás plumas en el ala mía. ¿Quién soy?", a: "El murciélago.", ok: /\bmurcielago\b/ },
    { q: "Blanco por dentro, verde por fuera. Si quieres que te lo diga, espera. ¿Qué es?", a: "La pera.", ok: /\bpera\b/ },
    { q: "Va por el mundo sin moverse de su esquina. ¿Qué es?", a: "Un sello de correos, o estampilla.", ok: /\b(?:sello|estampilla|timbre)\b/ },
    { q: "Todos lo tienen, y los demás lo usan más que tú. ¿Qué es?", a: "Tu nombre.", ok: /\bnombre\b/ },
    { q: "Siempre está por llegar y nunca llega. ¿Qué es?", a: "Mañana.", ok: /\b(?:manana|futuro)\b/ },
  ],
  en: [
    { q: "The more you take away from it, the bigger it gets. What is it?", a: "A hole.", ok: /\bhole\b/ },
    { q: "I have cities with no houses, rivers with no water and forests with no trees. What am I?", a: "A map.", ok: /\bmap\b/ },
    { q: "What gets wetter the more it dries?", a: "A towel.", ok: /\btowel\b/ },
    { q: "What has hands but can't clap?", a: "A clock.", ok: /\b(?:clock|watch)\b/ },
    { q: "What travels the world and stays in its corner?", a: "A stamp.", ok: /\bstamp\b/ },
    { q: "It belongs to you, but everyone else uses it more. What is it?", a: "Your name.", ok: /\bname\b/ },
    { q: "What has a neck but no head?", a: "A bottle.", ok: /\bbottle\b/ },
    { q: "What is always coming but never arrives?", a: "Tomorrow.", ok: /\b(?:tomorrow|future)\b/ },
    { q: "What has teeth but can't bite?", a: "A comb.", ok: /\b(?:comb|saw|zipper)\b/ },
    { q: "What can you catch but never throw?", a: "A cold.", ok: /\bcold\b/ },
  ],
  pt: [
    { q: "Quanto mais se tira, maior fica. O que é?", a: "Um buraco.", ok: /\bburaco\b/ },
    { q: "Tenho cidades sem casas, rios sem água e montanhas sem árvores. O que sou?", a: "Um mapa.", ok: /\bmapa\b/ },
    { q: "O que fica mais molhado quanto mais seca?", a: "A toalha.", ok: /\btoalha\b/ },
    { q: "O que é, o que é: tem dentes e não come?", a: "O pente.", ok: /\b(?:pente|serrote|alho)\b/ },
    { q: "O que é, o que é: cai em pé e corre deitado?", a: "A chuva.", ok: /\bchuva\b/ },
    { q: "O que é, o que é: dá a volta ao mundo sem sair do canto?", a: "O selo.", ok: /\bselo\b/ },
    { q: "É seu, mas os outros usam mais do que você. O que é?", a: "O seu nome.", ok: /\bnome\b/ },
    { q: "O que é, o que é: tem pescoço e não tem cabeça?", a: "A garrafa.", ok: /\bgarrafa\b/ },
    { q: "O que é que está sempre para chegar e nunca chega?", a: "O amanhã.", ok: /\b(?:amanha|futuro)\b/ },
    { q: "O que é, o que é: tem coroa e não é rei?", a: "O abacaxi.", ok: /\babacaxi\b/ },
  ],
};

export const TWISTERS: Record<Lang, string[]> = {
  es: [
    "Tres tristes tigres tragaban trigo en un trigal.",
    "Pablito clavó un clavito. ¿Qué clavito clavó Pablito?",
    "El cielo está enladrillado, ¿quién lo desenladrillará? El desenladrillador que lo desenladrille, buen desenladrillador será.",
    "Pancha plancha con cuatro planchas. ¿Con cuántas planchas plancha Pancha?",
    "Erre con erre cigarro, erre con erre barril; rápido ruedan las ruedas, las ruedas del ferrocarril.",
    "Cuando cuentes cuentos, cuenta cuántos cuentos cuentas, porque si no cuentas cuántos cuentos cuentas, nunca sabrás cuántos cuentos cuentas tú.",
  ],
  en: [
    "She sells seashells by the seashore.",
    "Peter Piper picked a peck of pickled peppers. How many pickled peppers did Peter Piper pick?",
    "How much wood would a woodchuck chuck if a woodchuck could chuck wood?",
    "Six slippery snails slid slowly seaward.",
    "Red lorry, yellow lorry, red lorry, yellow lorry.",
    "A big black bug bit a big black bear.",
  ],
  pt: [
    "O rato roeu a roupa do rei de Roma.",
    "Três pratos de trigo para três tigres tristes.",
    "A aranha arranha a rã. A rã arranha a aranha. Nem a aranha arranha a rã, nem a rã arranha a aranha.",
    "O tempo perguntou ao tempo quanto tempo o tempo tem. O tempo respondeu ao tempo que o tempo tem tanto tempo quanto tempo o tempo tem.",
    "Casa suja, chão sujo.",
    "Num ninho de mafagafos há sete mafagafinhos. Quem os desmafagafizar, bom desmafagafizador será.",
  ],
};

export const POEMS: Record<Lang, string[]> = {
  es: [
    "Guardo tu voz en un bolsillo,\nsin nubes, sin cables, sin prisa.\nSi el mundo se queda sin señal,\naquí te queda una brisa.",
    "La lluvia no pide permiso,\ntoca la ventana y se va.\nDeja un olor a tierra nueva\ny ganas de volver a empezar.",
    "Hay días de paso corto\ny días de andar sin fin.\nLos dos llevan a la noche,\nlos dos te traen aquí.",
  ],
  en: [
    "I keep a small light in your pocket,\nno towers, no wires, no sky.\nWhen all of the signals go quiet,\nit stays, and it doesn't ask why.",
    "The rain never waits to be asked in,\nit taps on the window and goes.\nIt leaves us the smell of new garden\nand a drop at the tip of a rose.",
    "Some days are a walk to the corner,\nsome days are a road with no bend.\nThe night puts them both in one drawer\nand hands you a morning again.",
  ],
  pt: [
    "Guardo uma luz no teu bolso,\nsem nuvem, sem fio, sem pressa.\nSe o mundo ficar sem sinal,\na luz continua acesa.",
    "A chuva não pede licença,\nbate na janela e se vai.\nDeixa um cheiro de terra nova\ne a vontade de ir mais.",
    "Há dias de passo curto\ne dias de andar sem fim.\nOs dois terminam na noite,\nos dois te trazem a mim.",
  ],
};

export const STORIES: Record<Lang, string[]> = {
  es: [
    "El faro que tenía miedo a la oscuridad\n\nHabía una vez un faro que, cada noche, cerraba los ojos. «Está muy oscuro», decía. Un barquito perdido le gritó desde el mar: «¡No te veo!». El faro abrió un ojo, solo uno, y su luz tocó el agua. El barquito giró hacia ella. Abrió el otro, y aparecieron las rocas, y el barquito las esquivó. Cuando llegó a la orilla, el marinero dijo: «Gracias por ver por mí». El faro miró alrededor. La oscuridad seguía ahí, pero ahora tenía un barco, un marinero y un camino de luz en medio. Desde entonces no cierra los ojos. No porque ya no tenga miedo, sino porque alguien puede estar buscando el camino.",
    "La semilla con prisa\n\nUna semilla quería ser árbol antes del viernes. Empujó tan fuerte que salió torcida. «Mañana será», dijo el sol. «Mañana será», dijo la lluvia. La semilla se enojó y dejó de crecer un día entero. No pasó nada. Al siguiente estiró una raíz, solo por aburrimiento, y encontró agua. Luego estiró una hoja y encontró luz. Dejó de contar los días. Una mañana, un pájaro se posó en ella y le dijo: «Qué buen árbol». La semilla miró hacia abajo y vio que era verdad. «¿Qué día es hoy?», preguntó. «Viernes», dijo el pájaro.",
    "El robot que coleccionaba silencios\n\nEn una casa vivía un robot pequeño que guardaba silencios en frascos. Tenía el silencio de la nieve, el de antes de una sorpresa y el de un abrazo largo. Un día, la niña de la casa llegó llorando. El robot buscó en sus frascos: ninguno servía. Entonces hizo algo que no sabía hacer: se sentó a su lado y no dijo nada. Al rato, la niña apoyó la cabeza en él. «Gracias por escucharme», dijo. El robot abrió un frasco vacío y guardó ese silencio. Le puso una etiqueta: el mejor.",
  ],
  en: [
    "The Lighthouse That Was Afraid of the Dark\n\nOnce there was a lighthouse that closed its eyes every night. “It's too dark,” it said. A little lost boat called from the sea: “I can't see you!” The lighthouse opened one eye, just one, and its light touched the water. The boat turned toward it. It opened the other, and there were the rocks, and the boat slipped past them. At the shore the sailor said, “Thank you for seeing for me.” The lighthouse looked around. The dark was still there, but now it had a boat, a sailor and a path of light in the middle. It hasn't closed its eyes since. Not because it stopped being afraid, but because somebody might be looking for the way.",
    "The Seed in a Hurry\n\nA seed wanted to be a tree by Friday. It pushed so hard that it came up crooked. “Tomorrow, then,” said the sun. “Tomorrow, then,” said the rain. The seed got cross and stopped growing for a whole day. Nothing happened. The next day it stretched out a root, only because it was bored, and found water. Then it stretched out a leaf and found light. It stopped counting days. One morning a bird landed on it and said, “What a fine tree.” The seed looked down and saw that it was true. “What day is it?” it asked. “Friday,” said the bird.",
    "The Robot That Collected Silences\n\nIn a house there lived a small robot that kept silences in jars. It had the silence of snow, the one just before a surprise, and the one inside a long hug. One day the girl of the house came home crying. The robot looked through its jars: none of them would do. So it did something it didn't know how to do. It sat down next to her and said nothing. After a while the girl leaned her head on it. “Thanks for listening,” she said. The robot opened an empty jar and kept that silence. The label says: the best one.",
  ],
  pt: [
    "O farol que tinha medo do escuro\n\nEra uma vez um farol que, toda noite, fechava os olhos. «Está muito escuro», dizia. Um barquinho perdido gritou do mar: «Não estou te vendo!». O farol abriu um olho, só um, e sua luz tocou a água. O barquinho virou na direção dela. Abriu o outro, e apareceram as pedras, e o barquinho desviou. Quando chegou à praia, o marinheiro disse: «Obrigado por enxergar por mim». O farol olhou em volta. O escuro continuava ali, mas agora tinha um barco, um marinheiro e um caminho de luz no meio. Desde então ele não fecha os olhos. Não porque perdeu o medo, mas porque alguém pode estar procurando o caminho.",
    "A semente com pressa\n\nUma semente queria ser árvore antes de sexta-feira. Empurrou com tanta força que saiu torta. «Fica para amanhã», disse o sol. «Fica para amanhã», disse a chuva. A semente ficou brava e parou de crescer um dia inteiro. Não aconteceu nada. No dia seguinte esticou uma raiz, só de tédio, e encontrou água. Depois esticou uma folha e encontrou luz. Parou de contar os dias. Uma manhã, um passarinho pousou nela e disse: «Que bela árvore». A semente olhou para baixo e viu que era verdade. «Que dia é hoje?», perguntou. «Sexta-feira», disse o passarinho.",
    "O robô que colecionava silêncios\n\nNuma casa vivia um robô pequeno que guardava silêncios em potes. Tinha o silêncio da neve, o de antes de uma surpresa e o de um abraço demorado. Um dia, a menina da casa chegou chorando. O robô procurou nos potes: nenhum servia. Então fez uma coisa que não sabia fazer: sentou ao lado dela e não disse nada. Depois de um tempo, a menina encostou a cabeça nele. «Obrigada por me ouvir», disse. O robô abriu um pote vazio e guardou aquele silêncio. Colou uma etiqueta: o melhor.",
  ],
};

export type TalkKind = "joke" | "fact" | "riddle" | "twister" | "poem" | "story";

/** Lo último que se dio de cada cosa, para no repetir. Vive en memoria. */
const recent = new Map<string, number[]>();
let riddle: { a: string; ok: RegExp; lang: Lang; at: number } | null = null;

export function resetTalk(): void {
  recent.clear();
  riddle = null;
}

function pickNew(key: string, n: number, ctx: InstantCtx): number {
  const seen = recent.get(key) ?? [];
  const free = Array.from({ length: n }, (_, i) => i).filter((i) => !seen.includes(i));
  const pool = free.length ? free : Array.from({ length: n }, (_, i) => i).filter((i) => i !== seen[seen.length - 1]);
  const i = pool[Math.floor((ctx.random ?? Math.random)() * pool.length)] ?? 0;
  recent.set(key, free.length ? [...seen, i] : [i]);
  return i;
}

export function talkAnswer(kind: TalkKind, ctx: InstantCtx, l: Lang): string {
  const k = `${kind}-${l}`;
  if (kind === "fact") return FACTS[pickNew(k, FACTS.length, ctx)][l];
  if (kind === "riddle") {
    const r = RIDDLES[l][pickNew(k, RIDDLES[l].length, ctx)];
    riddle = { a: r.a, ok: r.ok, lang: l, at: ctx.now.getTime() };
    return `${r.q}\n\n${tr(l, "Dime tu respuesta, o «me rindo» para verla.", "Tell me your answer, or say “I give up” to see it.", "Diga a sua resposta, ou «desisto» para ver.")}`;
  }
  const list = { joke: JOKES, twister: TWISTERS, poem: POEMS, story: STORIES }[kind][l];
  return list[pickNew(k, list.length, ctx)];
}

const GIVE_UP: Record<Lang, RegExp> = {
  es: /^(?:me rindo|no (?:lo )?se|ni idea|(?:dime|di|cual es) la respuesta|(?:la )?respuesta|cual es|que es|dimelo|no tengo idea|ya dimela)$/,
  en: /^(?:i give up|i dont know|no idea|idk|(?:tell me |whats |what is )?the answer|answer|what is it|tell me)$/,
  pt: /^(?:desisto|(?:eu )?nao sei|sei la|(?:diga|qual e) a resposta|(?:a )?resposta|o que e|me diga)$/,
};

/** La respuesta a la adivinanza que NIDO acaba de poner (vale diez minutos). */
export function riddleReply(p: string, now: Date): { text: string; lang: Lang } | null {
  if (!riddle || now.getTime() - riddle.at > 10 * 60_000) return null;
  const r = riddle;
  const l = r.lang;
  if (GIVE_UP[l].test(p)) {
    riddle = null;
    return { lang: l, text: `${r.a} ${tr(l, "¿Otra? Dime «otra adivinanza».", "Another one? Say “another riddle”.", "Mais uma? Diga «outra adivinha».")}` };
  }
  // Un intento corto: acierta o sigue abierta. Un mensaje largo es otra cosa.
  if (p.split(" ").length > 5 || /\d/.test(p)) return null;
  if (r.ok.test(p)) {
    riddle = null;
    return { lang: l, text: `${tr(l, "¡Eso es!", "That's it!", "Isso mesmo!")} ${r.a} ${tr(l, "¿Otra? Dime «otra adivinanza».", "Another one? Say “another riddle”.", "Mais uma? Diga «outra adivinha».")}` };
  }
  // Solo se dice «no es eso» si tiene forma de intento: artículo y nombre
  // («un peine», «es la luna»). «Ayúdame» o «me duele» no son un intento.
  const guess = {
    es: /^(?:es |creo que es |sera )?(?:un|una|el|la|los|las) [a-z]{3,}(?: (?:de|del) [a-z]+)?$/,
    en: /^(?:is it |its |it is |i think its )?(?:a|an|the) [a-z]{3,}(?: [a-z]+)?$/,
    pt: /^(?:e |eu acho que e |sera )?(?:um|uma|o|a|os|as) [a-z]{3,}(?: d[eoa] [a-z]+)?$/,
  }[l];
  if (guess.test(p)) return { lang: l, text: tr(l, "No es eso. Piénsalo otra vez, o dime «me rindo».", "Not quite. Have another go, or say “I give up”.", "Não é isso. Pense mais um pouco, ou diga «desisto».") };
  return null;
}
