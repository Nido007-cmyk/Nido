/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * live.ts (respuestas al momento): lo que cambia cada minuto y solo se sabe
 * con internet (el tiempo, las noticias, los resultados, los precios, el
 * tráfico), y las preguntas de cortesía sobre NIDO.
 *
 * El modelo no sabe si va a llover y aun así contestaba. Aquí se dice que
 * no se sabe y, sobre todo, qué se puede hacer sin internet.
 */
import { tr, type Lang } from "./text";

export type LiveKind = "weather" | "news" | "scores" | "prices" | "traffic" | "office";

const WHERE_ES = "(?: (?:en|para|por) [a-z ]{2,30})?";
const WHERE_EN = "(?: (?:in|for|at) [a-z ]{2,30})?";
const WHERE_PT = "(?: (?:em|no|na|para) [a-z ]{2,30})?";
const WHEN_ES = "(?: (?:hoy|manana|ahora|ahorita|esta (?:noche|tarde|semana)|este fin de semana|afuera|hoy en la noche))*";
const WHEN_EN = "(?: (?:today|tomorrow|now|right now|tonight|this (?:week|weekend|afternoon)|outside))*";
const WHEN_PT = "(?: (?:hoje|amanha|agora|esta (?:noite|tarde|semana)|la fora|neste fim de semana))*";

const LIVE: Array<{ kind: LiveKind; lang: Lang; re: RegExp }> = [
  { kind: "weather", lang: "es", re: new RegExp(`^(?:(?:va a|ira a) (?:llover|nevar|hacer (?:frio|calor|sol|viento))|(?:llovera|nevara|hara (?:frio|calor|sol|viento))|(?:esta|estara) (?:lloviendo|nevando|nublado|soleado)|(?:que|como) (?:clima|tiempo|temperatura|pronostico) (?:hace|hay|esta|va a hacer|hara|habra|tenemos|tendremos)|como (?:esta|va a estar|estara) (?:el )?(?:clima|tiempo|dia)|(?:cual es |dime |dame )?(?:el |la )?(?:(?:clima|pronostico)(?: de [a-z ]{2,30})?|pronostico del (?:tiempo|clima)|temperatura(?: actual)?|estado del tiempo|reporte del clima)|(?:a )?cuantos grados (?:hace|hay|estamos)|necesito (?:paraguas|abrigo|chamarra|chaqueta)|(?:llevo|debo llevar) (?:paraguas|abrigo|chamarra|chaqueta))${WHEN_ES}${WHERE_ES}${WHEN_ES}$`) },
  { kind: "weather", lang: "en", re: new RegExp(`^(?:(?:is it|will it|is it going to|its going to|will it be) (?:rain|raining|snow|snowing|cold|hot|sunny|windy|cloudy|be (?:cold|hot|sunny|windy|cloudy|rainy))|(?:whats|what is|hows|how is|show me|give me|check)? ?(?:the )?(?:weather|forecast|temperature|weather forecast)(?: like| going to be)?|how (?:cold|hot|warm) is it|do i need (?:an umbrella|a jacket|a coat)|should i (?:take|bring|wear) (?:an umbrella|a jacket|a coat))${WHEN_EN}${WHERE_EN}${WHEN_EN}$`) },
  { kind: "weather", lang: "pt", re: new RegExp(`^(?:(?:vai|ira) (?:chover|nevar|fazer (?:frio|calor|sol))|(?:esta|ta) (?:chovendo|nublado|frio|calor|quente)|(?:como (?:esta|vai estar|fica) |qual (?:e )?|que )(?:o |a )?(?:clima|tempo|previsao(?: do tempo)?|temperatura)(?: faz| esta fazendo)?|(?:o |a )?(?:clima|previsao(?: do tempo)?|temperatura)|quantos graus (?:faz|esta|estao)|preciso de (?:guarda-chuva|guarda chuva|casaco)|(?:levo|devo levar) (?:guarda-chuva|guarda chuva|casaco))${WHEN_PT}${WHERE_PT}${WHEN_PT}$`) },
  { kind: "news", lang: "es", re: /^(?:(?:cuales son|dame|dime|que|lee|muestrame|ponme)? ?(?:las |los )?(?:ultimas |principales )?(?:noticias|titulares|novedades)(?: (?:de hoy|del dia|hoy|recientes|de [a-z ]{2,30}|en [a-z ]{2,30}|hay|hay hoy))*|que (?:hay|dicen|sale|salio) (?:hoy )?(?:en )?las noticias(?: (?:de )?hoy)?|que (?:esta pasando|paso|ha pasado|hay de nuevo) (?:hoy |en )?(?:el mundo|en el mundo|en las noticias|el pais)(?: hoy)?)$/ },
  { kind: "news", lang: "en", re: /^(?:(?:whats|what is|give me|show me|read|tell me|any)? ?(?:the |todays )?(?:latest |top |breaking )?(?:news|headlines)(?: (?:today|for today|of the day|about [a-z ]{2,30}|in [a-z ]{2,30}|from [a-z ]{2,30}))*|whats (?:(?:happening|going on) )?(?:in|on) the (?:world|news)(?: today)?)$/ },
  { kind: "news", lang: "pt", re: /^(?:(?:quais sao|me de|diga|que|leia|mostre)? ?(?:as |os )?(?:ultimas |principais )?(?:noticias|manchetes)(?: (?:de hoje|do dia|hoje|recentes|de [a-z ]{2,30}|do [a-z ]{2,30}))*|o que (?:esta acontecendo|aconteceu) no mundo(?: hoje)?)$/ },
  { kind: "scores", lang: "es", re: /^(?:quien (?:gano|va ganando|esta ganando|juega)(?: (?:hoy|ayer|el (?:partido|juego|clasico|mundial|super bowl|torneo)(?: de [a-z ]{2,30})?|entre [a-z ]{2,40}))*|como (?:quedo|va|van|quedaron|salio|termino)(?: (?:el|la|los|las))? (?:partido|juego|marcador|clasico|liga|[a-z]+ (?:contra|vs) [a-z ]+)(?: [a-z ]{2,30})?|a que hora juega(?:n)? .{2,40}|cuando juega(?:n)? .{2,40}|(?:el )?marcador(?: del? .{2,40})?|resultados? (?:de(?:l| la| los)?) (?:futbol|partido|liga|nba|nfl|mlb|beisbol|loteria|juego)(?: .{2,30})?)$/ },
  { kind: "scores", lang: "en", re: /^(?:who (?:won|is winning|plays|is playing)(?: (?:today|tonight|yesterday|last night|the (?:game|match|super bowl|world series|election)(?: [a-z ]{2,30})?))+|whats the score(?: .{2,40})?|(?:when|what time) (?:do|does|is) .{2,40} (?:play|playing)(?: (?:today|next|tonight))?|(?:nba|nfl|mlb|soccer|football|baseball|lottery) (?:scores?|results?)(?: .{2,30})?)$/ },
  { kind: "scores", lang: "pt", re: /^(?:quem (?:ganhou|esta ganhando|joga)(?: (?:hoje|ontem|o (?:jogo|classico|mundial)(?: [a-z ]{2,30})?))+|quanto (?:foi|ficou|esta|ta) o jogo(?: .{2,40})?|(?:qual (?:e )?)?o placar(?: .{2,40})?|que horas joga .{2,40}|quando joga .{2,40}|resultado (?:do|da) (?:jogo|loteria|mega-sena|mega sena|futebol)(?: .{2,30})?)$/ },
  { kind: "prices", lang: "es", re: /^(?:(?:a )?(?:cuanto|como) (?:esta|vale|cuesta|cotiza|amanecio|anda) (?:hoy )?(?:el |la |un |una )?(?:dolar|euro|bitcoin|btc|ethereum|oro|petroleo|peso|gasolina|gas|libra esterlina|bolsa|accion(?:es)? de [a-z ]+)(?: (?:hoy|ahora|ahorita|en [a-z ]{2,30}))*|(?:cual es |dime )?(?:el )?(?:precio|valor|tipo de cambio|cotizacion)(?: del?| de la)? (?:dolar|euro|bitcoin|btc|ethereum|oro|petroleo|gasolina|gas|peso)(?: (?:hoy|ahora|en [a-z ]{2,30}))*|tipo de cambio(?: hoy)?)$/ },
  { kind: "prices", lang: "en", re: /^(?:(?:whats|what is|how much is|hows|check)? ?(?:the )?(?:current )?(?:price of|value of|cost of)? ?(?:the )?(?:bitcoin|btc|ethereum|gold|oil|gas|gasoline|stock market|dow jones|nasdaq|s&p 500|exchange rate|dollar|euro|peso|[a-z]+ stock)(?: price| prices| worth| doing)?(?: (?:today|now|right now|in [a-z ]{2,30}))*)$/ },
  { kind: "prices", lang: "pt", re: /^(?:(?:quanto|como) (?:esta|vale|custa|ta) (?:hoje )?(?:o |a )?(?:dolar|euro|bitcoin|btc|ethereum|ouro|petroleo|gasolina|gas|bolsa)(?: (?:hoje|agora|em [a-z ]{2,30}))*|(?:qual (?:e )?)?(?:o )?(?:preco|valor|cotacao) (?:do|da|de) (?:dolar|euro|bitcoin|btc|ethereum|ouro|petroleo|gasolina|gas)(?: (?:hoje|agora))?|cotacao(?: do dolar)?(?: hoje)?)$/ },
  { kind: "office", lang: "es", re: /^(?:quien (?:es|sera|gobierna|manda en)|como se llama|cual es) (?:hoy |actualmente |ahora )?(?:el |la |los |las )?(?:actual |nuevo |nueva )?(?:president[ea]|primer(?:a)? ministr[oa]|gobernador(?:a)?|alcalde(?:sa)?|papa|rey|reina|ministr[oa]|canciller|senador(?:a)?|jefe de gobierno|ceo|director(?:a)?(?: general)?|duen[oa])(?: (?:actual|ahora|hoy))?(?: (?:del?|de la|de los|en) .{2,50})?(?: (?:ahora|hoy|actualmente))?$/ },
  { kind: "office", lang: "en", re: /^(?:whos|who is|who are|who will be|whats the name of) (?:the )?(?:current |new )?(?:president|prime minister|governor|mayor|pope|king|queen|chancellor|senators?|vice president|ceo|owner|secretary of .{2,30})(?: (?:of|in) .{2,50})?(?: (?:now|today|right now))?$/ },
  { kind: "office", lang: "pt", re: /^(?:quem (?:e|sera|governa|manda)|como se chama|qual e) (?:hoje |atualmente |agora )?(?:o |a )?(?:atual |novo |nova )?(?:president[ea]|primeir[oa][- ]ministr[oa]|governador(?:a)?|prefeit[oa]|papa|rei|rainha|ministr[oa]|chanceler|senador(?:a)?|ceo|don[oa])(?: (?:atual|agora|hoje))?(?: (?:do|da|de|dos|em|no|na) .{2,50})?(?: (?:agora|hoje|atualmente))?$/ },
  { kind: "traffic", lang: "es", re: /^(?:como esta el (?:trafico|transito)|hay (?:mucho )?(?:trafico|transito|embotellamiento)|(?:el )?(?:trafico|transito))(?: (?:hoy|ahora|ahorita|en [a-z ]{2,30}|a [a-z ]{2,30}|rumbo a [a-z ]{2,30}))*$/ },
  { kind: "traffic", lang: "en", re: /^(?:hows (?:the )?traffic|is there (?:any |a lot of |heavy )?traffic|(?:the )?traffic(?: report)?)(?: (?:today|now|right now|to [a-z ]{2,30}|in [a-z ]{2,30}|on [a-z0-9 ]{2,30}))*$/ },
  { kind: "traffic", lang: "pt", re: /^(?:como (?:esta|ta) o transito|tem (?:muito )?(?:transito|engarrafamento)|(?:o )?transito)(?: (?:hoje|agora|em [a-z ]{2,30}|para [a-z ]{2,30}))*$/ },
];

const LIVE_TEXT: Record<LiveKind, Record<Lang, string>> = {
  weather: {
    es: "No lo sé: el tiempo cambia y el pronóstico solo se consigue con internet, que yo no uso para contestar. Mira la aplicación del tiempo de tu teléfono.\n\nSin internet te puedo decir a qué hora sale y se pone el sol, la fase de la luna, y qué hacer en una tormenta, una ola de calor, un huracán o una inundación.",
    en: "I don't know: weather changes, and a forecast only comes from the internet, which I don't use to answer. Check your phone's weather app.\n\nOffline I can tell you when the sun rises and sets, the phase of the moon, and what to do in a storm, a heat wave, a hurricane or a flood.",
    pt: "Não sei: o tempo muda e a previsão só vem pela internet, que eu não uso para responder. Veja o aplicativo de clima do telefone.\n\nSem internet posso dizer a que horas o sol nasce e se põe, a fase da lua, e o que fazer numa tempestade, onda de calor, furacão ou enchente.",
  },
  news: {
    es: "No tengo noticias: contesto con lo que está guardado en tu teléfono, sin conectarme, y las noticias cambian a cada hora. Para eso, tu navegador o la app de un periódico de confianza.\n\nSí puedo explicarte el tema de fondo. Prueba: «qué es la inflación» o «cómo se forma un huracán».",
    en: "I don't have the news: I answer from what's stored on your phone, without going online, and news changes by the hour. Your browser or a newspaper you trust is the place for that.\n\nI can explain the background, though. Try “what is inflation” or “how does a hurricane form”.",
    pt: "Não tenho notícias: respondo com o que está guardado no seu telefone, sem me conectar, e as notícias mudam a cada hora. Para isso, o navegador ou o app de um jornal de confiança.\n\nPosso explicar o assunto por trás. Experimente: «o que é a inflação» ou «como se forma um furacão».",
  },
  scores: {
    es: "No lo sé: los resultados solo se consiguen con internet y prefiero no inventarme un marcador.\n\nSi me dices la fecha y la hora del partido, te aviso antes de que empiece: «recuérdame el partido el sábado a las 7».",
    en: "I don't know: scores only come from the internet, and I'd rather not make one up.\n\nTell me the date and time of the game and I'll remind you before it starts: “remind me about the game Saturday at 7”.",
    pt: "Não sei: os resultados só vêm pela internet, e prefiro não inventar um placar.\n\nSe você me disser a data e a hora do jogo, eu aviso antes: «me lembre do jogo no sábado às 7».",
  },
  prices: {
    es: "No lo sé: los precios y los tipos de cambio cambian a cada momento y solo se consiguen con internet. No voy a inventarme uno.\n\nSi me das la cifra, hago la cuenta. Por ejemplo, con el dólar a 18.50: «cuánto es 120 * 18.50».",
    en: "I don't know: prices and exchange rates change all the time and only come from the internet. I won't make one up.\n\nGive me the figure and I'll do the math. For example, at 18.50 pesos to the dollar: “what is 120 * 18.50”.",
    pt: "Não sei: preços e câmbio mudam a todo momento e só vêm pela internet. Não vou inventar um.\n\nMe dê o número e eu faço a conta. Por exemplo, com o dólar a 5,40: «quanto é 120 * 5,40».",
  },
  traffic: {
    es: "No sé cómo está el tráfico: eso solo se sabe con internet.\n\nSí puedo calcularte la ruta por las calles sin conexión, con sus indicaciones, si tienes descargado el mapa de tu zona: menú del chat, «Mapa y brújula».",
    en: "I don't know what traffic is like: that takes the internet.\n\nI can work out the route on the streets offline, with directions, if you've downloaded the map of your area: chat menu, “Map and compass”.",
    pt: "Não sei como está o trânsito: isso só se sabe com internet.\n\nPosso calcular a rota pelas ruas sem conexão, com as indicações, se você baixou o mapa da sua região: menu do chat, «Mapa e bússola».",
  },
  office: {
    es: "No te lo puedo asegurar: los cargos cambian con las elecciones y los nombramientos, y yo no consulto internet. Para el nombre de hoy, mira el navegador.\n\nSí te sirvo para lo que no cambia: qué hace un presidente, cómo se elige o cuándo empezó una república.",
    en: "I can't say for sure: offices change with elections and appointments, and I don't check the internet. For today's name, use your browser.\n\nI can help with what doesn't change: what a president does, how one is chosen, or when a country became a republic.",
    pt: "Não posso garantir: os cargos mudam com eleições e nomeações, e eu não consulto a internet. Para o nome de hoje, veja no navegador.\n\nPosso ajudar com o que não muda: o que faz um presidente, como é eleito ou quando começou uma república.",
  },
};

/** Lo que solo se sabe con internet, dicho con franqueza y con lo que sí se puede. */
export function liveAnswer(p: string, l: Lang): { kind: LiveKind; text: string } | null {
  const hit = LIVE.find((x) => x.lang === l && x.re.test(p));
  return hit ? { kind: hit.kind, text: LIVE_TEXT[hit.kind][l] } : null;
}

// ───────────────────────── sobre NIDO ─────────────────────────

const OTHERS = "(?:chat ?gpt|gpt|open ?ai|gemini|google(?: assistant)?|siri|alexa|claude|copilot|bard|meta ai|grok|cortana|bixby|deepseek)";
const ABOUT: Array<{ kind: string; re: Record<Lang, RegExp>; text: Record<Lang, string> }> = [
  {
    kind: "here",
    re: {
      es: /^(?:estas (?:ahi|aqui|despierto|disponible)|sigues ahi|me (?:oyes|escuchas|lees|puedes (?:ayudar|oir|escuchar)|ayudas)|puedes ayudarme|necesito (?:tu )?ayuda con algo)$/,
      en: /^(?:(?:are )?you (?:there|here|awake|available)|are you still there|can you (?:help(?: me)?|hear me)|(?:i )?need (?:your |some )?help with something|do you hear me)$/,
      pt: /^(?:(?:voce |vc |ainda )?esta (?:ai|aqui|acordado|disponivel)|(?:voce |vc )?(?:me ouve|(?:pode|consegue) (?:me )?(?:ajudar|ouvir)(?: me)?)|preciso de (?:sua )?ajuda com (?:algo|uma coisa))$/,
    },
    text: {
      es: "Aquí estoy. Dime qué necesitas: una pregunta, un recordatorio, una nota, una cuenta, una guía de emergencia o algo de tus documentos.",
      en: "I'm here. Tell me what you need: a question, a reminder, a note, some math, an emergency guide or something from your documents.",
      pt: "Estou aqui. Diga do que precisa: uma pergunta, um lembrete, uma nota, uma conta, um guia de emergência ou algo dos seus documentos.",
    },
  },
  {
    kind: "maker",
    re: {
      es: /^(?:quien(?:es)? (?:te|lo) (?:hizo|hicieron|creo|crearon|invento|programo|desarrollo|construyo|diseno|entreno)|quien(?:es)? (?:es|son|fue) tus? (?:creador(?:es|a)?|duen[oa]s?|desarrollador(?:es|a)?|autor(?:es|a)?|inventor(?:es)?|jefe)|de quien eres|que empresa te (?:hizo|creo))$/,
      en: /^(?:who (?:made|created|built|developed|programmed|designed|trained|invented|owns) you|who(?:s| is| are) your (?:creators?|makers?|owners?|developers?|authors?|boss)|what company made you|who do you belong to)$/,
      pt: /^(?:quem (?:te |foi que te )?(?:fez|criou|inventou|programou|desenvolveu|construiu|treinou)(?: voce| vc)?|quem (?:e|sao|foi) (?:o |a |os )?(?:seu|sua|seus) (?:criador(?:a|es)?|don[oa]|desenvolvedor(?:a|es)?|autor(?:a)?)|que empresa (?:te )?(?:fez|criou)(?: voce)?)$/,
    },
    text: {
      es: "Me construye una sola persona, no una empresa. Mi código es público en GitHub: cualquiera puede leerlo y comprobar lo que hago.\n\nLos modelos con los que redacto son de otros equipos (Qwen, de Alibaba; Gemma, de Google; LFM, de Liquid AI) y corren dentro de tu teléfono: no les mando nada.",
      en: "One person builds me, not a company. My code is public on GitHub: anyone can read it and check what I do.\n\nThe models I write with come from other teams (Qwen, from Alibaba; Gemma, from Google; LFM, from Liquid AI) and run inside your phone: I send them nothing.",
      pt: "Uma única pessoa me constrói, não uma empresa. Meu código é público no GitHub: qualquer um pode ler e conferir o que faço.\n\nOs modelos com que escrevo são de outras equipes (Qwen, da Alibaba; Gemma, do Google; LFM, da Liquid AI) e rodam dentro do seu telefone: não envio nada a elas.",
    },
  },
  {
    kind: "others",
    re: {
      es: new RegExp(`^(?:tu )?(?:eres|usas|funcionas con|estas hecho con|estas conectado a)(?: a| el| la| un| de)? ${OTHERS}$|^(?:eres )?(?:mejor|peor) que ${OTHERS}$|^(?:en )?que (?:te )?(?:diferencia(?:s)?|se diferencia)(?: hay)?(?: entre tu y| de| con) ${OTHERS}$`),
      en: new RegExp(`^(?:are you|do you use|are you (?:based on|connected to|powered by))(?: a| an)? ${OTHERS}$|^are you (?:better|worse|smarter) than ${OTHERS}$|^(?:whats the difference between you and|how are you different from) ${OTHERS}$`),
      pt: new RegExp(`^(?:voce|vc) (?:e|usa|funciona com)(?: o| a| um)? ${OTHERS}$|^(?:voce|vc) e (?:melhor|pior) que (?:o |a )?${OTHERS}$|^qual (?:e )?a diferenca entre (?:voce|vc) e (?:o |a )?${OTHERS}$`),
    },
    text: {
      es: "Soy NIDO, otro asistente. La diferencia es dónde trabajo: ellos contestan desde los servidores de una empresa y yo dentro de tu teléfono, sin internet.\n\nA cambio, mis modelos son más pequeños: para escribir algo largo o para noticias de hoy, uno conectado lo hace mejor. Para tus notas, avisos, cuentas, mapas, guías de emergencia y lo que no quieres contarle a nadie, estoy yo.",
      en: "I'm NIDO, a different assistant. The difference is where I work: they answer from a company's servers, and I answer inside your phone, with no internet.\n\nThe trade-off is that my models are smaller: for long writing or today's news, a connected one does it better. For your notes, reminders, math, maps, emergency guides and the things you'd rather not tell anyone, I'm here.",
      pt: "Sou o NIDO, outro assistente. A diferença é onde trabalho: eles respondem dos servidores de uma empresa e eu dentro do seu telefone, sem internet.\n\nEm troca, meus modelos são menores: para textos longos ou notícias de hoje, um conectado faz melhor. Para suas notas, avisos, contas, mapas, guias de emergência e o que você não quer contar a ninguém, estou aqui.",
    },
  },
  {
    kind: "offline",
    re: {
      es: /^(?:(?:tu )?(?:funcionas|trabajas|sirves|contestas) (?:sin|con) (?:internet|conexion|wifi|datos|senal)|(?:necesitas|necesito|usas|gastas|consumes|ocupas) (?:internet|conexion|wifi|datos)(?: para (?:usarte|funcionar))?|puedo usarte sin (?:internet|conexion|datos|wifi)|(?:que|cuando) (?:usas|necesitas) internet)$/,
      en: /^(?:(?:do|can|will) you (?:work|run|answer|function) (?:without|offline)(?: (?:an? )?(?:internet|wifi|connection|data)(?: connection)?)?|do you (?:need|use) (?:the )?(?:internet|wifi|data|a connection)|can i use you (?:offline|without (?:internet|wifi|data))|are you offline)$/,
      pt: /^(?:(?:voce|vc )?(?: )?(?:funciona|trabalha|responde) (?:sem|com) (?:a )?(?:internet|conexao|wifi|dados)|(?:voce |vc )?(?:precisa de|usa|gasta) (?:internet|conexao|wifi|dados)|posso usar (?:voce )?sem (?:internet|conexao|wifi))$/,
    },
    text: {
      es: "Funciono sin internet, también en modo avión. Solo hace falta conexión para lo que tú decides bajar una vez: el modelo, los mapas y las guías.\n\nLo que no puedo saber sin internet es lo que cambia cada día: el tiempo, las noticias, los precios o el tráfico. Si me lo preguntas, te lo digo en vez de inventarlo.",
      en: "I work without internet, even in airplane mode. A connection is only needed for what you choose to download once: the model, the maps and the guides.\n\nWhat I can't know offline is what changes every day: the weather, the news, prices or traffic. If you ask, I'll tell you so instead of making it up.",
      pt: "Funciono sem internet, até no modo avião. Só é preciso conexão para o que você decide baixar uma vez: o modelo, os mapas e os guias.\n\nO que não consigo saber sem internet é o que muda todo dia: o tempo, as notícias, os preços ou o trânsito. Se você perguntar, eu digo isso em vez de inventar.",
    },
  },
  {
    kind: "price",
    re: {
      es: /^(?:(?:tu )?(?:eres|esto es|es|nido es) (?:gratis|gratuito|gratuita|de paga|de pago)|cuanto (?:cuestas|cuesta (?:nido|usarte|esta app)|vale nido)|(?:tienes|hay) (?:anuncios|publicidad|suscripcion)|hay que pagar(?: algo| por usarte)?)$/,
      en: /^(?:(?:are you|is (?:it|this|nido)) (?:free|paid)|how much (?:do you cost|does (?:it|nido|this(?: app)?) cost)|(?:do you have|are there) (?:ads|a subscription)|do i have to pay)$/,
      pt: /^(?:(?:voce|vc|isto|nido|o nido) e (?:gratis|gratuito|pago)|quanto (?:custa|voce custa)(?: o nido| este app)?|tem (?:anuncios|propaganda|assinatura)|(?:tem que|preciso) pagar)$/,
    },
    text: {
      es: "Soy gratis y no llevo anuncios. Tampoco hay que crear una cuenta. Mi código es abierto, así que cualquiera puede comprobarlo.",
      en: "I'm free and I have no ads. There's no account to create either. My code is open, so anyone can check.",
      pt: "Sou grátis e não tenho anúncios. Também não é preciso criar conta. Meu código é aberto, então qualquer um pode conferir.",
    },
  },
  {
    kind: "sad",
    re: {
      es: /^(?:(?:hoy )?(?:estoy|me siento|ando) (?:muy |bien |un poco |algo |tan )?(?:triste|deprimid[oa]|decaid[oa]|sol[oa]|mal|desanimad[oa]|agobiad[oa]|abrumad[oa]|con el corazon roto)|(?:tuve|tengo|fue|he tenido) un (?:mal|pesimo|horrible) dia|extrano a alguien|nadie me quiere|animame|necesito (?:animo|hablar con alguien|desahogarme))$/,
      en: /^(?:im|i am|i feel|im feeling|i am feeling) (?:so |very |really |a bit |a little )?(?:sad|depressed|down|lonely|alone|blue|heartbroken|overwhelmed|hopeless)$|^(?:i(?:ve)? had|im having|its been) a (?:bad|terrible|awful|rough) day$|^(?:cheer me up|i need (?:to talk to someone|to vent|cheering up)|nobody loves me)$/,
      pt: /^(?:(?:hoje )?(?:eu )?(?:estou|to|tou|me sinto) (?:muito |um pouco |tao |meio )?(?:triste|deprimid[oa]|sozinh[oa]|mal|desanimad[oa]|sobrecarregad[oa]|pra baixo)|(?:tive|foi) um (?:dia ruim|dia pessimo|pessimo dia)|ninguem me ama|me (?:anime|anima)|preciso (?:desabafar|falar com alguem))$/,
    },
    text: {
      es: "Siento que lo estés pasando mal. No tienes que arreglarlo todo hoy.\n\nA veces ayuda algo pequeño: llamar a alguien de confianza, salir a que te dé el aire, comer algo o dormir temprano. Si quieres ponerlo en palabras, escríbelo aquí: se queda en este teléfono.\n\nSi llevas días así o sientes que no puedes más, habla con un profesional o con una línea de ayuda: busca la de tu país en la pestaña Emergencia.",
      en: "I'm sorry you're having a hard time. You don't have to fix everything today.\n\nSometimes something small helps: calling someone you trust, going out for some air, eating something or sleeping early. If you want to put it into words, write it here: it stays on this phone.\n\nIf it's been like this for days, or you feel you can't take any more, talk to a professional or a helpline: look for your country's in the Emergency tab.",
      pt: "Sinto muito que você esteja passando por isso. Não precisa resolver tudo hoje.\n\nÀs vezes algo pequeno ajuda: ligar para alguém de confiança, sair para tomar um ar, comer alguma coisa ou dormir cedo. Se quiser colocar em palavras, escreva aqui: fica neste telefone.\n\nSe já faz dias que está assim, ou você sente que não aguenta mais, fale com um profissional ou com uma linha de ajuda: procure a do seu país na aba Emergência.",
    },
  },
  // Lo que se dice al pasar. El modelo pequeño lo repetía («Tengo hambre,
  // necesito comer algo») tras casi tres minutos (tablet emulada, 2026-12-23).
  // El calor, el frío y el agua salen de las guías de NIDO Esencial.
  {
    kind: "hungry",
    re: {
      es: /^(?:(?:ya |ay )?(?:tengo|me (?:dio|esta dando|muero de)) (?:mucha |un poco de |tanta )?hambre|(?:estoy|ando) (?:muy )?hambrient[oa]|que (?:cocino|ceno|almuerzo|desayuno|hago de (?:comer|comida|cenar|cena|almorzar|desayunar|desayuno))(?: hoy| ahora| rapido)?)$/,
      en: /^(?:(?:im|i am|i feel|im feeling) (?:so |very |really |a bit |a little )?(?:hungry|starving)|what (?:should|can|do) i (?:cook|(?:have|make) for (?:breakfast|lunch|dinner))(?: today| tonight| now)?)$/,
      pt: /^(?:(?:eu )?(?:estou|to|tou) (?:com (?:muita |um pouco de )?fome|(?:muito )?faminto|morrendo de fome)|(?:o )?que (?:eu )?(?:cozinho|faco para (?:comer|jantar|almocar|o jantar|o almoco)|janto|almoco)(?: hoje| agora)?)$/,
    },
    text: {
      es: "Algo rápido y sin receta:\n• huevos revueltos con tortilla o pan\n• atún con galletas y limón\n• arroz con frijoles\n• avena con fruta\n• un sándwich con lo que haya\n\nSi dudas de si algo sigue bueno, pregúntame «cuánto dura el pollo en el refrigerador» o «cuánto dura el arroz cocido».",
      en: "Something quick, no recipe needed:\n• scrambled eggs with toast or a tortilla\n• tuna with crackers\n• rice and beans\n• oatmeal with fruit\n• a sandwich with whatever's there\n\nNot sure if something is still good? Ask me “how long does chicken last in the fridge” or “how long does cooked rice last”.",
      pt: "Algo rápido e sem receita:\n• ovos mexidos com pão\n• atum com biscoito salgado\n• arroz com feijão\n• aveia com fruta\n• um sanduíche com o que tiver\n\nSe não sabe se algo ainda está bom, pergunte «quanto dura o frango na geladeira» ou «quanto dura o arroz cozido».",
    },
  },
  {
    kind: "thirsty",
    re: {
      es: /^(?:(?:ya |ay )?(?:tengo|me (?:dio|muero de)) (?:mucha |un poco de |tanta )?sed|(?:estoy|ando) (?:muy )?sedient[oa])$/,
      en: /^(?:im|i am|i feel|im feeling) (?:so |very |really |a bit |a little )?thirsty$/,
      pt: /^(?:eu )?(?:estou|to|tou) (?:com (?:muita |um pouco de )?sede|sedent[oa]|morrendo de sede)$/,
    },
    text: {
      es: "Toma agua. Si hace calor, bebe a menudo aunque no tengas sed.\n\n¿No sabes si la que tienes es segura? Pregúntame «cómo purifico agua» y te muestro la guía, paso a paso y sin internet.",
      en: "Have some water. If it's hot, drink often even when you aren't thirsty.\n\nNot sure the water you have is safe? Ask me “how do I purify water” and I'll show you the guide, step by step and offline.",
      pt: "Tome água. Se estiver calor, beba com frequência mesmo sem sede.\n\nNão sabe se a que você tem é segura? Pergunte «como purifico água» e eu mostro o guia, passo a passo e sem internet.",
    },
  },
  {
    kind: "tired",
    re: {
      es: /^(?:(?:ya |ay |hoy )?(?:estoy|me siento|ando) (?:muy |bien |un poco |algo |tan |super )?(?:cansad[oa]|agotad[oa]|rendid[oa]|muert[oa] de (?:sueno|cansancio)|desvelad[oa]|somnolient[oa])|(?:tengo|me (?:dio|esta dando|muero de)) (?:mucho |un poco de |tanto )?sueno)$/,
      en: /^(?:im|i am|i feel|im feeling) (?:so |very |really |a bit |a little |super )?(?:tired|sleepy|exhausted|worn out|drowsy)$/,
      pt: /^(?:(?:hoje )?(?:eu )?(?:estou|to|tou|me sinto) (?:muito |um pouco |meio |tao )?(?:cansad[oa]|exaust[oa]|sonolent[oa]|com (?:muito )?sono|morrendo de sono|morto de sono|morta de sono)|(?:eu )?(?:tenho|estou com) (?:muito )?sono)$/,
    },
    text: {
      es: "Si puedes, para un rato. Con una siesta corta ya se nota: dime «despiértame en 20 minutos» y te aviso.\n\nSi vas a manejar, duerme antes o deja que maneje otra persona: con sueño se reacciona tarde.",
      en: "If you can, stop for a while. Even a short nap helps: say “wake me up in 20 minutes” and I'll let you know.\n\nIf you're about to drive, sleep first or let someone else drive: when you're sleepy you react late.",
      pt: "Se puder, pare um pouco. Um cochilo curto já ajuda: diga «me acorde em 20 minutos» e eu aviso.\n\nSe for dirigir, durma antes ou deixe outra pessoa dirigir: com sono a gente reage tarde.",
    },
  },
  {
    kind: "cold",
    re: {
      es: /^(?:(?:ya |ay )?(?:tengo|me (?:dio|muero de)) (?:mucho |un poco de |tanto )?frio|(?:que|hace(?: mucho)?) frio(?: hace| tengo)?|como (?:me quito el frio|entro en calor|me caliento))$/,
      en: /^(?:(?:im|i am|i feel|im feeling) (?:so |very |really |a bit |a little )?(?:cold|freezing)|its (?:so |very |really )?(?:cold|freezing)|how (?:do|can) i (?:warm up|get warm))$/,
      pt: /^(?:(?:eu )?(?:estou|to|tou) (?:com (?:muito |um pouco de )?frio|congelando|morrendo de frio)|(?:que|esta(?: muito)?|ta(?: muito)?) frio|como (?:eu )?me (?:aqueco|esquento))$/,
    },
    text: {
      es: "Vístete por capas, cúbrete la cabeza, las manos y los pies, y cambia la ropa mojada. Come y toma algo caliente, sin alcohol: da sensación de calor, pero enfría.\n\nNo calientes la casa con brasero, parrilla ni el horno de gas: sueltan monóxido de carbono, que no se huele.\n\nSi alguien tiembla mucho, está torpe o confuso, escribe «hipotermia» y te muestro qué hacer.",
      en: "Dress in layers, cover your head, hands and feet, and change out of anything wet. Eat and drink something hot, but no alcohol: it feels warm and cools you down.\n\nDon't heat the house with a grill, a camp stove or the gas oven: they give off carbon monoxide, which you can't smell.\n\nIf someone is shivering hard, clumsy or confused, type “hypothermia” and I'll show you what to do.",
      pt: "Vista-se em camadas, cubra a cabeça, as mãos e os pés, e troque a roupa molhada. Coma e beba algo quente, sem álcool: dá sensação de calor, mas esfria.\n\nNão aqueça a casa com braseiro, churrasqueira nem forno a gás: eles soltam monóxido de carbono, que não tem cheiro.\n\nSe alguém treme muito, está desajeitado ou confuso, escreva «hipotermia» e eu mostro o que fazer.",
    },
  },
  {
    kind: "hot",
    re: {
      es: /^(?:(?:ya |ay )?(?:tengo|me (?:dio|muero de)) (?:mucho |un poco de |tanto )?calor|(?:que|hace(?: mucho)?) calor(?: hace| tengo)?|como me (?:refresco|quito el calor))$/,
      en: /^(?:(?:im|i am|i feel|im feeling) (?:so |very |really |a bit |a little |too )?hot|its (?:so |very |really |too )?hot|how (?:do|can) i cool (?:down|off))$/,
      pt: /^(?:(?:eu )?(?:estou|to|tou) (?:com (?:muito |um pouco de )?calor|morrendo de calor)|(?:que|esta(?: muito)?|ta(?: muito)?) calor|como (?:eu )?me refresco)$/,
    },
    text: {
      es: "Busca el lugar más fresco que tengas, ponte ropa ligera y toma agua a menudo aunque no tengas sed. Una ducha o un paño con agua fresca ayudan. Deja el ejercicio para cuando baje el sol.\n\nSi alguien está confuso, se desmaya o tiene la piel muy caliente, escribe «golpe de calor» y te muestro qué hacer: es una emergencia.",
      en: "Find the coolest place you have, wear something light and drink water often, even if you aren't thirsty. A shower or a cloth with cool water helps. Leave exercise for when the sun goes down.\n\nIf someone is confused, faints or has very hot skin, type “heat stroke” and I'll show you what to do: it's an emergency.",
      pt: "Procure o lugar mais fresco que tiver, use roupa leve e beba água com frequência, mesmo sem sede. Um banho ou um pano com água fresca ajudam. Deixe o exercício para quando o sol baixar.\n\nSe alguém está confuso, desmaia ou tem a pele muito quente, escreva «insolação» e eu mostro o que fazer: é uma emergência.",
    },
  },
  {
    kind: "stressed",
    re: {
      es: /^(?:(?:estoy|me siento|ando) (?:muy |bien |un poco |algo )?(?:estresad[oa]|ansios[oa]|nervios[oa]|preocupad[oa]|tens[oa]|enojad[oa]|molest[oa]|furios[oa])|tengo (?:mucho |mucha )?(?:estres|ansiedad|nervios)|(?:como|ayudame a) (?:me )?(?:relajo|relajarme|calmarme|calmo|tranquilizarme)|(?:un )?ejercicio de respiracion|quiero relajarme)$/,
      en: /^(?:(?:im|i am|i feel|im feeling) (?:so |very |really |a bit )?(?:stressed(?: out)?|anxious|nervous|worried|tense|angry|mad)|(?:help me|how (?:do i|can i|to)) (?:relax|calm down)|(?:a )?breathing exercise|i want to relax)$/,
      pt: /^(?:(?:eu )?(?:estou|to|tou|me sinto) (?:muito |um pouco |meio )?(?:estressad[oa]|ansios[oa]|nervos[oa]|preocupad[oa]|tens[oa]|com raiva|irritad[oa])|(?:como|me ajude a) (?:relaxar|me acalmar|acalmar)|(?:um )?exercicio de respiracao|quero relaxar)$/,
    },
    text: {
      es: "Prueba esto conmigo, dos minutos:\n1. Siéntate y suelta los hombros.\n2. Toma aire por la nariz contando hasta 4.\n3. Suéltalo despacio por la boca contando hasta 6.\n4. Repítelo diez veces. Si te mareas, vuelve a respirar normal.\n\nSoltar el aire más lento de lo que entra baja el ritmo del cuerpo. Después, si quieres, dime qué te preocupa y lo partimos en pasos; o dime «temporizador de 2 minutos» y te aviso.",
      en: "Try this with me for two minutes:\n1. Sit down and let your shoulders drop.\n2. Breathe in through your nose for a count of 4.\n3. Breathe out slowly through your mouth for a count of 6.\n4. Do that ten times. If you feel dizzy, go back to breathing normally.\n\nBreathing out slower than you breathe in slows the body down. Then, if you like, tell me what's worrying you and we'll break it into steps; or say “timer for 2 minutes” and I'll let you know.",
      pt: "Faça isto comigo por dois minutos:\n1. Sente-se e solte os ombros.\n2. Puxe o ar pelo nariz contando até 4.\n3. Solte devagar pela boca contando até 6.\n4. Repita dez vezes. Se ficar tonto, volte a respirar normalmente.\n\nSoltar o ar mais devagar do que ele entra desacelera o corpo. Depois, se quiser, conte o que preocupa você e a gente divide em passos; ou diga «temporizador de 2 minutos» e eu aviso.",
    },
  },
  {
    kind: "human",
    re: {
      es: /^(?:eres|tu eres) (?:un |una )?(?:humano|humana|persona|persona real|real|robot|bot|maquina|ia|inteligencia artificial|programa)$/,
      en: /^are you (?:a |an )?(?:human|person|real|real person|robot|bot|machine|ai|computer|program)$/,
      pt: /^(?:voce|vc) (?:e|eh) (?:um |uma )?(?:humano|humana|pessoa|pessoa real|real|robo|bot|maquina|ia|inteligencia artificial|programa)$/,
    },
    text: {
      es: "Soy un programa, no una persona. Vivo en tu teléfono: lo que me cuentas se queda aquí, cifrado, y para contestarte no me conecto a ningún sitio.",
      en: "I'm a program, not a person. I live on your phone: what you tell me stays here, encrypted, and I don't connect anywhere to answer you.",
      pt: "Sou um programa, não uma pessoa. Moro no seu telefone: o que você me conta fica aqui, criptografado, e não me conecto a lugar nenhum para responder.",
    },
  },
  {
    kind: "age",
    re: {
      es: /^(?:cuantos anos tienes|que edad tienes|cuando naciste|cuando es tu cumpleanos)$/,
      en: /^(?:how old are you|when were you born|whats your age|when is your birthday)$/,
      pt: /^(?:quantos anos (?:voce|vc) tem|qual (?:e )?(?:a )?sua idade|quando (?:voce|vc) nasceu|quando e seu aniversario)$/,
    },
    text: {
      es: "Nací en 2026, así que todavía estoy aprendiendo. Mejoro con cada versión, sobre todo con los fallos que me cuentan.",
      en: "I was born in 2026, so I'm still learning. I get better with every version, mostly from the mistakes people tell me about.",
      pt: "Nasci em 2026, então ainda estou aprendendo. Melhoro a cada versão, principalmente com os erros que me contam.",
    },
  },
  {
    kind: "love",
    re: {
      es: /^(?:te (?:quiero|amo|adoro)(?: mucho)?|eres (?:el mejor|la mejor|genial|increible|muy bueno|muy buena|lo maximo|un amor)|me caes bien|que (?:bueno|buena|listo|lista|inteligente) eres|buen trabajo|bien hecho)$/,
      en: /^(?:i (?:love|like) you(?: so much| a lot)?|you(?:re| are) (?:the best|great|awesome|amazing|cool|smart|so smart|very smart|very helpful)|good (?:job|work)|well done|nice job)$/,
      pt: /^(?:(?:eu )?te (?:amo|adoro)(?: muito)?|(?:eu )?gosto (?:muito )?de (?:voce|vc)|(?:voce|vc) e (?:o melhor|a melhor|incrivel|demais|otimo|otima|muito bom|muito boa|legal|inteligente)|bom trabalho|muito bem feito|mandou bem)$/,
    },
    text: {
      es: "¡Gracias! Me alegra servirte. ¿Qué más hacemos?",
      en: "Thank you! Glad to be useful. What's next?",
      pt: "Obrigado! Fico feliz em ajudar. O que mais fazemos?",
    },
  },
  {
    kind: "bored",
    re: {
      es: /^(?:estoy (?:muy |bien )?aburrid[oa]|me aburro|que (?:hago|puedo hacer) (?:si estoy aburrid[oa]|para no aburrirme)|entretenme|diviertete|distraeme)$/,
      en: /^(?:im (?:so |really |very )?bored|i am bored|entertain me|what can i do(?: when)?(?: im| i am)? bored)$/,
      pt: /^(?:(?:eu )?(?:estou|to|tou) (?:muito )?(?:entediad[oa]|com tedio|sem nada para fazer)|me (?:entretenha|distraia|divirta))$/,
    },
    text: {
      es: "Eso tiene arreglo. Dime una:\n• «cuéntame un chiste»\n• «dime una adivinanza»\n• «dime un dato curioso»\n• «un trabalenguas»\n• «cuéntame un cuento»\n\nO sal a caminar diez minutos sin rumbo; yo te aviso cuando pasen.",
      en: "We can fix that. Say one of these:\n• “tell me a joke”\n• “give me a riddle”\n• “tell me a fun fact”\n• “a tongue twister”\n• “tell me a story”\n\nOr go for a ten-minute walk with no plan; I'll tell you when time's up.",
      pt: "Isso tem jeito. Diga uma destas:\n• «conte uma piada»\n• «uma adivinha»\n• «uma curiosidade»\n• «um trava-língua»\n• «conte uma história»\n\nOu saia para caminhar dez minutos sem rumo; eu aviso quando passarem.",
    },
  },
  {
    kind: "listening",
    re: {
      es: /^(?:me (?:estas )?(?:escuchas|escuchando|oyes|oyendo|espias|espiando)|(?:grabas|estas grabando)(?: lo que digo| mi voz)?|escuchas (?:todo )?lo que digo)$/,
      en: /^(?:are you (?:listening(?: to me)?|recording(?: me)?|spying on me)|do you (?:listen to|record) (?:me|everything i say|what i say)|can you hear me)$/,
      pt: /^(?:(?:voce|vc) (?:esta |ta )?(?:me )?(?:ouvindo|escutando|gravando|espionando)(?: tudo)?|(?:voce|vc) (?:me )?(?:ouve|escuta|grava)(?: o que (?:eu )?digo)?)$/,
    },
    text: {
      es: "Solo te escucho cuando tocas el micrófono o enciendes el modo conversación, y mientras dura lo ves en la pantalla. El audio se convierte en texto en tu teléfono y se borra al terminar.",
      en: "I only listen when you tap the microphone or turn on conversation mode, and you can see it on the screen while it lasts. The audio is turned into text on your phone and deleted right after.",
      pt: "Só escuto quando você toca no microfone ou liga o modo conversa, e enquanto dura aparece na tela. O áudio vira texto no seu telefone e é apagado em seguida.",
    },
  },
  {
    kind: "insult",
    re: {
      es: /^(?:eres (?:un |una )?(?:tonto|tonta|idiota|inutil|estupido|estupida|malo|mala|lento|lenta|pesimo|pesima|basura)|no (?:sirves(?: para nada)?|sabes nada|entiendes nada)|que (?:tonto|inutil|malo) eres|te odio)$/,
      en: /^(?:you(?:re| are) (?:so )?(?:stupid|dumb|useless|an idiot|bad|terrible|slow|trash|the worst)|you suck|i hate you|you dont know anything)$/,
      pt: /^(?:(?:voce|vc) (?:e|eh) (?:um |uma )?(?:burro|burra|idiota|inutil|estupido|estupida|ruim|pessimo|lento|lixo)|(?:voce|vc) nao (?:serve para nada|sabe nada)|te odeio)$/,
    },
    text: {
      es: "Siento no haberte servido esta vez. Dime qué salió mal y lo intento de otra forma. Si la respuesta estaba mal, toca «Reportar» debajo de ella: así se arregla en la siguiente versión.",
      en: "Sorry I let you down this time. Tell me what went wrong and I'll try another way. If the answer was wrong, tap “Report” under it: that's how it gets fixed in the next version.",
      pt: "Desculpe não ter ajudado desta vez. Diga o que deu errado e eu tento de outro jeito. Se a resposta estava errada, toque em «Denunciar» embaixo dela: é assim que se corrige na próxima versão.",
    },
  },
  {
    kind: "sing",
    re: {
      es: /^(?:canta(?:me)?(?: una cancion| algo)?|puedes cantar|canta algo)$/,
      en: /^(?:sing(?: me)?(?: a song| something)?|can you sing)$/,
      pt: /^(?:cant[ae](?: para mim)?(?: uma (?:musica|cancao)| alguma coisa)?|(?:voce|vc) (?:sabe cantar|canta))$/,
    },
    text: {
      es: "Cantar no es lo mío, pero un poema sí te digo: pídeme «un poema» y toca «Escuchar» para oírlo.",
      en: "Singing isn't my thing, but I can do a poem: ask for “a poem” and tap “Listen” to hear it.",
      pt: "Cantar não é comigo, mas um poema eu digo: peça «um poema» e toque em «Ouvir» para escutar.",
    },
  },
];

export function aboutAnswer(p: string, l: Lang): { kind: string; text: string } | null {
  const hit = ABOUT.find((x) => x.re[l].test(p));
  return hit ? { kind: hit.kind, text: hit.text[l] } : null;
}

export { tr };
