/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * verbsEs.ts: los verbos españoles, conjugados por reglas.
 *
 * El modelo pequeño no sabe conjugar («yo hago, tú haz, él hace»), así que las
 * formas salen de aquí. La lista es cerrada: de un verbo que no está no se dice
 * nada, porque suponerlo regular sería inventar. Todas las formas de la lista
 * están comprobadas contra un diccionario morfológico (verbs.test.ts guarda la
 * huella; scripts/idiomas/README.md dice cómo se repite la comprobación).
 */
export type EsTense = "pres" | "impf" | "pret" | "fut" | "cond" | "subj" | "subjImpf" | "imper";

/** Cambio de raíz en presente: pienso, cuento, pido, juego, envío, actúo. */
type Change = "ie" | "ue" | "i" | "í" | "ú";
interface Spec {
  change?: Change;
  /** Primera persona del presente («tengo»): manda también en el subjuntivo. */
  yo?: string;
  /** Raíz del pretérito fuerte («tuv»). */
  pret?: string;
  /** Raíz del futuro y el condicional («tendr»). */
  fut?: string;
  part?: string;
  ger?: string;
  /** Imperativo de tú. */
  tu?: string;
  /** Tiempos enteros que no siguen ninguna regla. */
  pres?: string;
  impf?: string;
  pretAll?: string;
  subj?: string;
}

const REG =
  "abandonar abrazar abrir aburrir acabar aceptar acercar acompañar aconsejar acordar acostar acostumbrar admitir afectar agarrar agradecer aguantar ahorrar alcanzar alegrar alquilar amar anotar anunciar añadir apagar aparcar aparecer aplicar apoyar apreciar aprender aprobar apuntar arreglar arrepentir asistir asustar atender atrever aumentar avanzar avisar ayudar bailar bajar bañar barrer beber besar borrar botar brincar bucear buscar calentar callar calmar cambiar caminar cancelar cansar cantar cargar casar castigar celebrar cenar cepillar cerrar charlar chocar cobrar cocinar coger colgar colocar combinar comenzar comer compartir comprar comprender comunicar concluir conectar confiar confirmar conocer conseguir construir consultar contar contestar continuar controlar convencer convertir copiar corregir correr cortar coser costar crear crecer creer criar cruzar cubrir cuidar cumplir curar dañar deber decidir dedicar dejar demostrar depender desaparecer desayunar descansar descargar descubrir desear despedir despertar destruir dibujar dirigir disculpar discutir disfrutar divertir dividir doblar doler dormir dudar durar echar educar elegir eliminar empezar empujar encantar encender encontrar enfadar enfermar engañar enojar enseñar entender enterar enterrar entrar entregar enviar equivocar escapar escoger esconder escribir escuchar esperar estacionar estudiar evitar examinar existir explicar extrañar fabricar faltar felicitar fijar firmar formar freír fumar funcionar ganar gastar girar grabar gritar guardar guiar gustar hablar heredar herir hervir huir importar incluir indicar insistir instalar intentar interesar invitar jugar juntar jurar ladrar lanzar lavar leer levantar limpiar llamar llegar llenar llevar llorar luchar mandar manejar marcar marchar matar medir mejorar mentir merecer meter mezclar mirar molestar montar morder mostrar mover mudar nacer nadar necesitar negar nevar notar obedecer obligar observar ocupar ocurrir odiar ofrecer olvidar operar ordenar organizar pagar parar parecer participar pasar pasear pedir pegar peinar pelear pensar perder perdonar permitir pertenecer pesar pescar picar pintar planchar platicar practicar preferir preguntar preocupar preparar presentar prestar probar prohibir prometer pronunciar proteger quedar quejar quemar quitar realizar recetar recibir recoger recomendar reconocer recordar reducir regalar regañar regar regresar reír relajar rentar reparar repartir repetir reservar respetar respirar responder reunir revisar rezar robar rogar romper saltar saludar secar seguir sembrar sentar sentir separar servir significar sonar sonreír soñar soplar subir sudar suceder sufrir sugerir sumar tapar tardar temblar temer terminar tirar tocar tomar toser trabajar traducir tratar usar utilizar vaciar vencer vender vestir viajar visitar vivir volar volver votar vomitar zurcir practicar cortar enseñar atragantar desmayar vigilar rellenar mojar sanar aclarar averiguar apretar gobernar calzar coleccionar entrenar pelar platicar quebrar tropezar resfriar resolver devolver envolver revolver cocer torcer acertar defender extender atravesar confesar negociar comprobar aprobar renovar rodar tostar almorzar esforzar reforzar competir impedir perseguir vestir derretir hervir invertir advertir digerir sustituir contribuir disminuir distribuir influir instruir conducir producir introducir deducir establecer permanecer padecer amanecer anochecer envejecer agarrar exigir fingir surgir ejercer mecer actuar situar evaluar graduar acentuar esquiar desviar variar aislar maullar aullar poseer proveer duchar afeitar maquillar acomodar adivinar alojar alimentar animar bostezar brillar concentrar contratar criticar cultivar depositar desarrollar desatar diseñar documentar enfocar engordar adelgazar ensayar estornudar explorar explotar expresar fallar flotar frenar generar golpear hornear ignorar iluminar imaginar imprimir iniciar inventar investigar jalar lamentar lastimar lograr madrugar masticar modificar nombrar opinar orar parquear patear pisar plantar publicar rascar recorrer rechazar registrar reclamar relacionar remar rendir resbalar resistir retirar rodear roncar salvar silbar soportar sospechar suspender tejer tender transformar triunfar valorar disparar arrancar atrapar aprovechar apostar asar atropellar atacar aterrizar despegar callar capturar cazar circular cocinar conversar copiar derramar desarmar desconectar deslizar destacar detestar devorar economizar empacar encargar enfriar enredar entretener estrenar evacuar excavar facturar festejar fregar gestionar heredar hidratar huir inflar inundar inyectar justificar levantar liberar mascar mejorar mimar mudar multiplicar navegar nevar obtener odiar ordeñar pecar pegar pellizcar perfeccionar persistir picar platicar podar presumir programar provocar pulir pulsar rasurar razonar recargar recuperar regatear reemplazar relatar renunciar resumir revelar sacar sacudir santiguar secuestrar señalar simular socorrer solicitar solucionar someter sospechar subrayar supervisar suplicar superar suspirar tachar talar teclear tocar tolerar torcer tragar transmitir trepar triturar tumbar vacunar vengar verificar voltear";

const IRR: Record<string, Spec> = {
  ser: { pres: "soy eres es somos sois son", impf: "era eras era éramos erais eran", pretAll: "fui fuiste fue fuimos fuisteis fueron", subj: "se", tu: "sé" },
  estar: { pres: "estoy estás está estamos estáis están", pret: "estuv", subj: "esté estés esté estemos estéis estén", tu: "está" },
  ir: { pres: "voy vas va vamos vais van", impf: "iba ibas iba íbamos ibais iban", pretAll: "fui fuiste fue fuimos fuisteis fueron", subj: "vay", tu: "ve", ger: "yendo", part: "ido" },
  haber: { pres: "he has ha hemos habéis han", pret: "hub", fut: "habr", subj: "hay", tu: "he" },
  dar: { pres: "doy das da damos dais dan", pretAll: "di diste dio dimos disteis dieron", subj: "dé des dé demos deis den" },
  ver: { pres: "veo ves ve vemos veis ven", impf: "veía veías veía veíamos veíais veían", pretAll: "vi viste vio vimos visteis vieron", subj: "ve", part: "visto" },
  prever: { pres: "preveo prevés prevé prevemos prevéis prevén", impf: "preveía preveías preveía preveíamos preveíais preveían", pretAll: "preví previste previó previmos previsteis previeron", subj: "preve", part: "previsto" },
  saber: { pres: "sé sabes sabe sabemos sabéis saben", pret: "sup", fut: "sabr", subj: "sep" },
  caber: { yo: "quepo", pret: "cup", fut: "cabr" },
  poder: { change: "ue", pret: "pud", fut: "podr", ger: "pudiendo" },
  querer: { change: "ie", pret: "quis", fut: "querr" },
  hacer: { yo: "hago", pret: "hic", fut: "har", part: "hecho", tu: "haz" },
  deshacer: { yo: "deshago", pret: "deshic", fut: "deshar", part: "deshecho", tu: "deshaz" },
  rehacer: { pres: "rehago rehaces rehace rehacemos rehacéis rehacen", pretAll: "rehíce rehiciste rehízo rehicimos rehicisteis rehicieron", fut: "rehar", part: "rehecho", tu: "rehaz", subj: "rehag" },
  satisfacer: { yo: "satisfago", pret: "satisfic", fut: "satisfar", part: "satisfecho", tu: "satisface" },
  decir: { change: "i", yo: "digo", pret: "dij", fut: "dir", part: "dicho", ger: "diciendo", tu: "di" },
  maldecir: { change: "i", yo: "maldigo", pret: "maldij", ger: "maldiciendo", tu: "maldice" },
  bendecir: { change: "i", yo: "bendigo", pret: "bendij", ger: "bendiciendo", tu: "bendice" },
  tener: { change: "ie", yo: "tengo", pret: "tuv", fut: "tendr", tu: "ten" },
  venir: { change: "ie", yo: "vengo", pret: "vin", fut: "vendr", tu: "ven", ger: "viniendo" },
  poner: { yo: "pongo", pret: "pus", fut: "pondr", part: "puesto", tu: "pon" },
  salir: { yo: "salgo", fut: "saldr", tu: "sal" },
  valer: { yo: "valgo", fut: "valdr" },
  traer: { yo: "traigo", pret: "traj" },
  caer: { yo: "caigo" },
  oír: { pres: "oigo oyes oye oímos oís oyen", subj: "oig", tu: "oye" },
  andar: { pret: "anduv" },
  oler: { pres: "huelo hueles huele olemos oléis huelen", subj: "huela huelas huela olamos oláis huelan" },
  errar: { pres: "yerro yerras yerra erramos erráis yerran", subj: "yerre yerres yerre erremos erréis yerren" },
  jugar: { change: "ue" },
  abrir: { part: "abierto" },
  cubrir: { part: "cubierto" },
  descubrir: { part: "descubierto" },
  escribir: { part: "escrito" },
  describir: { part: "descrito" },
  romper: { part: "roto" },
  morir: { change: "ue", part: "muerto" },
  volver: { change: "ue", part: "vuelto" },
  devolver: { change: "ue", part: "devuelto" },
  envolver: { change: "ue", part: "envuelto" },
  revolver: { change: "ue", part: "revuelto" },
  resolver: { change: "ue", part: "resuelto" },
  freír: { part: "frito" },
  mecer: { yo: "mezo" },
  cocer: { change: "ue", yo: "cuezo" },
  torcer: { change: "ue", yo: "tuerzo" },
};
for (const [base, prefixes] of [
  ["tener", "de man ob con sos entre re abs"],
  ["poner", "com pro su dis ex im o pos"],
  ["venir", "con pre inter"],
  ["traer", "dis con ex"],
] as const) {
  for (const p of prefixes.split(" ")) {
    const b = IRR[base]!;
    IRR[p + base] = {
      ...b,
      yo: p + b.yo,
      pret: p + b.pret,
      ...(b.fut ? { fut: p + b.fut } : {}),
      ...(b.part ? { part: p + b.part } : {}),
      ...(b.ger ? { ger: p + b.ger } : {}),
      // «mantén», «propón», «convén»: aguda, con tilde.
      ...(b.tu ? { tu: p + b.tu.replace("e", "é").replace("o", "ó") } : {}),
    };
  }
}

const CHANGES: Record<Change, string> = {
  ie: "acertar apretar arrepentir atender atravesar advertir calentar cerrar comenzar confesar convertir defender despertar digerir divertir empezar encender entender enterrar extender gobernar herir hervir invertir mentir negar nevar pensar perder preferir quebrar recomendar regar sembrar sentar sentir sugerir temblar tropezar tender fregar",
  ue: "acordar acostar almorzar aprobar colgar comprobar contar costar demostrar doler dormir encontrar esforzar morder mostrar mover probar recordar reforzar renovar rodar rogar sonar soñar tostar volar apostar",
  i: "competir conseguir corregir derretir despedir elegir impedir medir pedir perseguir repetir seguir servir vestir rendir reír sonreír freír",
  í: "confiar criar desviar enviar esquiar enfriar guiar resfriar vaciar variar aislar prohibir",
  ú: "actuar acentuar continuar evaluar graduar situar reunir maullar aullar",
};
const CHANGE_OF = new Map<string, Change>();
for (const [c, list] of Object.entries(CHANGES)) for (const v of list.split(" ")) CHANGE_OF.set(v, c as Change);

const E: Record<string, Record<"a" | "e" | "i", string[]>> = {
  pres: { a: ["o", "as", "a", "amos", "áis", "an"], e: ["o", "es", "e", "emos", "éis", "en"], i: ["o", "es", "e", "imos", "ís", "en"] },
  impf: { a: ["aba", "abas", "aba", "ábamos", "abais", "aban"], e: ["ía", "ías", "ía", "íamos", "íais", "ían"], i: ["ía", "ías", "ía", "íamos", "íais", "ían"] },
  pret: { a: ["é", "aste", "ó", "amos", "asteis", "aron"], e: ["í", "iste", "ió", "imos", "isteis", "ieron"], i: ["í", "iste", "ió", "imos", "isteis", "ieron"] },
  subj: { a: ["e", "es", "e", "emos", "éis", "en"], e: ["a", "as", "a", "amos", "áis", "an"], i: ["a", "as", "a", "amos", "áis", "an"] },
};
const FUT = ["é", "ás", "á", "emos", "éis", "án"];
const COND = ["ía", "ías", "ía", "íamos", "íais", "ían"];
const STRONG = ["e", "iste", "o", "imos", "isteis", "ieron"];

const theme = (inf: string): "a" | "e" | "i" => (inf.endsWith("ar") ? "a" : inf.endsWith("er") ? "e" : "i");
const stem = (inf: string): string => inf.slice(0, -2);
const spec = (inf: string): Spec => ({ change: CHANGE_OF.get(inf), ...IRR[inf] });

/** Última vocal de la raíz cambiada: pens→piens, cont→cuent, ped→pid. */
function changed(st: string, c: Change | undefined, inf: string): string {
  if (!c) return st;
  if (c === "í" || c === "ú") {
    const from = c === "í" ? "i" : "u";
    const at = st.lastIndexOf(from);
    return st.slice(0, at) + c + st.slice(at + 1);
  }
  const from = c === "ue" ? (inf === "jugar" ? "u" : "o") : "e";
  const at = st.lastIndexOf(from);
  const to = c === "i" && /e$/.test(st) ? "í" : c;
  return st.slice(0, at) + to + st.slice(at + 1);
}

/** La letra que mantiene el sonido delante de e/i (a → e) o de a/o (e → a). */
function spell(st: string, inf: string, ending: string): string {
  const front = /^[eéií]/.test(ending);
  if (theme(inf) === "a") {
    if (!front) return st;
    if (/c$/.test(st)) return `${st.slice(0, -1)}qu`;
    if (/gu$/.test(st)) return `${st.slice(0, -1)}ü`;
    if (/g$/.test(st)) return `${st}u`;
    if (/z$/.test(st)) return `${st.slice(0, -1)}c`;
    return st;
  }
  if (front) return st;
  if (/gu$/.test(st)) return st.slice(0, -1);
  if (/g$/.test(st)) return `${st.slice(0, -1)}j`;
  if (/[aeiou]c$/.test(st)) return `${st.slice(0, -1)}zc`;
  if (/c$/.test(st)) return `${st.slice(0, -1)}z`;
  return st;
}

/** construir → construyo; huir → huyo (no seguir ni distinguir). */
const isUir = (inf: string): boolean => /[^gq]uir$/.test(inf);
/** leer, creer, caer, oír, huir: la i entre vocales es y; sola y tónica, í. */
const isVowelStem = (inf: string): boolean => /[aeo][eií]r$/.test(inf);
/** De -ir con cambio: durmió, pidió, sintió. */
const weak = (st: string, sp: Spec, inf: string): string =>
  !/[ií]r$/.test(inf) || !sp.change || sp.change === "í" || sp.change === "ú" ? st : changed(st, sp.change === "ue" ? undefined : "i", inf).replace(/í$/, "i").replace(/o([^o]*)$/, (m, r: string) => (sp.change === "ue" ? `u${r}` : m));

const words = (s: string): string[] => s.split(" ");

function present(inf: string): string[] {
  const sp = spec(inf);
  if (sp.pres) return words(sp.pres);
  const th = theme(inf);
  const st = stem(inf);
  return E.pres[th].map((end, i) => {
    if (i === 0 && sp.yo) return sp.yo;
    const boot = i !== 3 && i !== 4;
    let s = boot ? changed(st, sp.change, inf) : st;
    if (boot && isUir(inf)) s += "y";
    if (!boot && isVowelStem(inf) && th === "i") return `${s}${i === 3 ? "ímos" : "ís"}`;
    return spell(s, inf, end) + end;
  });
}

function preterite(inf: string): string[] {
  const sp = spec(inf);
  if (sp.pretAll) return words(sp.pretAll);
  if (sp.pret || /duc[ií]r$/.test(inf)) {
    const s = sp.pret ?? inf.replace(/cir$/, "j");
    return STRONG.map((e, i) => {
      if (i === 5 && s.endsWith("j")) return `${s}eron`;
      if (i === 2 && s.endsWith("c")) return `${s.slice(0, -1)}zo`;
      return s + e;
    });
  }
  const th = theme(inf);
  const st = stem(inf);
  return E.pret[th].map((end, i) => {
    const third = i === 2 || i === 5;
    if (th === "a") return spell(st, inf, end) + end;
    const s = third ? weak(st, sp, inf) : st;
    if (sp.change === "i" && isVowelStem(inf)) return third ? `${s}${i === 2 ? "ó" : "eron"}` : `${s}${end.replace(/^i/, "í")}`;
    if (isVowelStem(inf) || isUir(inf)) {
      if (third) return `${s}${i === 2 ? "yó" : "yeron"}`;
      return isUir(inf) ? s + end : s + end.replace(/^i/, "í");
    }
    return s + end;
  });
}

function subjunctive(inf: string): string[] {
  const sp = spec(inf);
  if (sp.subj?.includes(" ")) return words(sp.subj);
  const th = theme(inf);
  if (sp.subj || sp.yo) {
    // Raíz de la primera persona; «cuezo» y «tuerzo» vuelven a «coz-» en nosotros.
    const s = sp.subj ?? sp.yo!.slice(0, -1);
    return E.subj[th].map((end, i) => ((i === 3 || i === 4) && sp.change === "ue" && sp.yo ? spell(stem(inf), inf, "a").replace(/zc$/, "z") : s) + end);
  }
  const st = stem(inf);
  return E.subj[th].map((end, i) => {
    const boot = i !== 3 && i !== 4;
    let s = boot ? changed(st, sp.change, inf) : weak(st, sp, inf);
    if (isUir(inf)) s += "y";
    return spell(s, inf, end) + end;
  });
}

function imperfect(inf: string): string[] {
  const sp = spec(inf);
  return sp.impf ? words(sp.impf) : E.impf[theme(inf)].map((e) => stem(inf) + e);
}

const ACUTE: Record<string, string> = { a: "á", e: "é", i: "í" };

/** «guie», «crio», «hui», «rio»: con la ortografía de 2010 son monosílabos, sin tilde. */
const oneSyllable = (f: string): string =>
  /^(?:gu|[^aeiouáéíóú]*)[iu][áéíó](?:i?s)?$/.test(f) ? f.replace(/[áéíó]/, (c) => "aeio"["áéíó".indexOf(c)]!) : f;

/** Las seis personas: yo, tú, él, nosotros, vosotros, ellos. En imperativo, la de yo va vacía. */
export function conjugateEs(inf: string, tense: EsTense): string[] {
  return forms(inf, tense).map(oneSyllable);
}

function forms(inf: string, tense: EsTense): string[] {
  const sp = spec(inf);
  const futStem = sp.fut ?? inf.replace(/ír$/, "ir");
  switch (tense) {
    case "pres":
      return present(inf);
    case "impf":
      return imperfect(inf);
    case "pret":
      return preterite(inf);
    case "fut":
      return FUT.map((e) => futStem + e);
    case "cond":
      return COND.map((e) => futStem + e);
    case "subj":
      return subjunctive(inf);
    case "subjImpf": {
      const base = preterite(inf)[5]!.slice(0, -3);
      const nos = base.slice(0, -1) + (ACUTE[base.slice(-1)] ?? base.slice(-1));
      return ["ra", "ras", "ra", "ramos", "rais", "ran"].map((e, i) => (i === 3 ? nos : base) + e);
    }
    case "imper": {
      const s = subjunctive(inf);
      return ["", sp.tu ?? present(inf)[2]!, s[2]!, inf === "ir" ? "vamos" : s[3]!, `${inf.slice(0, -1)}d`, s[5]!];
    }
  }
}

export function participleEs(inf: string): string {
  const sp = IRR[inf];
  if (sp?.part) return sp.part;
  if (theme(inf) === "a") return `${stem(inf)}ado`;
  return stem(inf) + (isVowelStem(inf) ? "ído" : "ido");
}

export function gerundEs(inf: string): string {
  const sp = spec(inf);
  if (sp.ger) return sp.ger;
  if (theme(inf) === "a") return `${stem(inf)}ando`;
  const s = weak(stem(inf), sp, inf);
  if (sp.change === "i" && isVowelStem(inf)) return `${s}endo`;
  return s + (isVowelStem(inf) || isUir(inf) ? "yendo" : "iendo");
}

/** Los verbos que NIDO conjuga por sí solo. */
export const VERBS_ES: ReadonlySet<string> = new Set([...words(REG), ...Object.keys(IRR)].filter(Boolean));
