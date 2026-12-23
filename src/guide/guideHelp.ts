/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * guideHelp.ts — la guía que contesta (2026-12-21).
 *
 * «¿Cómo hago un respaldo?», «where are the maps?», «como mudo o modelo»
 * iban al modelo o a la Wikipedia guardada, y ninguno de los dos conoce esta
 * app: podían inventar un botón. Aquí se reconoce la pregunta sobre NIDO y se
 * contesta con la lección de la guía integrada, palabra por palabra, sin
 * modelo.
 *
 * Dos piezas puras:
 *   - `guideTopicFor`: para el CHAT. Precisión antes que alcance: exige una
 *     forma de pregunta de uso y un verbo con su objeto de la app. «¿Cómo
 *     cambio una llanta?» o «cómo hago un respaldo del iPhone» no son
 *     nuestras y siguen su camino.
 *   - `rankLessons`: para el buscador DENTRO de la guía. Alcance antes que
 *     precisión: quien busca ahí ya dijo que pregunta por la app.
 *
 * Sin dependencias, igual en móvil y PC: cada app traduce el tema a su
 * lección (GUIDE_TOPIC_LESSONS en su catálogo).
 */

export type GuideTopic =
  | "backup"
  | "erase"
  | "panic"
  | "lock"
  | "models"
  | "usb"
  | "accel"
  | "appearance"
  | "tone"
  | "problems"
  | "voice"
  | "photos"
  | "packShare"
  | "p2p"
  | "maps"
  | "library"
  | "wikipedia"
  | "documents"
  | "scanned"
  | "research"
  | "scheduledTasks"
  | "reminders"
  | "notes"
  | "calendar"
  | "contacts"
  | "forget"
  | "cpr";

export function foldGuide(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[¿?¡!.,;:«»"“”'’()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** La pregunta de uso: cómo, dónde, se puede. Sin ella el chat no entra aquí. */
const FRAME =
  /^(?:(?:oye|hola|nido|hey|hi|oi|por favor|please|una pregunta|quiero saber|quisiera saber|dime|tell me|me diz|me diga|explicame|explain|no se|no entiendo|i want to know|quero saber) )*(?:y )?(?:como|donde|se puede|puedo|se pueden|es posible|hay (?:forma|manera|modo) de|que hago para|que tengo que hacer para|ensename a|how (?:do|can|to|would)|where (?:do|can|is|are)|can i|can you show me how to|is there a way to|is it possible to|show me how to|what do i do to|onde|da para|posso|e possivel|tem como|o que faco para|me ensina a)\b/;

/** Cosas de otros: el respaldo del iPhone o el mapa de Google no son la app. */
const NOT_OURS =
  /\b(?:whatsapp|telegram|iphone|ipad|icloud|google|gmail|outlook|facebook|instagram|tiktok|youtube|spotify|netflix|windows|mac|macbook|excel|word|chatgpt|gemini|alexa|siri|garmin|waze|minecraft|roblox|laptop|portatil|impresora|printer|impressora|router|modem|consola|camara|camera|coche|carro|auto|car|moto|avion|silla|chair|cadeira|cama|generador|generator|gerador|empresa|company|banco|bank)\b/;

const DET = "(?:(?:un|una|unos|unas|el|la|los|las|mi|mis|tu|tus|a|an|the|my|your|um|uma|o|os|as|meu|meus|minha|minhas|seu|sua|otro|otra|another|outro|outra|nuevo|nueva|new|novo|nova|algun|alguna|some|mas|more|mais) )*";
const HERE =
  "(?: (?:en|in|on|no|na|de|del|do|da|of|desde|from) (?:nido|la app|esta app|la aplicacion|(?:el|mi|este) (?:telefono|celular|movil)|(?:la|mi|esta) (?:tablet|computadora|compu|pc)|(?:the|this) app|(?:my|the|this) (?:phone|tablet|computer|pc)|(?:o|este) (?:app|aplicativo)|(?:o|meu|este) (?:telefone|celular|computador)))?(?: (?:sin internet|sin conexion|offline|without internet|sem internet|por favor|please|aqui|here))*";

/** «verbo + objeto» hasta el final de la frase, con la coletilla de la app. */
function ask(verbs: string, nouns: string, tail = HERE): RegExp {
  return new RegExp(`\\b(?:${verbs})[a-z]* (?:up |to |que |de |a )?${DET}(?:${nouns})${tail}$`);
}
const ADD = "agreg|anad|pon|met|cre|hag|hac|add|put|creat|mak|set|adicion|coloc|faz|fac|cri";
const GET = "descarg|baj|instal|consig|teng|download|install|get|baix|obten";
const CHANGE = "cambi|elij|eleg|escoj|escog|ajust|configur|chang|switch|choos|pick|set|select|adjust|mud|troc|escolh";
const ON_OFF = "activ|desactiv|pon|quit|apag|encend|prend|us|enabl|disabl|turn on|turn off|stop|start|use|ativ|desativ|lig|deslig|par|coloc";
const DROP = "borr|elimin|quit|delet|remov|eras|wip|clear|apag|exclu|limpi|limp";
const WHERE = "(?:donde|where|onde)(?: (?:esta|estan|veo|encuentro|hallo|is|are|do i find|can i find|do i see|fica|ficam|vejo|encontro|acho))?";

const TOPICS: ReadonlyArray<{ topic: GuideTopic; when: readonly RegExp[]; frameless?: boolean }> = [
  { topic: "panic", when: [/\b(?:boton de panico|panic button|botao de panico)\b/], frameless: true },
  {
    topic: "backup",
    when: [
      ask(`${ADD}|guard|sav|export|sac|restaur|recuper|restor|salv`, "respaldos?|copias? de seguridad|backups?|copias? de seguranca|respaldo de (?:mis datos|todo|mi memoria)|backup (?:de|of) (?:mis datos|todo|my data|everything|meus dados|tudo)"),
      /\b(?:respald[a-z]*|back up|fazer backup d[eo]s?) (?:my |mis |meus |mi |minha )?(?:datos|data|dados|todo|everything|tudo|memoria|memory|chats?|notas|notes|nido)\b/,
      /\b(?:pas[aeo]r?|muev[aeo]|mover|transfier[aeo]|transferir|move|transfer|passo|passar) (?:mis datos|mi memoria|todo|my data|my memory|everything|meus dados|minha memoria|tudo) (?:a|al|to|para)\b/,
    ],
  },
  { topic: "erase", when: [ask(DROP, "todo|todos mis datos|mis datos|everything|all my data|my data|tudo|todos os meus dados|meus dados")] },
  { topic: "forget", when: [/\b(?:borr|olvid|elimin|delet|forget|eras|apag|esquec|mak)[a-z]* .*\b(?:sabes de mi|recuerdas de mi|you know about me|remember about me|you forget|sabe (?:de|sobre) mim)\b/] },
  {
    topic: "lock",
    when: [
      ask(`${ON_OFF}|${ADD}`, "huella|bloqueo(?: con (?:huella|pin))?|bloqueo de la app|pin|fingerprint(?: lock)?|app lock|biometrics?|impressao digital|bloqueio"),
      /\b(?:bloque[a-z]*|proteg[a-z]*|protej[a-z]*|lock|protect|trav[a-z]*) (?:a )?(?:nido|la app|the app|o app|o nido)\b/,
    ],
  },
  {
    topic: "usb",
    when: [
      /\b(?:instal|install|pas|mand|envi|carg|met|transfer|send|load|put|copy|copi|mov|coloc|agreg|anad|add)[a-z]* .*\b(?:nido|model[a-z]*|paquetes?|packs?|pacotes?|mapas?|maps?|guias?|guides?) (?:.* )?(?:por|con|via|over|with|using|through|pelo|com) (?:el |un |the |a |o |um )?(?:cable|usb|cabo)\b/,
      /\binstal[a-z]* (?:a |o )?(?:nido|la app|the app|o app|modelos?|models?|(?:un|a|um) model[oe]?) (?:sin|without|sem) (?:usar |using )?(?:internet|conexion|a connection|conexao|wifi)\b/,
      /\b(?:pas|mand|envi|send|copi|copy|transfer|mov)[a-z]* (?:los |las |unos |un |el |the |a |o |os |um )?(?:modelos?|models?|paquetes?|packs?|mapas?|maps?|pacotes?) (?:desde|from|d[ao]|a partir d[ao]|de) (?:la |mi |una |un |my |a |the |o |meu |um )?(?:computadora|compu|pc|computer|ordenador|computador|notebook)\b/,
    ],
  },
  { topic: "accel", when: [ask(ON_OFF, "gpu|npu|aceleracion|acceleration|aceleracao")] },
  { topic: "models", when: [ask(`${CHANGE}|${GET}|${DROP}`, "modelos?(?: de (?:ia|inteligencia artificial))?|(?:ai |language )?models?|modelos? de linguagem")] },
  {
    topic: "appearance",
    when: [
      ask(`${CHANGE}|${ON_OFF}|agrand|aument|mak|increas`, "temas?(?: oscuro| claro)?|modo (?:oscuro|claro|noche)|idioma|lenguaje|letra(?: mas grande)?|tamano de (?:la )?(?:letra|texto)|(?:dark |light )?themes?|(?:dark|light|night) mode|languages?|(?:font|text) size|text (?:bigger|larger)|letters bigger|tema escuro|modo escuro|lingua|tamanho d[ao] (?:letra|texto)"),
      /\b(?:letra|texto) mas grande\b/,
    ],
  },
  {
    topic: "tone",
    when: [
      ask(CHANGE, "tono|personalidad|forma de hablar|tone|personality|way you talk|tom|personalidade|jeito de falar"),
      /\b(?:respondas?|contestes?|respuestas|answers?|replies|responda|respostas) (?:mas |more |mais )?(?:cort[ao]s?|breves?|short(?:er)?|brief(?:ly)?|curt[ao]s?)\b/,
      /\b(?:shorter|briefer|short|brief) (?:answers|replies)\b/,
    ],
  },
  {
    topic: "problems",
    frameless: true,
    when: [
      /^(?:nido |la app |the app |o app |esta app |this app |o nido )(?:se (?:me )?(?:cierra|traba|congela)|no (?:abre|funciona|responde)|crash(?:es|ed)?|keeps? (?:closing|crashing)|freezes|is (?:frozen|crashing)|fecha sozinh[ao]|trava|nao (?:abre|funciona))(?: sol[ao]| todo el tiempo| all the time)?$/,
      /^(?:por que|why (?:is|does|do|are)|porque) (?:nido |la app |the app |o app |o nido )?(?:se (?:me )?(?:cierra|traba)|(?:va|esta|anda|responde|contesta) (?:tan |muy )?lent[oa]|(?:nido |the app |it |you )?(?:is |are )?(?:so )?(?:slow|crash(?:ing)?)|(?:fica|esta|e) (?:tao |muito )?lent[oa]|fecha)(?: nido| la app| the app| o app)?$/,
    ],
  },
  {
    topic: "voice",
    when: [
      ask(`${ON_OFF}|dict`, "voz|voz alta|lectura en voz alta|dictado|manos libres|modo (?:manos libres|conversacion)|voice|voice input|read(?:ing)? aloud|hands ?-?free(?: mode)?|dictation|voz do app|leitura em voz alta|ditado|maos livres|modo maos livres"),
      /\b(?:(?:me )?(?:lea[sn]?|leas) (?:las |tus )?(?:respuestas|en voz alta)|read (?:me |out )?(?:the |your )?(?:answers|replies)(?: aloud| out loud)?|leia (?:as |suas )?(?:respostas|em voz alta))\b/,
      /\b(?:hablarte|hablar contigo|dictarte|talk to you|speak to you|falar com voce) (?:por voz|con la voz|by voice|with my voice|por voz)$/,
    ],
  },
  { topic: "photos", when: [/\b(?:pregunt|us|mand|analiz|ask|use|send|analyz|envi|pergunt)[a-z]* (?:algo )?(?:con|sobre|una?|about|with|a|com|uma?|de) ?(?:una? |a |la |mis |my |the |uma |minhas )?(?:fotos?|imagen(?:es)?|photos?|pictures?|images?|imagens?)$/] },
  { topic: "packShare", when: [
      new RegExp(`\\b(?:compart|shar)[a-z]* ${DET}(?:paquetes?|packs?|guias?|pacotes?|guides?)(?: .{0,30})?$`),
      // «mandar un paquete» a secas es el correo; con apellido, es nuestro.
      new RegExp(`\\b(?:envi|mand|pas|send|giv)[a-z]* ${DET}(?:packs?|(?:knowledge|nido) packs?|(?:paquetes?|pacotes?) (?:de conocimiento|de conhecimento|de nido|do nido))(?: .{0,30})?$`),
    ] },
  {
    topic: "p2p",
    when: [
      /\b(?:conect|emparej|agreg|anad|vincul|connect|pair|add|link|parei|adicion)[a-z]* .*\b(?:otro nido|another nido|outro nido|contacto de nido|nido contact|contato do nido|dos nidos|two nidos|codigo nido|nido code)\b/,
      /\b(?:mand|envi|escrib|send|writ|escrev)[a-z]* .*\bmensajes? .*\b(?:sin internet|bluetooth|nido)\b/,
      /\b(?:send|mand|envi)[a-z]* .*\b(?:messages?|mensagens?|mensagem) .*\b(?:without internet|bluetooth|sem internet|nido)\b/,
    ],
  },
  {
    topic: "maps",
    when: [
      ask(`${ADD}|${GET}|${DROP}|actualiz|updat|atualiz|import`, "mapas?(?: de (?!google)[a-z ]{2,25})?|maps?(?: (?:of|for) [a-z ]{2,25})?"),
      ask("abr|us|open|use", "mapas?|maps?", "(?: (?:de|en|in|of|do|no) (?:nido|la app|the app|o app)| sin internet| offline| sem internet)"),
      new RegExp(`^${WHERE} ${DET}(?:mapas?|maps?)${HERE}$`),
    ],
  },
  { topic: "wikipedia", when: [ask(`${GET}|${ADD}|${DROP}`, "wikipedia|enciclopedia|encyclopedia")] },
  { topic: "library", when: [ask(`${GET}|${ADD}|${DROP}|import|actualiz`, "paquetes?(?: de conocimiento)?|(?:knowledge )?packs?|pacotes?(?: de conhecimento)?|guias?|guides?")] },
  { topic: "scanned", when: [/\b(?:escane|scan|digitaliz|fotografi)[a-z]* (?:un |una |a |my |um |uma |mis |los )?(?:papel(?:es)?|documentos?|recibos?|papers?|documents?|receipts?|papeis)\b/] },
  { topic: "documents", when: [ask("import|sub|agreg|anad|carg|add|upload|load|adicion|carreg", "documentos?|pdfs?|archivos?|ficheros?|documents?|files?|arquivos?")] },
  { topic: "research", when: [ask(`${ON_OFF}|hag|hac|do|faz|fac`, "investigacion (?:profunda|a fondo)|modo (?:investigar|investigacion)|deep research|research mode|pesquisa (?:profunda|a fundo)")] },
  { topic: "scheduledTasks", when: [ask(`${ADD}|program|schedul|agend|${DROP}`, "tareas? programadas?|scheduled tasks?|tarefas? (?:programadas?|agendadas?)|resumen diario|daily summary|resumo diario")] },
  { topic: "reminders", when: [ask(`${ADD}|program|schedul|${DROP}`, "recordatorios?|reminders?|lembretes?|avisos? (?:de medicinas?|todos los dias)")] },
  { topic: "notes", when: [ask("guard|cre|hag|hac|escrib|sav|creat|writ|mak|salv|cri|faz|fac|busc|find|encuentr", "notas?|notes?", "(?: (?:en|in|no|na) (?:nido|la app|the app|o app))")] },
  { topic: "calendar", when: [ask(ADD, "(?:eventos?|citas?|events?|appointments?|compromissos?)(?: (?:al|en (?:el|mi)|to (?:the|my)|no|ao|na) (?:calendario|calendar|agenda))?")] },
  { topic: "contacts", when: [ask(`${ADD}|busc|llam|call|find|lig`, "contactos?|contacts?|contatos?")] },
  { topic: "cpr", when: [/\b(?:practic|practis|ensay|pratic|trein)[a-z]* (?:la |el |a )?(?:rcp|cpr|reanimacion)\b/] },
];

/** El tema de la guía que contesta esta pregunta del chat, o null. */
export function guideTopicFor(query: string): GuideTopic | null {
  if (query.length > 140) return null;
  const q = foldGuide(query);
  if (!q || NOT_OURS.test(q)) return null;
  const framed = FRAME.test(q);
  for (const { topic, when, frameless } of TOPICS) {
    if (!framed && !frameless) continue;
    if (when.some((re) => re.test(q))) return topic;
  }
  return null;
}

// ------------------------------------------------------------- buscador

export interface GuideLessonText {
  id: string;
  title: string;
  /** Qué es, pasos, ejemplos y consejo, juntos. */
  body: string;
}

/** Cómo llama la gente a cada cosa cuando no usa la palabra de la lección. */
const ALSO: Partial<Record<GuideTopic, string>> = {
  backup: "respaldo copia seguridad backup restaurar recuperar exportar cambiar telefono restore export phone seguranca trocar celular",
  erase: "borrar todo eliminar datos resetear reiniciar cero wipe reset delete everything apagar tudo zerar",
  panic: "panico emergencia borrar rapido urgente panic",
  lock: "huella pin bloqueo contrasena seguridad fingerprint lock password biometria bloqueio senha digital",
  models: "modelo ia cerebro inteligente rapido model ai brain faster smarter gemma qwen llama modelo inteligencia",
  usb: "usb cable computadora sin internet instalar pasar modelos computer without internet install send models offline computador cabo sem instalar",
  accel: "gpu npu rapido velocidad lento bateria speed fast slow velocidade",
  appearance: "tema oscuro claro color letra tamano idioma lenguaje dark light theme font size language escuro lingua letra cor",
  tone: "personalidad corto largo breve instrucciones personality short long instructions tom personalidade curto",
  problems: "error falla cierra traba lento crash bug slow freeze erro trava reportar report",
  voice: "voz hablar dictar leer escuchar manos libres microfono speak talk dictate read listen microphone falar ouvir ditar",
  photos: "foto imagen camara ver picture image camera photo imagem",
  packShare: "compartir enviar paquete share send pack compartilhar pacote",
  p2p: "contacto amigo mensaje bluetooth wifi familia chat friend message contact family amigo mensagem codigo code",
  maps: "mapa ruta gps brujula ubicacion hospital navegar direcciones route compass location navigate directions rota bussola",
  library: "paquete guia descargar biblioteca leer pack guide download library pacote baixar",
  wikipedia: "enciclopedia articulos internet offline encyclopedia articles artigos",
  documents: "pdf archivo documento importar file document import upload arquivo importar",
  scanned: "escanear papel recibo ocr scan paper receipt digitalizar papel",
  research: "investigar profunda fuentes deep research sources pesquisa",
  scheduledTasks: "programar automatico resumen diario schedule automatic daily summary agendar automatico",
  reminders: "recordatorio alarma aviso medicina pastilla reminder alarm medicine pill lembrete remedio",
  notes: "apuntar anotar lista escribir note write list anotar lista",
  calendar: "evento cita agenda event appointment schedule compromisso",
  contacts: "telefono llamar numero sms call phone number ligar numero",
  forget: "olvidar borrar corregir forget delete fix esquecer corrigir",
  cpr: "rcp cpr reanimacion corazon compresiones heart compressions reanimacao",
};

const EMPTY = new Set(
  "como puedo hacer hago para que el la los las un una de del en con mi mis se y o a me es si no por cual donde esta estan quiero how do i can the an to in on my is are of and what where want it with uma um os as do da no na meu minha faco posso onde quero nido app".split(" "),
);

function terms(text: string): string[] {
  return foldGuide(text)
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length > 1 && !EMPTY.has(w));
}

/** Misma raíz, o una errata de distancia uno en palabras de cinco o más. */
function alike(a: string, b: string): number {
  if (a === b) return 1;
  const n = Math.min(a.length, b.length);
  if (n >= 4 && a.slice(0, Math.max(4, n - 2)) === b.slice(0, Math.max(4, n - 2))) return 0.8;
  if (n >= 5 && Math.abs(a.length - b.length) <= 1 && oneEdit(a, b)) return 0.6;
  return 0;
}

function oneEdit(a: string, b: string): boolean {
  if (a.length > b.length) return oneEdit(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    // Sustitución, o dos letras cruzadas («mpaas»).
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.slice(i) === b.slice(i + 1);
}

/**
 * Las lecciones que responden a lo escrito, de mejor a peor. `topicOf` da el
 * tema de una lección, para sumar cómo la llama la gente.
 */
export function rankLessons(
  query: string,
  lessons: readonly GuideLessonText[],
  topicsOf: (lessonId: string) => readonly GuideTopic[],
  limit = 6,
): string[] {
  const want = [...new Set(terms(query))];
  if (want.length === 0) return [];
  const direct = guideTopicFor(query);
  const scored = lessons.map((lesson, order) => {
    const topics = topicsOf(lesson.id);
    const fields: Array<[string[], number]> = [
      [terms(lesson.title), 5],
      [topics.flatMap((topic) => terms(ALSO[topic] ?? "")), 4],
      [terms(lesson.body), 1],
    ];
    let score = direct !== null && topics.includes(direct) ? 20 : 0;
    let matched = 0;
    for (const w of want) {
      let best = 0;
      for (const [words, weight] of fields) {
        for (const x of words) best = Math.max(best, alike(w, x) * weight);
      }
      if (best > 0) matched++;
      score += best;
    }
    // Encontrar todas las palabras pesa más que encontrar una muy bien.
    return { id: lesson.id, order, score: score * (0.4 + 0.6 * (matched / want.length)) };
  });
  const top = Math.max(0, ...scored.map((x) => x.score));
  return scored
    .filter((x) => x.score > 0.5 && x.score >= top * 0.3)
    .sort((x, y) => y.score - x.score || x.order - y.order)
    .slice(0, limit)
    .map((x) => x.id);
}
