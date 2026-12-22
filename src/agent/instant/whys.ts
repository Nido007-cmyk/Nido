/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * whys.ts (respuestas al momento): los «¿por qué…?» de todos los días. El
 * modelo pequeño los contestaba mal («el cielo se ve azul debido a la luz de la
 * Tierra», tablet emulada, 2026-12-22) y tardaba minutos: tienen una explicación
 * conocida, así que está escrita. Lo que la ciencia no ha cerrado se dice.
 */
import type { Lang } from "./text";

interface Why {
  id: string;
  /** Lo que va detrás de «por qué»; se compara entero. */
  q: Record<Lang, string>;
  text: Record<Lang, string>;
}

const W = (id: string, es: string, en: string, pt: string, tes: string, ten: string, tpt: string): Why => ({ id, q: { es, en, pt }, text: { es: tes, en: ten, pt: tpt } });

export const WHYS: Why[] = [
  // ── el cielo ──
  W("skyBlue", "(?:el )?cielo (?:es|se ve|esta|es de color) (?:de color )?azul|(?:es|se ve) azul el cielo", "(?:is )?(?:the )?sky (?:is |looks? )?(?:so )?blue|does the sky look blue", "(?:o )?ceu (?:e|parece|fica|esta) azul",
    "Porque el aire desvía mucho más la luz azul que la roja. La luz del Sol trae todos los colores; al chocar con las moléculas del aire, el azul rebota en todas direcciones y nos llega desde todo el cielo. El violeta se desvía aún más, pero el Sol manda menos y nuestros ojos lo ven peor.",
    "Because air scatters blue light much more than red. Sunlight carries every color; when it hits the air's molecules, the blue bounces in all directions and reaches us from the whole sky. Violet scatters even more, but the Sun sends less of it and our eyes see it less well.",
    "Porque o ar desvia muito mais a luz azul do que a vermelha. A luz do Sol traz todas as cores; ao bater nas moléculas do ar, o azul se espalha em todas as direções e chega até nós do céu inteiro. O violeta se desvia ainda mais, mas o Sol manda menos dele e nossos olhos o veem pior."),
  W("sunset", "(?:el )?(?:atardecer|cielo|sol)(?: del atardecer)? (?:es|se ve|se pone|esta) (?:rojo|naranja|rojizo|anaranjado)(?: (?:al (?:atardecer|amanecer)|en la tarde|por la tarde))?|(?:los )?atardeceres son (?:rojos|naranjas)", "(?:is |are )?(?:the )?(?:sunsets?|sky|sun) (?:is |are |turns? )?(?:red|orange)(?: at (?:sunset|sunrise|dusk))?", "(?:o )?(?:por do sol|ceu|sol) (?:e|fica|esta) (?:vermelho|laranja|alaranjado)(?: (?:no fim da tarde|ao entardecer|de tarde))?",
    "Porque al atardecer la luz del Sol cruza mucho más aire antes de llegar a ti. Por el camino, el azul se va desviando y se pierde; lo que queda es el naranja y el rojo.",
    "Because at sunset the Sun's light crosses much more air before it reaches you. Along the way the blue is scattered out, and what's left is orange and red.",
    "Porque no pôr do sol a luz atravessa muito mais ar antes de chegar até você. No caminho o azul vai se desviando e se perde; o que sobra é o laranja e o vermelho."),
  W("night", "(?:es de|hay|existe la|se hace de) noche|(?:hay|existen?) (?:el )?dia y (?:la )?noche", "(?:is )?(?:it )?(?:there |do we have |get )?(?:day and night|night|dark at night)", "(?:existe a|ha|e de|fica de) noite|(?:existem?|ha) (?:o )?dia e (?:a )?noite",
    "Porque la Tierra gira sobre sí misma. Es de día en la mitad que mira al Sol y de noche en la otra, y da la vuelta completa en 24 horas.",
    "Because the Earth spins. It's day on the half facing the Sun and night on the other half, and it goes all the way around in 24 hours.",
    "Porque a Terra gira em torno de si mesma. É dia na metade virada para o Sol e noite na outra, e ela dá a volta completa em 24 horas."),
  W("seasons", "(?:hay|existen|cambian las) (?:las )?(?:4 |cuatro )?estaciones(?: del ano)?|hace (?:mas )?(?:calor en verano|frio en invierno)", "(?:are there|do we have|do) (?:the )?(?:4 |four )?seasons(?: change)?|(?:is )?(?:it )?(?:is )?(?:hot(?:ter)? in (?:the )?summer|cold(?:er)? in (?:the )?winter)", "(?:existem|ha|mudam) (?:as )?(?:4 |quatro )?estacoes(?: do ano)?|faz (?:mais )?(?:calor no verao|frio no inverno)",
    "Porque la Tierra va inclinada. Medio año el hemisferio norte se inclina hacia el Sol: le da más de frente y los días son más largos, y es verano; mientras, en el sur es invierno. No es por la distancia: la Tierra pasa más cerca del Sol a principios de enero.",
    "Because the Earth is tilted. For half the year the northern half leans toward the Sun: the light hits it more directly and days are longer, so it's summer, while the southern half has winter. It isn't about distance: the Earth is closest to the Sun in early January.",
    "Porque a Terra é inclinada. Durante meio ano o hemisfério norte se inclina para o Sol: a luz bate mais de frente e os dias são mais longos, e é verão; enquanto isso, no sul é inverno. Não é pela distância: a Terra passa mais perto do Sol no começo de janeiro."),
  W("moonPhases", "(?:la )?luna (?:cambia(?: de forma)?|tiene fases)|(?:hay|existen) (?:las )?fases (?:de la luna|lunares)|cambia (?:de forma )?la luna", "(?:does |the )?(?:the )?moon (?:change(?:s)?(?: shape)?|ha(?:s|ve) phases)", "(?:a )?lua (?:muda(?: de forma)?|tem fases)",
    "La Luna no cambia: siempre tiene la mitad iluminada por el Sol. Como da la vuelta a la Tierra en un mes, vemos a veces toda esa mitad (luna llena), a veces un trozo y a veces nada (luna nueva).",
    "The Moon doesn't change: the Sun always lights half of it. As it goes around the Earth each month, we see all of that half (full moon), part of it, or none (new moon).",
    "A Lua não muda: o Sol sempre ilumina metade dela. Como ela dá a volta na Terra em um mês, às vezes vemos essa metade inteira (lua cheia), às vezes um pedaço e às vezes nada (lua nova)."),
  W("tides", "(?:hay|existen|se producen|suben|sube) (?:las |la )?mareas?|(?:sube y baja (?:la marea|el mar)|(?:la marea|el mar) sube y baja)", "(?:are there |do we have |do )?(?:the )?tides?(?: (?:happen|exist|rise|change))?|does the tide (?:rise|change|go in and out)", "(?:existem|ha|acontecem) (?:as )?mares|(?:a mare|o mar) sobe e desce",
    "Sobre todo por la Luna. Su gravedad tira más del agua del lado que tiene cerca y menos de la del lado contrario, y el mar se abulta en los dos. Como la Tierra gira, cada costa pasa por esos abultamientos, casi siempre dos veces al día. El Sol también ayuda, con algo menos de la mitad de fuerza.",
    "Mostly because of the Moon. Its gravity pulls harder on the water on the near side and less on the far side, so the sea bulges on both. As the Earth spins, each coast passes through those bulges, usually twice a day. The Sun helps too, with a bit less than half the strength.",
    "Principalmente por causa da Lua. A gravidade dela puxa mais a água do lado próximo e menos a do lado oposto, e o mar se eleva nos dois. Como a Terra gira, cada costa passa por essas elevações, quase sempre duas vezes por dia. O Sol também ajuda, com um pouco menos da metade da força."),
  W("starsTwinkle", "(?:titilan|parpadean|centellean) las estrellas|las estrellas (?:titilan|parpadean|centellean)", "do (?:the )?stars twinkle|stars twinkle", "(?:as )?estrelas (?:piscam|cintilam)|piscam as estrelas",
    "Es culpa de nuestro aire. Una estrella está tan lejos que se ve como un punto, y las capas de aire en movimiento desvían su luz un poco todo el tiempo. Los planetas casi no parpadean porque se ven algo más grandes.",
    "It's our air. A star is so far away that it looks like a single point, and moving layers of air bend its light a little this way and that all the time. Planets hardly twinkle because they look slightly bigger.",
    "É culpa do nosso ar. Uma estrela está tão longe que parece um ponto, e as camadas de ar em movimento desviam a luz dela um pouquinho o tempo todo. Os planetas quase não piscam porque parecem um pouco maiores."),
  W("starsShine", "brillan las estrellas|las estrellas brillan", "do (?:the )?stars shine|(?:are )?stars (?:are )?bright", "(?:as )?estrelas brilham|brilham as estrelas",
    "Porque son bolas enormes de gas muy caliente, como el Sol. En su centro hay tanta presión que los átomos de hidrógeno se juntan y forman helio, y eso suelta muchísima energía, que sale como luz y calor.",
    "Because they're huge balls of very hot gas, like the Sun. The pressure in the middle is so high that hydrogen atoms join to make helium, which releases an enormous amount of energy that leaves as light and heat.",
    "Porque são bolas enormes de gás muito quente, como o Sol. No centro há tanta pressão que os átomos de hidrogênio se juntam e formam hélio, e isso solta muitíssima energia, que sai como luz e calor."),
  // ── el tiempo ──
  W("rain", "llueve|cae (?:la )?lluvia", "does it rain|it rains|rain falls", "chove|cai (?:a )?chuva",
    "El Sol evapora agua del mar, los ríos y las plantas. Ese vapor sube, se enfría y forma gotitas: las nubes. Cuando las gotas o los cristales de hielo crecen y pesan demasiado, caen.",
    "The Sun evaporates water from the sea, rivers and plants. That vapor rises, cools and forms tiny droplets: clouds. When the drops or ice crystals grow too heavy, they fall.",
    "O Sol evapora a água do mar, dos rios e das plantas. Esse vapor sobe, esfria e forma gotinhas: as nuvens. Quando as gotas ou os cristais de gelo crescem e pesam demais, caem."),
  W("thunder", "(?:truena|hay truenos|suenan? (?:los truenos|el trueno)|hay (?:rayos|relampagos)(?: y truenos)?)|(?:el trueno (?:suena|llega) despues(?: del rayo)?)", "(?:is there |does )?(?:thunder|lightning)(?: and (?:thunder|lightning))?(?: (?:happen|come after lightning))?|does it thunder", "(?:troveja|ha trovoes|ha (?:raios|relampagos)(?: e trovoes)?)|o trovao (?:soa|vem) depois(?: do raio)?",
    "Dentro de la nube chocan hielo y granizo y se cargan de electricidad, hasta que salta una chispa enorme: el rayo. Calienta el aire de golpe a unos 30 000 °C, el aire estalla y eso es el trueno. Lo oyes después porque la luz llega casi al instante y el sonido tarda unos 3 segundos por kilómetro.",
    "Inside the cloud, ice and hail collide and build up electric charge until a huge spark jumps: lightning. It heats the air to around 50,000 °F at once, the air bursts outward, and that's thunder. You hear it later because light arrives almost instantly and sound takes about 5 seconds per mile.",
    "Dentro da nuvem, gelo e granizo se chocam e se carregam de eletricidade, até que salta uma faísca enorme: o raio. Ele aquece o ar de repente a uns 30 mil °C, o ar estoura e isso é o trovão. Você o ouve depois porque a luz chega quase na hora e o som leva uns 3 segundos por quilômetro."),
  W("cloudsWhite", "(?:las )?nubes son (?:blancas|grises|negras)(?: a veces)?", "(?:are )?(?:the )?clouds (?:are )?(?:white|gray|grey|dark)", "(?:as )?nuvens sao (?:brancas|cinzas|escuras|pretas)",
    "Las gotitas de una nube desvían todos los colores por igual, y todos juntos dan blanco. Cuando la nube es muy gruesa deja pasar poca luz, y por debajo la vemos gris.",
    "A cloud's droplets scatter every color equally, and all the colors together make white. When a cloud is very thick, little light gets through, so it looks gray from below.",
    "As gotinhas de uma nuvem espalham todas as cores por igual, e todas juntas dão branco. Quando a nuvem é muito grossa, passa pouca luz, e por baixo a vemos cinza."),
  W("rainbowWhy", "(?:sale|aparece|se forma|hay) (?:el |un )?arco ?iris|se forman los arco ?iris", "(?:is there |does |do )?(?:a |the )?rainbows? (?:appear|form|happen)?|are there rainbows", "(?:aparece|se forma|ha) (?:o |um )?arco[ -]iris|o arco[ -]iris (?:aparece|se forma)",
    "Cada gota de lluvia hace de espejo y de prisma: la luz del Sol entra, se separa en colores, rebota al fondo y sale. Cada color sale con un ángulo un poco distinto, y por eso los ves en franjas. Para verlo, ponte de espaldas al Sol.",
    "Each raindrop works as a mirror and a prism: sunlight goes in, splits into colors, bounces off the back and comes out. Each color leaves at a slightly different angle, so you see bands. To spot one, stand with your back to the Sun.",
    "Cada gota de chuva funciona como espelho e prisma: a luz do Sol entra, se separa em cores, reflete no fundo e sai. Cada cor sai com um ângulo um pouco diferente, e por isso você vê faixas. Para ver um, fique de costas para o Sol."),
  // ── el agua y la tierra ──
  W("seaSalty", "(?:el )?(?:mar|agua (?:del|de) mar|oceano) (?:es|esta|tiene) (?:tan )?(?:salad[ao]|sal)|es salad[ao] (?:el mar|el agua del mar)", "(?:is )?(?:the )?(?:sea|ocean|sea ?water)(?: water)? (?:is )?(?:so )?salty", "(?:o |a )?(?:mar|agua do mar|oceano) (?:e|tem) (?:tao )?(?:salgad[ao]|sal)",
    "La lluvia desgasta las rocas y los ríos llevan al mar las sales que se sueltan; también salen del fondo, en los volcanes y las fuentes calientes. El agua se evapora, pero la sal se queda. Tras miles de millones de años, hay unos 35 gramos en cada litro.",
    "Rain wears down rocks, and rivers carry the salts to the sea; more comes from the seafloor, through volcanoes and hot vents. Water evaporates but the salt stays behind. After billions of years, sea water is about 3.5% salt.",
    "A chuva desgasta as rochas e os rios levam para o mar os sais que se soltam; outros saem do fundo, nos vulcões e nas fontes quentes. A água evapora, mas o sal fica. Depois de bilhões de anos, há uns 35 gramas em cada litro."),
  W("seaBlue", "(?:el )?(?:mar|agua|oceano) (?:es|se ve) azul|es azul el mar", "(?:is )?(?:the )?(?:sea|ocean|water) (?:is |looks? )?blue", "(?:o |a )?(?:mar|agua|oceano) (?:e|parece) azul",
    "Porque el agua absorbe la luz roja mucho más que la azul. En un vaso no se nota, pero en muchos metros de agua solo vuelve el azul. El reflejo del cielo también ayuda.",
    "Because water absorbs red light far more than blue. You can't tell in a glass, but through many feet of water only the blue comes back. The reflection of the sky helps too.",
    "Porque a água absorve a luz vermelha muito mais que a azul. Num copo não se nota, mas em muitos metros de água só o azul volta. O reflexo do céu também ajuda."),
  W("iceFloats", "(?:el )?hielo flota(?: en el agua)?|flota el hielo", "(?:does )?ice floats?(?: (?:on|in) water)?", "(?:o )?gelo (?:flutua|boia)(?: na agua)?",
    "Porque al congelarse el agua ocupa más sitio: sus moléculas se ordenan dejando huecos, y el hielo pesa un 8 % menos que el mismo volumen de agua. Por eso también revienta una botella llena en el congelador.",
    "Because water takes up more room when it freezes: its molecules line up with gaps between them, so ice is about 8% lighter than the same volume of water. That's also why a full bottle bursts in the freezer.",
    "Porque a água ocupa mais espaço ao congelar: as moléculas se organizam deixando vãos, e o gelo pesa uns 8 % menos que o mesmo volume de água. Por isso também uma garrafa cheia estoura no congelador."),
  W("shipsFloat", "(?:los |el )?(?:barcos?|buques?) (?:de (?:metal|acero|hierro) )?(?:no se hunden?|flotan?)|flotan los barcos", "(?:do |does )?(?:a )?(?:ships?|boats?|metal ships?|steel ships?)(?: (?:dont|do not))? (?:float|sink)", "(?:os |o )?(?:navios?|barcos?) (?:flutuam?|boiam?|nao afundam?)",
    "Porque el casco está lleno de aire. Un barco se hunde solo hasta apartar una cantidad de agua que pesa lo mismo que él, y entonces el agua lo sostiene. Una bola del mismo acero aparta muy poca agua, y se va al fondo.",
    "Because the hull is full of air. A ship sinks only until it has pushed aside water weighing as much as it does, and then the water holds it up. A solid ball of the same steel pushes aside very little water, and goes to the bottom.",
    "Porque o casco está cheio de ar. Um navio afunda só até afastar uma quantidade de água que pesa o mesmo que ele, e aí a água o sustenta. Uma bola do mesmo aço afasta muito pouca água, e vai para o fundo."),
  W("earthquakes", "(?:tiembla la tierra|la tierra tiembla|hay (?:temblores|terremotos|sismos)|ocurren los (?:temblores|terremotos|sismos)|se producen los (?:terremotos|sismos))", "(?:do |are there )?earthquakes(?: happen| occur)?|does the (?:earth|ground) shake", "(?:ha|acontecem|ocorrem) (?:os )?(?:terremotos|tremores)|a terra treme",
    "La corteza de la Tierra está partida en placas que se mueven unos centímetros al año. En los bordes se traban y van juntando fuerza durante años; cuando la roca cede, se suelta de golpe. Nadie puede decir todavía qué día habrá uno.",
    "The Earth's crust is broken into plates that move an inch or two a year. At the edges they get stuck and strain builds up for years; when the rock gives way, it's released all at once. Nobody can say yet which day one will come.",
    "A crosta da Terra é dividida em placas que se movem alguns centímetros por ano. Nas bordas elas travam e vão juntando força durante anos; quando a rocha cede, tudo se solta de uma vez. Ninguém consegue dizer ainda em que dia haverá um."),
  W("planesFly", "(?:vuelan? (?:los aviones|un avion)|(?:los )?aviones vuelan)", "(?:do |does )?(?:a |an )?(?:air)?planes? (?:can )?(?:fly|stay up)|do airplanes fly", "(?:os )?avioes voam|voam os avioes",
    "Los motores lo empujan hacia delante y las alas desvían el aire hacia abajo. Al empujar aire hacia abajo, el aire empuja el ala hacia arriba. Con bastante velocidad, ese empuje iguala el peso del avión.",
    "The engines push it forward and the wings turn the air downward. As the wing pushes air down, the air pushes the wing up. With enough speed, that push matches the plane's weight.",
    "Os motores o empurram para a frente e as asas desviam o ar para baixo. Ao empurrar ar para baixo, o ar empurra a asa para cima. Com velocidade suficiente, esse empurrão se iguala ao peso do avião."),
  // ── plantas y animales ──
  W("leavesGreen", "(?:las )?(?:plantas|hojas)(?: de los arboles)? son verdes|son verdes las (?:plantas|hojas)", "(?:are )?(?:the )?(?:plants|leaves|trees) (?:are )?green|(?:is )?grass (?:is )?green", "(?:as )?(?:plantas|folhas)(?: das arvores)? sao verdes",
    "Por la clorofila, con la que la planta atrapa la luz para hacer su alimento. Aprovecha sobre todo la luz roja y la azul; de la verde devuelve más, y es la que vemos.",
    "Because of chlorophyll, which a plant uses to catch light and make its food. It uses mostly red and blue light; it sends back more of the green, and that's what we see.",
    "Por causa da clorofila, com que a planta capta a luz para fazer seu alimento. Ela aproveita principalmente a luz vermelha e a azul; devolve mais da verde, e é essa que vemos."),
  W("leavesFall", "(?:se )?(?:les )?caen las hojas(?: (?:en otono|de los arboles))?|las hojas (?:se caen|cambian de color)(?: en otono)?", "(?:do )?(?:the )?leaves (?:fall|change colou?r|turn (?:red|yellow))(?: off)?(?: in (?:the )?(?:fall|autumn))?", "(?:as folhas (?:caem|mudam de cor)|caem as folhas)(?: no outono)?",
    "Con menos luz y más frío, a muchos árboles no les sale a cuenta mantenerlas: perderían agua y se helarían. Primero recuperan la clorofila, y sin el verde asoman los amarillos y rojos; luego cierran la unión con la rama y la hoja cae.",
    "With less light and more cold, many trees are better off without them: leaves would lose water and freeze. First the tree takes back its chlorophyll, and without the green the yellows and reds show; then it seals the stem and the leaf drops.",
    "Com menos luz e mais frio, para muitas árvores não vale a pena mantê-las: perderiam água e congelariam. Primeiro elas recuperam a clorofila, e sem o verde aparecem os amarelos e vermelhos; depois fecham a ligação com o galho e a folha cai."),
  W("catsPurr", "(?:los gatos|mi gato|el gato|un gato) ronronean?|ronronean los gatos", "(?:do |does )?(?:my )?(?:cats?|a cat) purrs?", "(?:os gatos|meu gato|o gato) ronronam?",
    "Casi siempre porque están a gusto, pero también ronronean cuando tienen miedo, están enfermos o quieren comida: parece que les calma. Si tu gato ronronea y además está decaído o no come, llévalo al veterinario.",
    "Usually because they're content, but cats also purr when they're scared, sick or want food: it seems to soothe them. If your cat purrs but is listless or not eating, take it to the vet.",
    "Quase sempre porque estão à vontade, mas também ronronam quando têm medo, estão doentes ou querem comida: parece que isso os acalma. Se o seu gato ronrona e está abatido ou não come, leve ao veterinário."),
  W("dogsTail", "(?:los perros|mi perro|el perro) mueven? la cola|mueven la cola los perros", "(?:do |does )?(?:my )?(?:dogs?|a dog) wags? (?:their|its|his|her|the) tails?", "(?:os cachorros|os caes|meu cachorro|o cachorro) (?:abanam?|balancam?) o rabo",
    "Es su manera de decir que está emocionado, y no siempre es alegría. Cola suelta con todo el cuerpo relajado: contento. Cola alta y rígida que se mueve poco: tenso, mejor no acercarse. Cola baja o entre las patas: miedo.",
    "It says the dog is stirred up, which isn't always happiness. Loose tail and relaxed body: happy. High, stiff tail with small quick wags: tense, better keep your distance. Low or tucked tail: scared.",
    "É o jeito de dizer que está agitado, e nem sempre é alegria. Rabo solto e corpo relaxado: contente. Rabo alto e rígido que mexe pouco: tenso, melhor não chegar perto. Rabo baixo ou entre as patas: medo."),
  W("dinosaurs", "(?:se extinguieron|desaparecieron|murieron) los dinosaurios|los dinosaurios se extinguieron", "did (?:the )?dinosaurs (?:die(?: out)?|go extinct|disappear)", "(?:os )?dinossauros (?:foram extintos|se extinguiram|morreram|desapareceram)",
    "Hace 66 millones de años un asteroide de unos 10 kilómetros cayó en lo que hoy es Yucatán. El polvo y el hollín taparon el Sol, hizo frío y faltó comida. Grandes erupciones en la India pudieron empeorarlo. No murieron todos: las aves descienden de ellos.",
    "66 million years ago an asteroid about 6 miles wide struck what is now Yucatán. Dust and soot blocked the Sun, it turned cold and food ran out. Huge eruptions in India may have made it worse. Not all of them died: birds descend from dinosaurs.",
    "Há 66 milhões de anos um asteroide de uns 10 quilômetros caiu onde hoje é Yucatán. A poeira e a fuligem taparam o Sol, esfriou e faltou comida. Grandes erupções na Índia podem ter piorado tudo. Nem todos morreram: as aves descendem deles."),
  // ── el cuerpo ──
  W("yawn", "(?:bostezamos|bostezo|bosteza la gente|uno bosteza|se contagian? (?:los bostezos|el bostezo))", "(?:do (?:we|i|people) yawn|(?:is |are )?yawn(?:s|ing) contagious)", "(?:a gente boceja|bocejamos|eu bocejo|(?:o )?bocejo (?:e contagioso|pega))",
    "No se sabe del todo. Pasa más al cambiar de estado, con sueño o aburrimiento, y puede servir para despejarse o para enfriar un poco el cerebro. La idea de que falta oxígeno se probó y no se sostuvo. Se contagia, sobre todo entre personas cercanas.",
    "It isn't fully known. It happens most when we change state, sleepy or bored, and may help us wake up or cool the brain a little. The idea that we lack oxygen was tested and didn't hold up. It is contagious, especially between people who are close.",
    "Não se sabe ao certo. Acontece mais quando mudamos de estado, com sono ou tédio, e pode servir para despertar ou esfriar um pouco o cérebro. A ideia de que falta oxigênio foi testada e não se confirmou. É contagioso, principalmente entre pessoas próximas."),
  W("onions", "(?:la cebolla|las cebollas|cortar cebolla|picar cebolla) (?:hacen?|nos hace|me hace|te hace) llorar|(?:lloro|lloramos|se llora|lloras) (?:al|cuando) (?:cortar|corto|picar|pico|partir|cortamos)(?: la| una)? cebollas?", "(?:do )?onions make (?:you|us|me) cry|(?:do )?(?:i|we|you) cry (?:when )?(?:cutting|i cut|chopping|you cut|we cut) onions?", "(?:a )?cebola faz (?:a gente )?chorar|(?:choro|choramos|a gente chora) (?:ao|quando) (?:cortar|corto|corta|picar)(?: a)? cebola",
    "Al cortarla se rompen sus células y se forma un gas irritante; llega a los ojos y ellos lo lavan con lágrimas. Ayuda meterla media hora en el refrigerador, usar un cuchillo bien afilado y tener el extractor puesto.",
    "Cutting breaks its cells and forms an irritating gas; it reaches your eyes and they wash it out with tears. It helps to chill the onion for half an hour, use a very sharp knife and turn on the fan.",
    "Ao cortar, as células se rompem e se forma um gás irritante; ele chega aos olhos e eles o lavam com lágrimas. Ajuda deixar meia hora na geladeira, usar uma faca bem afiada e ligar o exaustor."),
  W("dream", "sonamos|(?:uno|la gente) suena(?: cuando duerme)?|tenemos suenos", "do (?:we|i|people) (?:dream|have dreams)", "(?:sonhamos|a gente sonha|temos sonhos)",
    "Todavía no se sabe con certeza. La mayoría de los sueños más vivos llegan en la fase REM, cuando el cerebro está casi tan activo como despierto. Las ideas con más apoyo: ordenar recuerdos y digerir emociones.",
    "It still isn't known for sure. Most of the vivid dreams come in REM sleep, when the brain is almost as active as when awake. The best-supported ideas: sorting memories and working through emotions.",
    "Ainda não se sabe ao certo. A maioria dos sonhos mais vivos vem na fase REM, quando o cérebro está quase tão ativo quanto acordado. As ideias com mais apoio: organizar lembranças e digerir emoções."),
  W("sweat", "sudamos|(?:uno|la gente) suda|se suda", "do (?:we|people|humans) sweat", "(?:suamos|a gente sua|transpiramos)",
    "Para enfriarnos. El sudor se evapora y se lleva calor de la piel. Por eso el calor húmedo cansa más: con el aire lleno de agua, el sudor no se evapora.",
    "To cool down. Sweat evaporates and carries heat away from the skin. That's why humid heat feels worse: when the air is full of water, sweat can't evaporate.",
    "Para nos refrescar. O suor evapora e leva calor da pele. Por isso o calor úmido cansa mais: com o ar cheio de água, o suor não evapora."),
  // ── la casa ──
  W("popcorn", "(?:revientan?|explotan?|saltan?|estallan?) (?:las palomitas|el maiz)|(?:las palomitas|el maiz) (?:revientan?|explotan?|saltan?)", "(?:does |do )?(?:the )?popcorn pops?", "(?:a )?pipoca (?:estoura|pula)|o milho (?:estoura|vira pipoca)",
    "Cada grano guarda una gota de agua dentro de una cáscara muy dura. Hacia los 180 °C el vapor aprieta tanto que la rompe, y el almidón blando sale de golpe y se infla. Los que no revientan suelen tener la cáscara rajada o estar secos.",
    "Each kernel holds a drop of water inside a very hard shell. At about 355 °F the steam presses so hard that the shell breaks, and the soft starch bursts out and puffs up. The ones that don't pop are usually cracked or dried out.",
    "Cada grão guarda uma gota de água dentro de uma casca muito dura. Por volta de 180 °C o vapor aperta tanto que a quebra, e o amido mole sai de uma vez e infla. Os que não estouram costumam ter a casca rachada ou estar secos."),
  W("breadRises", "(?:sube|crece|leva|se infla|esponja) (?:el pan|la masa)|(?:el pan|la masa) (?:sube|crece|se infla|esponja)", "(?:does )?(?:the )?(?:bread|dough) (?:rises?|puffs? up)", "(?:o pao|a massa) cresce|cresce (?:o pao|a massa)",
    "La levadura se come los azúcares de la harina y suelta gas. El gluten, que es elástico, atrapa las burbujas y la masa se hincha. En el horno el gas se expande un poco más y el pan queda firme.",
    "Yeast eats the sugars in the flour and gives off gas. Gluten, which is stretchy, traps the bubbles and the dough swells. In the oven the gas expands a bit more and the bread sets.",
    "O fermento come os açúcares da farinha e solta gás. O glúten, que é elástico, prende as bolhas e a massa incha. No forno o gás se expande um pouco mais e o pão fica firme."),
  W("metalCold", "(?:el )?metal se siente (?:mas )?frio|se siente (?:mas )?frio el metal", "(?:does )?metal feels? (?:cold|colder)(?: than wood)?", "(?:o )?metal parece (?:mais )?frio",
    "Está a la misma temperatura que lo demás de la habitación. Lo que pasa es que el metal se lleva el calor de tu mano muy rápido, y la madera despacio. Tu piel nota esa pérdida, no la temperatura del objeto.",
    "It's at the same temperature as everything else in the room. Metal just carries heat away from your hand very fast, and wood does it slowly. Your skin notices that loss, not the object's temperature.",
    "Ele está na mesma temperatura que o resto do quarto. O que acontece é que o metal leva o calor da sua mão muito rápido, e a madeira devagar. A sua pele sente essa perda, não a temperatura do objeto."),
];

const ASK: Record<Lang, string> = {
  es: "(?:(?:me )?(?:explicas?|puedes explicar(?:me)?|dime|sabes|quiero saber) )?(?:por ?que|a que se debe que|cual es la razon de que)(?: es que)?",
  en: "(?:(?:can you )?(?:explain|tell me)(?: to me)? |do you know )?(?:why|how come)(?: is it that)?",
  pt: "(?:(?:me )?(?:explica|explique|diz|diga)(?: pra mim)? |voce sabe )?(?:por ?que|porque)(?: e)?(?: que)?",
};
const READ = Object.fromEntries((["es", "en", "pt"] as const).map((l) => [l, WHYS.map((w) => new RegExp(`^${ASK[l]} (?:${w.q[l]})$`))])) as Record<Lang, RegExp[]>;

export function whyAnswer(p: string, l: Lang): { kind: string; text: string } | null {
  if (p.length > 90) return null;
  const i = READ[l].findIndex((re) => re.test(p));
  return i < 0 ? null : { kind: `known:why:${WHYS[i].id}`, text: WHYS[i].text[l] };
}
