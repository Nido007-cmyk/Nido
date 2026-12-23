/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * known.ts (respuestas al momento): preguntas de cultura general y de
 * cocina que se hacen todos los días y tienen una sola respuesta. Cada una
 * está comprobada; las de seguridad de los alimentos son las cifras del USDA.
 *
 * No sustituye a la base de conocimiento: es la primera página de la
 * enciclopedia, la que todo el mundo abre por el mismo sitio.
 */
import type { Lang } from "./text";

interface Known {
  id: string;
  re: Record<Lang, RegExp>;
  text: Record<Lang, string>;
}

const E = (id: string, es: RegExp, en: RegExp, pt: RegExp, tes: string, ten: string, tpt: string): Known => ({ id, re: { es, en, pt }, text: { es: tes, en: ten, pt: tpt } });

export const KNOWN: Known[] = [
  // ── la Tierra ──
  E("longestRiver", /^(?:cual es )?(?:el )?rio mas (?:largo|grande)(?: del mundo| de la tierra)?$/, /^(?:(?:whats|what is|which is) )?the (?:longest|biggest) river(?: in the world| on earth)?$/, /^(?:qual (?:e )?)?(?:o )?(?:maior rio|rio mais (?:longo|comprido))(?: do mundo)?$/,
    "El Nilo, con unos 6650 kilómetros, es el más largo según la medida tradicional. El Amazonas le disputa el puesto, y es sin duda el que más agua lleva.",
    "The Nile, at about 4,130 miles, is the longest by the traditional measure. The Amazon is a close rival, and carries far more water than any other.",
    "O Nilo, com cerca de 6650 quilômetros, é o mais longo pela medida tradicional. O Amazonas disputa o posto, e é sem dúvida o que leva mais água."),
  E("highestMountain", /^(?:cual es )?(?:la )?mont(?:ana|e) mas (?:alt[ao]|grande)(?: del mundo| de la tierra)?$|^(?:cuanto mide|que tan alto es|que altura tiene) (?:el )?(?:monte )?everest$/, /^(?:(?:whats|what is|which is) )?the (?:highest|tallest|biggest) mountain(?: in the world| on earth)?$|^how (?:tall|high) is (?:mount |mt |mt\. )?everest$/, /^(?:qual (?:e )?)?(?:a )?(?:montanha mais alta|maior montanha)(?: do mundo)?$|^(?:qual (?:e )?a altura do|quanto mede o|que altura tem o) (?:monte )?everest$/,
    "El Everest, en el Himalaya, entre Nepal y China: 8849 metros sobre el nivel del mar.",
    "Mount Everest, in the Himalayas between Nepal and China: 29,032 feet above sea level.",
    "O Everest, no Himalaia, entre o Nepal e a China: 8849 metros acima do nível do mar."),
  E("largestCountry", /^(?:cual es )?(?:el )?pais mas grande(?: del mundo)?$/, /^(?:(?:whats|what is|which is) )?the (?:largest|biggest) country(?: in the world)?$/, /^(?:qual (?:e )?)?(?:o )?maior pais(?: do mundo)?$/,
    "Rusia: unos 17,1 millones de kilómetros cuadrados. Le siguen Canadá, China y Estados Unidos, muy parecidos entre sí.",
    "Russia, at about 6.6 million square miles. Canada, China and the United States come next, close to each other.",
    "A Rússia: cerca de 17,1 milhões de quilômetros quadrados. Depois vêm Canadá, China e Estados Unidos, muito parecidos entre si."),
  E("smallestCountry", /^(?:cual es )?(?:el )?pais mas pequeno(?: del mundo)?$/, /^(?:(?:whats|what is|which is) )?the smallest country(?: in the world)?$/, /^(?:qual (?:e )?)?(?:o )?menor pais(?: do mundo)?$/,
    "El Vaticano: menos de medio kilómetro cuadrado, dentro de la ciudad de Roma.",
    "Vatican City: less than a fifth of a square mile, inside the city of Rome.",
    "O Vaticano: menos de meio quilômetro quadrado, dentro da cidade de Roma."),
  E("mostPopulous", /^(?:cual es )?(?:el )?pais (?:mas poblado|con mas (?:gente|habitantes|poblacion))(?: del mundo)?$/, /^(?:(?:whats|what is|which is) )?the (?:most populous|most populated) country(?: in the world)?$|^(?:what|which) country has the most people$/, /^(?:qual (?:e )?)?(?:o )?pais (?:mais populoso|com mais (?:gente|habitantes))(?: do mundo)?$/,
    "La India, que pasó a China en 2023. Las dos tienen más de 1400 millones de habitantes.",
    "India, which passed China in 2023. Both have more than 1.4 billion people.",
    "A Índia, que passou a China em 2023. As duas têm mais de 1,4 bilhão de habitantes."),
  E("largestOcean", /^(?:cual es )?(?:el )?oceano mas (?:grande|extenso)(?: del mundo)?$/, /^(?:(?:whats|what is|which is) )?the (?:largest|biggest) ocean(?: in the world)?$/, /^(?:qual (?:e )?)?(?:o )?maior oceano(?: do mundo)?$/,
    "El Pacífico: cubre casi un tercio de la superficie de la Tierra, más que todos los continentes juntos.",
    "The Pacific. It covers almost a third of the Earth's surface, more than all the continents combined.",
    "O Pacífico: cobre quase um terço da superfície da Terra, mais que todos os continentes juntos."),
  E("largestDesert", /^(?:cual es )?(?:el )?desierto mas grande(?: del mundo)?$/, /^(?:(?:whats|what is|which is) )?the (?:largest|biggest) desert(?: in the world)?$/, /^(?:qual (?:e )?)?(?:o )?maior deserto(?: do mundo)?$/,
    "La Antártida, porque desierto quiere decir que casi no llueve ni nieva. El desierto cálido más grande es el Sahara.",
    "Antarctica, because a desert is a place with almost no rain or snow. The largest hot desert is the Sahara.",
    "A Antártida, porque deserto quer dizer que quase não chove nem neva. O maior deserto quente é o Saara."),
  E("continents", /^(?:cuales son|cuantos (?:son|hay|continentes hay)|cuantos) ?(?:los )?(?:continentes)?(?: hay| son| del mundo| existen| en el mundo| en la tierra)*$/, /^(?:what are the|how many|name the)(?: seven)? continents(?: are there| in the world| on earth| exist)*$/, /^(?:quais sao os|quantos) continentes(?: existem| ha| tem| no mundo| na terra| do mundo)*$/,
    "Depende de cómo se cuenten. Lo más común en español son seis: África, América, Antártida, Asia, Europa y Oceanía. En los países de habla inglesa separan América del Norte y del Sur, y salen siete.",
    "Seven: Africa, Antarctica, Asia, Australia (or Oceania), Europe, North America and South America. Many Spanish and Portuguese speaking countries count the Americas as one.",
    "Depende de como se conta. O mais comum em português são seis: África, América, Antártida, Ásia, Europa e Oceania. Em inglês separam América do Norte e do Sul, e ficam sete."),
  E("howManyCountries", /^cuantos paises (?:hay|existen|tiene)(?: en)?(?: el| todo el)? ?(?:mundo)?$/, /^how many countries (?:are there|exist|are)(?: in the world)?$/, /^quantos paises (?:existem|ha|tem)(?: no mundo)?$/,
    "195, si se cuentan los 193 miembros de la ONU y los dos observadores, el Vaticano y Palestina.",
    "195, counting the 193 members of the UN and its two observers, Vatican City and Palestine.",
    "195, contando os 193 membros da ONU e os dois observadores, o Vaticano e a Palestina."),
  // ── el cielo ──
  E("largestPlanet", /^(?:cual es )?(?:el )?planeta mas grande(?: del sistema solar| del universo)?$/, /^(?:(?:whats|what is|which is) )?the (?:largest|biggest) planet(?: in the solar system)?$/, /^(?:qual (?:e )?)?(?:o )?maior planeta(?: do sistema solar)?$/,
    "Júpiter, el más grande del sistema solar. Cabrían dentro más de 1300 planetas como la Tierra.",
    "Jupiter, the largest in the solar system. More than 1,300 Earths would fit inside it.",
    "Júpiter, o maior do sistema solar. Caberiam nele mais de 1300 planetas como a Terra."),
  E("planets", /^(?:(?:cuales son|cuantos(?: son)?|dime|nombra(?:me)?|nombres de|orden de|enumera) )?(?:los )?planetas(?: (?:hay|son|existen|tiene|el sistema solar|del sistema solar|en el sistema solar|en orden))*$/, /^(?:what are|how many|name|list)(?: the)? planets(?: (?:are there|in order|in the solar system|are in the solar system|does the solar system have))*$/, /^(?:quais sao|quantos|diga|nomes dos)(?: os)? planetas(?: (?:existem|ha|tem|o sistema solar|do sistema solar|no sistema solar|em ordem))*$/,
    "Son ocho. Del más cercano al Sol al más lejano: Mercurio, Venus, Tierra, Marte, Júpiter, Saturno, Urano y Neptuno. Plutón es un planeta enano desde 2006.",
    "There are eight. From closest to the Sun to farthest: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune. Pluto has been a dwarf planet since 2006.",
    "São oito. Do mais perto do Sol ao mais longe: Mercúrio, Vênus, Terra, Marte, Júpiter, Saturno, Urano e Netuno. Plutão é um planeta anão desde 2006."),
  E("moonDistance", /^(?:a (?:que|cuanta) distancia (?:esta|queda) la luna|(?:cual es la )?distancia (?:de la tierra a la luna|a la luna)|que tan lejos esta la luna|cuanto hay (?:de la tierra )?(?:a|hasta) la luna)(?: de la tierra)?$/, /^(?:how far (?:is|away is) the moon|(?:whats the )?distance to the moon)(?: from (?:the )?earth)?$/, /^(?:a que distancia (?:esta|fica) a lua|(?:qual (?:e )?a )?distancia (?:da terra (?:a|ate a) lua|ate a lua))(?: da terra)?$/,
    "Unos 384 400 kilómetros de media. Su órbita no es un círculo perfecto: va de 356 000 a 407 000.",
    "About 238,900 miles on average. Its orbit isn't a perfect circle: it ranges from 221,500 to 252,700.",
    "Cerca de 384 400 quilômetros em média. A órbita não é um círculo perfeito: vai de 356 mil a 407 mil."),
  E("sunDistance", /^(?:a (?:que|cuanta) distancia (?:esta|queda) el sol|(?:cual es la )?distancia (?:de la tierra al sol|al sol)|que tan lejos esta el sol|cuanto hay (?:de la tierra )?(?:al|hasta el) sol)(?: de la tierra)?$/, /^(?:how far (?:is|away is) the sun|(?:whats the )?distance to the sun)(?: from (?:the )?earth)?$/, /^(?:a que distancia (?:esta|fica) o sol|(?:qual (?:e )?a )?distancia (?:da terra (?:ao|ate o) sol|ate o sol))(?: da terra)?$/,
    "Unos 150 millones de kilómetros. Su luz tarda algo más de ocho minutos en llegar.",
    "About 93 million miles. Its light takes a little over eight minutes to get here.",
    "Cerca de 150 milhões de quilômetros. A luz leva pouco mais de oito minutos para chegar."),
  E("lightSpeed", /^(?:cual es |a que |dime )?(?:la )?velocidad (?:de|viaja|va) la luz$|^a que velocidad (?:viaja|va) la luz$|^que (?:velocidad tiene|tan rapida es) la luz$/, /^(?:(?:whats|what is) )?the speed of light$|^how fast (?:is|does) (?:the speed of )?light(?: travel| go)?$/, /^(?:qual (?:e )?)?(?:a )?velocidade da luz$/,
    "299 792 kilómetros por segundo en el vacío. Daría más de siete vueltas a la Tierra en un segundo.",
    "186,282 miles per second in a vacuum. It could circle the Earth more than seven times in one second.",
    "299 792 quilômetros por segundo no vácuo. Daria mais de sete voltas na Terra em um segundo."),
  E("soundSpeed", /^(?:cual es |dime )?(?:la )?velocidad del sonido$|^a que velocidad (?:viaja|va) el sonido$/, /^(?:(?:whats|what is) )?the speed of sound$|^how fast (?:is|does) sound(?: travel)?$/, /^(?:qual (?:e )?)?(?:a )?velocidade do som$/,
    "Unos 343 metros por segundo en el aire a 20 °C, o 1235 kilómetros por hora. Por eso, si cuentas los segundos entre el relámpago y el trueno y los divides entre tres, sabes a cuántos kilómetros cayó.",
    "About 1,125 feet per second in air at 68 °F, or 767 miles per hour. That's why counting the seconds between lightning and thunder and dividing by five tells you how many miles away it struck.",
    "Cerca de 343 metros por segundo no ar a 20 °C, ou 1235 quilômetros por hora. Por isso, contando os segundos entre o raio e o trovão e dividindo por três, você sabe a quantos quilômetros caiu."),
  E("boiling", /^(?:a que temperatura hierve el agua|(?:cual es )?(?:el )?punto de ebullicion del agua|a cuantos grados hierve el agua)$/, /^(?:at what temperature does water boil|what temperature does water boil(?: at)?|(?:whats |what is )?(?:the )?boiling point of water)$/, /^(?:a que temperatura (?:a agua )?ferve(?: a agua)?|(?:qual (?:e )?)?(?:o )?ponto de ebulicao da agua|a quantos graus a agua ferve)$/,
    "A 100 °C (212 °F) al nivel del mar. En lo alto hierve antes: en la Ciudad de México, a unos 92 °C, y por eso allí los frijoles tardan más.",
    "At 212 °F (100 °C) at sea level. Higher up it boils sooner: in Denver, at about 202 °F, which is why pasta takes longer there.",
    "A 100 °C ao nível do mar. No alto ferve antes: em La Paz, a uns 87 °C, e por isso o feijão demora mais."),
  E("freezing", /^(?:a que temperatura se congela el agua|(?:cual es )?(?:el )?punto de congelacion del agua|a cuantos grados se congela el agua)$/, /^(?:at what temperature does water freeze|what temperature does water freeze(?: at)?|(?:whats |what is )?(?:the )?freezing point of water)$/, /^(?:a que temperatura (?:a agua )?congela(?: a agua)?|(?:qual (?:e )?)?(?:o )?ponto de congelamento da agua)$/,
    "A 0 °C, que son 32 °F. El agua salada aguanta más: la del mar se congela a unos −2 °C.",
    "At 32 °F, which is 0 °C. Salt water holds out longer: seawater freezes at about 28 °F.",
    "A 0 °C, que são 32 °F. A água salgada aguenta mais: a do mar congela a uns −2 °C."),
  // ── el cuerpo y los animales ──
  E("bones", /^cuantos huesos (?:(?:tiene|hay en|tenemos en) (?:el )?(?:cuerpo(?: humano)?|ser humano|un adulto|una persona|un humano)|tenemos|tengo)$/, /^how many bones (?:(?:are (?:there )?in|does) (?:the |an? )?(?:human body|human|body|adult|person)(?: have)?|do (?:we|i|people|humans|adults) have)$/, /^quantos ossos (?:(?:tem|ha n)o? ?(?:o )?(?:corpo(?: humano)?|ser humano|um adulto|uma pessoa)|(?:nos |a gente )?(?:temos|tem|tenho))$/,
    "206 en un adulto. Un bebé nace con unos 300, y muchos se van uniendo al crecer. El más largo es el fémur.",
    "206 in an adult. A baby is born with around 300, and many fuse together with age. The longest is the femur.",
    "206 em um adulto. Um bebê nasce com cerca de 300, e muitos se unem com o crescimento. O mais longo é o fêmur."),
  E("teeth", /^cuantos dientes (?:tiene|tenemos|debe tener) ?(?:un |una |el |los )?(?:adulto|persona|humano|ser humano|humanos)?$/, /^how many teeth (?:do|does|should) (?:an? |the )?(?:adults?|humans?|person|people|we|i)(?: have)?$/, /^quantos dentes (?:tem|temos) ?(?:um |uma |o )?(?:adulto|pessoa|humano|ser humano)?$/,
    "32 en un adulto, contando las cuatro muelas del juicio, que a mucha gente no le salen o se las quitan. Los niños tienen 20 de leche.",
    "32 in an adult, counting the four wisdom teeth, which many people never get or have removed. Children have 20 baby teeth.",
    "32 em um adulto, contando os quatro sisos, que muita gente não tem ou extrai. As crianças têm 20 de leite."),
  E("blood", /^cuant[ao]s? (?:litros de )?sangre (?:(?:tiene|hay en) (?:el cuerpo(?: humano)?|una persona|un adulto)|tenemos|tengo)$/, /^how much blood (?:(?:is in|does) (?:the |an? )?(?:human body|body|person|human|adult)(?: have)?|do (?:we|i|people|humans) have)$/, /^quant[ao]s? (?:litros de )?sangue (?:(?:tem|ha no) (?:o )?(?:corpo(?: humano)?|uma pessoa|um adulto)|(?:nos |a gente )?(?:temos|tem|tenho))$/,
    "Un adulto tiene entre 4,5 y 5,5 litros, según su tamaño.",
    "An adult has about 1.2 to 1.5 gallons (4.5 to 5.5 liters), depending on size.",
    "Um adulto tem entre 4,5 e 5,5 litros, conforme o tamanho."),
  E("largestAnimal", /^(?:cual es )?(?:el )?animal mas grande(?: del mundo| de la tierra| del planeta)?$/, /^(?:(?:whats|what is|which is) )?the (?:largest|biggest) animal(?: in the world| on earth)?$/, /^(?:qual (?:e )?)?(?:o )?maior animal(?: do mundo| da terra)?$/,
    "La ballena azul: llega a unos 30 metros y 150 toneladas, más que cualquier dinosaurio que conozcamos. En tierra, el elefante africano.",
    "The blue whale: up to about 100 feet and 150 tons, more than any dinosaur we know of. On land, the African elephant.",
    "A baleia-azul: chega a uns 30 metros e 150 toneladas, mais que qualquer dinossauro conhecido. Em terra, o elefante-africano."),
  E("fastestAnimal", /^(?:cual es )?(?:el )?animal mas (?:rapido|veloz)(?: del mundo| de la tierra)?$/, /^(?:(?:whats|what is|which is) )?the fastest animal(?: in the world| on earth)?$/, /^(?:qual (?:e )?)?(?:o )?animal mais (?:rapido|veloz)(?: do mundo)?$/,
    "En tierra, el guepardo, que pasa de los 100 km/h unos segundos. En el aire, el halcón peregrino: en picada supera los 300 km/h.",
    "On land, the cheetah, which tops 60 mph for a few seconds. In the air, the peregrine falcon: in a dive it goes over 200 mph.",
    "Em terra, o guepardo, que passa dos 100 km/h por alguns segundos. No ar, o falcão-peregrino: em mergulho passa dos 300 km/h."),
  // ── historia y arte ──
  E("ww2", /^(?:cuando (?:fue|empezo|termino|ocurrio)|en que ano (?:fue|empezo|termino)) la (?:segunda guerra mundial|2 guerra mundial|2da guerra mundial)$/, /^when (?:was|did) (?:world war (?:2|ii|two)|the second world war|ww2|wwii)(?: (?:start|end|begin|happen))?$|^(?:in )?what year (?:was|did) (?:world war (?:2|ii|two)|the second world war|ww2|wwii)(?: (?:start|end|begin|happen))?$/, /^(?:quando (?:foi|comecou|terminou)|em que ano (?:foi|comecou|terminou)) a (?:segunda guerra mundial|2 guerra mundial)$/,
    "De 1939 a 1945. Empezó el 1 de septiembre de 1939, cuando Alemania invadió Polonia, y terminó el 2 de septiembre de 1945, con la rendición de Japón.",
    "From 1939 to 1945. It began on September 1, 1939, when Germany invaded Poland, and ended on September 2, 1945, when Japan surrendered.",
    "De 1939 a 1945. Começou em 1º de setembro de 1939, quando a Alemanha invadiu a Polônia, e terminou em 2 de setembro de 1945, com a rendição do Japão."),
  E("ww1", /^(?:cuando (?:fue|empezo|termino|ocurrio)|en que ano (?:fue|empezo|termino)) la (?:primera guerra mundial|1 guerra mundial|1ra guerra mundial)$/, /^when (?:was|did) (?:world war (?:1|i|one)|the first world war|ww1|wwi)(?: (?:start|end|begin|happen))?$|^(?:in )?what year (?:was|did) (?:world war (?:1|i|one)|the first world war|ww1|wwi)(?: (?:start|end|begin|happen))?$/, /^(?:quando (?:foi|comecou|terminou)|em que ano (?:foi|comecou|terminou)) a (?:primeira guerra mundial|1 guerra mundial)$/,
    "De 1914 a 1918. Empezó el 28 de julio de 1914 y las armas callaron el 11 de noviembre de 1918.",
    "From 1914 to 1918. It began on July 28, 1914, and the guns fell silent on November 11, 1918.",
    "De 1914 a 1918. Começou em 28 de julho de 1914 e as armas se calaram em 11 de novembro de 1918."),
  E("moonLanding", /^(?:quien (?:fue )?(?:el )?primer(?:o)?(?: hombre| en pisar| hombre en pisar)? ?(?:en |a |que piso )?(?:la )?luna|(?:cuando|en que ano) (?:llego|llegaron|piso|pisaron)(?: el hombre| por primera vez)? ?(?:a )?(?:la )?luna)$/, /^(?:who was the first (?:man|person)(?: to walk)? on the moon|(?:when|(?:in )?what year) (?:did (?:man|we|humans|people)(?: first)? (?:land|walk|go)|was the (?:first )?moon landing)(?: (?:on|to) the moon)?)$/, /^(?:quem foi o primeiro (?:homem|astronauta)(?: a pisar)? na lua|(?:quando|em que ano) o homem (?:chegou|pisou|foi)(?: pela primeira vez)? (?:a|na) lua)$/,
    "Neil Armstrong, el 20 de julio de 1969, con el Apolo 11. Minutos después bajó Buzz Aldrin, mientras Michael Collins esperaba en órbita.",
    "Neil Armstrong, on July 20, 1969, on Apollo 11. Buzz Aldrin followed minutes later while Michael Collins stayed in orbit.",
    "Neil Armstrong, em 20 de julho de 1969, na Apollo 11. Minutos depois desceu Buzz Aldrin, enquanto Michael Collins esperava em órbita."),
  E("america", /^(?:quien descubrio america|(?:cuando|en que ano) (?:se descubrio|descubrieron|fue el descubrimiento de) america)$/, /^(?:who discovered america|(?:when|(?:in )?what year) was america discovered)$/, /^(?:quem descobriu a america|(?:quando|em que ano) (?:foi descoberta a america|descobriram a america))$/,
    "Cristóbal Colón llegó el 12 de octubre de 1492, y de ahí viene la frase. Pero en América ya vivían millones de personas: sus antepasados habían llegado más de 15 000 años antes. Y unos 500 años antes que Colón, los vikingos pisaron Terranova.",
    "Christopher Columbus arrived on October 12, 1492, which is where the phrase comes from. But millions of people already lived in the Americas: their ancestors had come more than 15,000 years earlier. And about 500 years before Columbus, Vikings reached Newfoundland.",
    "Cristóvão Colombo chegou em 12 de outubro de 1492, e daí vem a frase. Mas milhões de pessoas já viviam na América: seus antepassados tinham chegado mais de 15 mil anos antes. E uns 500 anos antes de Colombo, os vikings pisaram na Terra Nova."),
  E("monaLisa", /^quien (?:pinto|hizo) (?:la )?(?:mona lisa|gioconda|la gioconda)$/, /^who painted (?:the )?mona lisa$/, /^quem pintou (?:a )?(?:mona lisa|gioconda)$/,
    "Leonardo da Vinci, a principios del siglo XVI. Está en el Museo del Louvre, en París.",
    "Leonardo da Vinci, in the early 1500s. It hangs in the Louvre, in Paris.",
    "Leonardo da Vinci, no começo do século XVI. Está no Museu do Louvre, em Paris."),
  E("quijote", /^quien escribio (?:el |don )?(?:quijote|don quijote|el quijote|don quijote de la mancha)(?: de la mancha)?$/, /^who wrote don quixote$/, /^quem escreveu (?:o )?dom quixote$/,
    "Miguel de Cervantes. La primera parte salió en 1605 y la segunda en 1615.",
    "Miguel de Cervantes. The first part came out in 1605 and the second in 1615.",
    "Miguel de Cervantes. A primeira parte saiu em 1605 e a segunda em 1615."),
  E("cienAnos", /^quien escribio (?:cien|100) anos de soledad$/, /^who wrote (?:one hundred|a hundred|100) years of solitude$/, /^quem escreveu (?:cem|100) anos de solidao$/,
    "Gabriel García Márquez, colombiano, en 1967. Recibió el Premio Nobel de Literatura en 1982.",
    "Gabriel García Márquez, from Colombia, in 1967. He won the Nobel Prize in Literature in 1982.",
    "Gabriel García Márquez, colombiano, em 1967. Recebeu o Prêmio Nobel de Literatura em 1982."),
  E("romeo", /^quien escribio romeo y julieta$/, /^who wrote romeo and juliet$/, /^quem escreveu romeu e julieta$/,
    "William Shakespeare, a mediados de la década de 1590.",
    "William Shakespeare, in the mid-1590s.",
    "William Shakespeare, em meados da década de 1590."),
  E("washington", /^quien fue el primer president[ea] de (?:los )?(?:estados unidos|eeuu|ee uu|usa)$/, /^who was the first (?:us )?president(?: of the (?:united states|us|usa))?$/, /^quem foi o primeiro presidente dos (?:estados unidos|eua)$/,
    "George Washington, de 1789 a 1797.",
    "George Washington, from 1789 to 1797.",
    "George Washington, de 1789 a 1797."),
  E("brasil", /^(?:quien descubrio brasil|cuando (?:se descubrio|descubrieron) brasil)$/, /^(?:who discovered brazil|when was brazil discovered)$/, /^(?:quem descobriu o brasil|(?:quando|em que ano) (?:foi descoberto o brasil|o brasil foi descoberto|descobriram o brasil))$/,
    "Pedro Álvares Cabral llegó el 22 de abril de 1500, y de ahí viene la frase. Pero allí ya vivían pueblos indígenas desde hacía miles de años.",
    "Pedro Álvares Cabral arrived on April 22, 1500, which is where the phrase comes from. But Indigenous peoples had already lived there for thousands of years.",
    "Pedro Álvares Cabral chegou em 22 de abril de 1500, e daí vem a frase. Mas povos indígenas já viviam ali havia milhares de anos."),
  E("pi", /^(?:cual es |cuanto (?:es|vale) |dime )?(?:el )?(?:valor de |numero )?pi$/, /^(?:(?:whats|what is) )?(?:the )?(?:value of |number )?pi$/, /^(?:qual (?:e )?|quanto (?:e|vale) )?(?:o )?(?:valor de |numero )?pi$/,
    "3.14159265358979… Es lo que mide la vuelta de cualquier círculo dividida entre su ancho. No se acaba ni se repite nunca.",
    "3.14159265358979… It's the distance around any circle divided by its width. It never ends and never repeats.",
    "3,14159265358979… É o contorno de qualquer círculo dividido pela largura. Nunca acaba nem se repete."),
  E("rainbow", /^(?:cuales son los|cuantos) colores (?:del|tiene el|hay en el) arco ?iris$/, /^(?:what are the|how many) colors (?:of|are in|in|does) (?:the |a )?rainbow(?: have)?$/, /^(?:quais sao as|quantas) cores (?:do|tem o) arco[ -]iris$/,
    "Siete: rojo, naranja, amarillo, verde, azul, añil y violeta. En realidad se funden unos en otros sin rayas.",
    "Seven: red, orange, yellow, green, blue, indigo and violet. They actually blend into each other with no lines.",
    "Sete: vermelho, laranja, amarelo, verde, azul, anil e violeta. Na verdade se misturam sem linhas."),
  // ── cocina ──
  E("eggTime", /^(?:cuanto(?:s minutos| tiempo)? (?:se (?:cuece|cocina|hierve|coce)|tarda(?: en cocerse)?|hay que (?:cocer|hervir)|se (?:cuecen|cocinan|hierven)) (?:un |los |el )?huevos?(?: (?:duro|cocido|duros|cocidos))?|como (?:hacer|hago|cocer|hervir) (?:un )?huevos? (?:duro|cocido|duros|cocidos)|tiempo (?:para )?(?:cocer|hervir) (?:un )?huevos?)$/, /^(?:how long (?:do (?:you|i)|to|should i) (?:boil|cook) (?:an? |the )?(?:hard boiled |soft boiled )?eggs?(?: for)?|how (?:do (?:you|i)|to) (?:make|boil|cook) (?:an? )?(?:(?:hard|soft)[ -]boiled )?eggs?)$/, /^(?:quanto tempo (?:se )?(?:cozinha|ferve|leva para cozinhar|cozinhar) (?:um |o )?ovos?(?: cozidos?)?|como (?:se )?(?:fazer|faz|faco|cozinhar|cozinha|cozinho) (?:um |o )?ovos?(?: cozidos?)?)$/,
    "Desde que el agua hierve:\n• 6 minutos: yema líquida\n• 8 minutos: yema cremosa\n• 10 a 12 minutos: duro\n\nPásalos a agua fría para que no se sigan cociendo y se pelen mejor. En lugares altos, suma uno o dos minutos.\n\n¿Te pongo el tiempo? Dime «temporizador de 10 minutos».",
    "Once the water boils:\n• 6 minutes: runny yolk\n• 8 minutes: jammy yolk\n• 10 to 12 minutes: hard-boiled\n\nMove them to cold water so they stop cooking and peel more easily. At high altitude, add a minute or two.\n\nWant me to time it? Say “timer for 10 minutes”.",
    "Depois que a água ferve:\n• 6 minutos: gema mole\n• 8 minutos: gema cremosa\n• 10 a 12 minutos: duro\n\nPasse para água fria para parar o cozimento e descascar melhor. Em lugares altos, some um ou dois minutos.\n\nQuer que eu marque? Diga «temporizador de 10 minutos»."),
  E("pasta", /^(?:cuanto(?:s minutos| tiempo)? (?:se (?:cuece|cocina|hierve)|tarda(?: en cocerse)?|hay que (?:cocer|hervir)) (?:la |el |los )?(?:pasta|espagueti|espaguetis|macarrones|fideos)|como (?:se (?:hace|cocina|cuece)|hago|hacer|cocino|cocinar|cocer) (?:la |los |el )?(?:pasta|espagueti|espaguetis|macarrones))$/, /^(?:how long (?:do (?:you|i)|to|should i) (?:boil|cook) (?:the )?(?:pasta|spaghetti|macaroni|noodles)(?: for)?|how (?:do (?:you|i)|to) (?:make|boil|cook) (?:the )?(?:pasta|spaghetti|macaroni))$/, /^(?:quanto tempo (?:se )?(?:cozinha|ferve|leva para cozinhar|cozinhar) (?:o |a )?(?:macarrao|massa|espaguete)|como (?:fazer|faz|cozinhar|cozinho) (?:o |a )?(?:macarrao|massa|espaguete))$/,
    "La pasta seca tarda de 8 a 12 minutos; el tiempo exacto está en el paquete. La fresca, de 2 a 4.\n\n1. Hierve un litro de agua por cada 100 gramos de pasta.\n2. Cuando hierva, echa una cucharada de sal y la pasta. Remueve el primer minuto para que no se pegue.\n3. Pruébala un minuto antes de lo que dice el paquete.\n4. Guarda media taza del agua antes de escurrir: une la salsa.\n\n¿Te pongo el tiempo? Dime «temporizador de 9 minutos».",
    "Dry pasta takes 8 to 12 minutes; the exact time is on the package. Fresh pasta, 2 to 4.\n\n1. Boil about 4 quarts of water per pound of pasta.\n2. When it boils, add a tablespoon of salt and the pasta. Stir for the first minute so it doesn't stick.\n3. Taste it a minute before the package says.\n4. Save half a cup of the water before draining: it binds the sauce.\n\nWant me to time it? Say “timer for 9 minutes”.",
    "A massa seca leva de 8 a 12 minutos; o tempo exato está na embalagem. A fresca, de 2 a 4.\n\n1. Ferva um litro de água para cada 100 gramas de massa.\n2. Quando ferver, junte uma colher de sopa de sal e a massa. Mexa no primeiro minuto para não grudar.\n3. Prove um minuto antes do que diz a embalagem.\n4. Guarde meia xícara da água antes de escorrer: dá liga ao molho.\n\nQuer que eu marque? Diga «temporizador de 9 minutos»."),
  E("chickenTemp", /^(?:a (?:que|cuantos) (?:temperatura|grados) (?:se (?:cocina|cuece|debe cocinar)|debe (?:estar|quedar)|esta listo) (?:el |la )?(?:pollo|pavo|carne|carne molida|cerdo|pescado|res)|(?:cual es la )?temperatura (?:interna )?(?:segura )?(?:del?|para(?: cocinar)?)(?: el| la)? (?:pollo|pavo|carne|cerdo|pescado))$/, /^(?:(?:at )?what temp(?:erature)? (?:should|do|does|is) (?:i cook |you cook |the )?(?:chicken|turkey|beef|ground beef|pork|fish|meat|burgers?)(?: be)?(?: (?:cooked|done|safe))?(?: (?:to|at|be cooked to))?|(?:whats the )?(?:safe |internal )*(?:internal )?temperature (?:for|of) (?:cooked )?(?:chicken|turkey|beef|ground beef|pork|fish|meat))$/, /^(?:a que temperatura (?:se )?(?:cozinha|deve cozinhar|fica pronto) (?:o |a )?(?:frango|peru|carne|carne moida|porco|peixe)|(?:qual (?:e )?a )?temperatura (?:interna )?(?:do|da|para) (?:frango|peru|carne|porco|peixe))$/,
    "Por dentro, medido con termómetro en la parte más gruesa (USDA):\n• Pollo y pavo: 74 °C (165 °F)\n• Carne molida: 71 °C (160 °F)\n• Res, cerdo y cordero en piezas: 63 °C (145 °F) y tres minutos de reposo\n• Pescado: 63 °C (145 °F)\n• Sobras recalentadas: 74 °C (165 °F)",
    "On the inside, measured with a thermometer at the thickest part (USDA):\n• Chicken and turkey: 165 °F (74 °C)\n• Ground meat: 160 °F (71 °C)\n• Steaks, chops and roasts of beef, pork or lamb: 145 °F (63 °C), then rest three minutes\n• Fish: 145 °F (63 °C)\n• Reheated leftovers: 165 °F (74 °C)",
    "Por dentro, medido com termômetro na parte mais grossa (USDA):\n• Frango e peru: 74 °C\n• Carne moída: 71 °C\n• Peças de boi, porco e cordeiro: 63 °C e três minutos de descanso\n• Peixe: 63 °C\n• Sobras reaquecidas: 74 °C"),
  E("fridge", /^cuanto (?:tiempo )?(?:dura|aguanta|se conserva) (?:el |la |los |las )?(?:pollo|carne|pescado|comida|arroz|sobras|huevos|leche|carne molida)(?: (?:cocido|cocida|cruda?|crudo|cocinad[oa]|hech[oa]))?(?: en (?:el |la )?(?:refrigerador|refri|nevera|frigorifico|heladera))?$/, /^how long (?:does|do|is|are|can) (?:the |i keep )?(?:cooked |raw )?(?:chicken|meat|beef|fish|food|rice|leftovers|eggs|milk|ground beef)(?: (?:last|keep|good|good for|stay good))?(?: in the (?:fridge|refrigerator))?$/, /^quanto (?:tempo )?(?:dura|aguenta|se conserva) (?:o |a |os |as )?(?:frango|carne|peixe|comida|arroz|sobras|ovos|leite|carne moida)(?: (?:cozid[oa]|cru|crua|pront[oa]))?(?: na geladeira)?$/,
    "En el refrigerador, a 4 °C o menos (USDA):\n• Pollo, carne molida y pescado crudos: 1 o 2 días\n• Bistecs y chuletas crudos: de 3 a 5 días\n• Comida ya cocinada y sobras: 3 o 4 días\n• Huevos con cáscara: de 3 a 5 semanas\n\nNo dejes la comida fuera más de dos horas, o una si hace mucho calor. Si dudas, tírala: el olor no siempre avisa.",
    "In the fridge, at 40 °F or below (USDA):\n• Raw chicken, ground meat and fish: 1 to 2 days\n• Raw steaks and chops: 3 to 5 days\n• Cooked food and leftovers: 3 to 4 days\n• Eggs in the shell: 3 to 5 weeks\n\nDon't leave food out for more than two hours, or one if it's very hot. When in doubt, throw it out: smell doesn't always warn you.",
    "Na geladeira, a 4 °C ou menos (USDA):\n• Frango, carne moída e peixe crus: 1 ou 2 dias\n• Bifes e costeletas crus: de 3 a 5 dias\n• Comida pronta e sobras: 3 ou 4 dias\n• Ovos com casca: de 3 a 5 semanas\n\nNão deixe comida fora por mais de duas horas, ou uma se fizer muito calor. Na dúvida, jogue fora: o cheiro nem sempre avisa."),
  E("rice", /^(?:como (?:se hace|hago|hacer|cocino|cocinar|preparo|preparar) (?:el )?arroz(?: blanco)?|cuanta agua (?:lleva|para|se le pone al?)(?: el)? arroz|receta de arroz(?: blanco)?)$/, /^(?:how (?:do (?:you|i)|to) (?:make|cook) (?:white )?rice|how much water for rice)$/, /^(?:como (?:se faz|fazer|faco|cozinhar|preparar) arroz(?: branco)?|quanta agua (?:para o|leva o) arroz)$/,
    "Arroz blanco, para cuatro:\n1. Lava 1 taza de arroz hasta que el agua salga casi clara y escúrrelo.\n2. Dóralo 2 minutos en una cucharada de aceite, con un diente de ajo si te gusta.\n3. Agrega 2 tazas de agua caliente y media cucharadita de sal.\n4. Cuando hierva, baja el fuego al mínimo, tapa y deja 15 minutos sin destapar.\n5. Apaga y espera 10 minutos tapado. Sepáralo con un tenedor.\n\n¿Te pongo el tiempo? Dime «temporizador de 15 minutos».",
    "White rice, for four:\n1. Rinse 1 cup of rice until the water runs almost clear, then drain.\n2. Put it in a pot with 2 cups of water and half a teaspoon of salt.\n3. When it boils, turn the heat to the lowest setting, cover, and leave it 15 minutes without lifting the lid.\n4. Turn it off and wait 10 minutes, still covered. Fluff with a fork.\n\nWant me to time it? Say “timer for 15 minutes”.",
    "Arroz branco, para quatro:\n1. Lave 1 xícara de arroz até a água sair quase clara e escorra.\n2. Refogue 2 minutos com uma colher de óleo e um dente de alho.\n3. Junte 2 xícaras de água quente e meia colher de chá de sal.\n4. Quando ferver, abaixe o fogo ao mínimo, tampe e deixe 15 minutos sem abrir.\n5. Desligue e espere 10 minutos com a tampa. Solte com um garfo.\n\nQuer que eu marque? Diga «temporizador de 15 minutos»."),
  E("eggSwap", /^(?:con que (?:sustituyo|reemplazo|puedo sustituir|puedo reemplazar)|que (?:puedo (?:usar|poner)|uso|pongo) en (?:lugar|vez) del?|(?:que )?(?:sustituto|reemplazo) (?:del?|para(?: el)?)) (?:el |un )?huevo(?: en (?:una )?(?:receta|un pastel|reposteria))?$/, /^(?:what can i (?:use|substitute)(?: instead of| for) (?:an? )?eggs?|egg substitute|substitute for eggs?)(?: in baking)?$/, /^(?:com o que (?:substituo|posso substituir)|(?:o )?que (?:posso (?:usar|colocar)|uso) (?:no lugar|em vez) d[eo]|substituto (?:do|para(?: o)?)) (?:o |um )?ovo(?: (?:em|na) (?:uma )?receita)?$/,
    "En repostería, por cada huevo usa una de estas:\n• Un cuarto de taza de puré de manzana sin azúcar o de plátano maduro\n• Un cuarto de taza de yogur natural\n• Una cucharada de linaza o chía molida con tres de agua, reposada 10 minutos\n\nLas dos primeras dan humedad; la linaza une. En recetas con muchos huevos (flan, merengue) no funciona.",
    "In baking, for each egg use one of these:\n• A quarter cup of unsweetened applesauce or mashed ripe banana\n• A quarter cup of plain yogurt\n• One tablespoon of ground flax or chia with three of water, rested 10 minutes\n\nThe first two add moisture; flax binds. It won't work in recipes built on eggs, like custard or meringue.",
    "Em receitas de forno, para cada ovo use uma destas:\n• Um quarto de xícara de purê de maçã sem açúcar ou de banana madura\n• Um quarto de xícara de iogurte natural\n• Uma colher de sopa de linhaça ou chia moída com três de água, por 10 minutos\n\nAs duas primeiras dão umidade; a linhaça dá liga. Em receitas feitas de ovos (pudim, suspiro) não funciona."),
];

/** «Qué río es el más largo del mundo»: la misma pregunta con otro orden, puesta como la escribe la tabla. */
const TURNED: Record<Lang, Array<[RegExp, string]>> = {
  es: [[/^(?:que|cual) ([a-z]+) es (?:el|la) (mas .+)$/, "$1 $2"]],
  en: [[/^(?:what|which) ([a-z]+) is the ([a-z]+est|most [a-z]+)(.*)$/, "the $2 $1$3"]],
  pt: [[/^(?:que|qual) ([a-z]+) e [oa] (mais .+)$/, "$1 $2"], [/^(?:que|qual) ([a-z]+) e [oa] (maior|menor)(.*)$/, "$2 $1$3"]],
};

export function knownAnswer(said: string, l: Lang): { kind: string; text: string } | null {
  const p = TURNED[l].reduce((t, [re, to]) => t.replace(re, to), said.replace(/ (?:by (?:area|size)|(?:en|por) (?:superficie|tamano|extension)|(?:em|por) (?:area|extensao|tamanho))$/, ""));
  // «Longest river in the world»: en inglés, el «the» del principio a menudo no se dice.
  const hit = KNOWN.find((x) => x.re[l].test(p)) ?? (l === "en" ? KNOWN.find((x) => x.re.en.test(`the ${p}`)) : undefined);
  return hit ? { kind: `known:${hit.id}`, text: hit.text[l] } : null;
}
