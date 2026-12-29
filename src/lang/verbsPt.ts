/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * verbsPt.ts: os verbos do português do Brasil, conjugados por regras.
 *
 * Gemelo de verbsEs.ts, con la misma regla: lista cerrada y comprobada. Las
 * personas son eu, tu, você/ele/ela, nós, vós, vocês/eles.
 */
export type PtTense = "pres" | "impf" | "pret" | "fut" | "cond" | "subj" | "subjImpf" | "subjFut" | "infPess" | "imper";

/** ei: passeio, odeio · i: sinto · u: durmo · o: sobe · ui: constrói · í/ú: proíbo, saúdo. */
type Change = "ei" | "i" | "u" | "o" | "ói" | "í" | "ú";
interface Spec {
  change?: Change;
  eu?: string;
  pret?: string;
  fut?: string;
  part?: string;
  pres?: string;
  impf?: string;
  pretAll?: string;
  subj?: string;
  /** Imperativo de tu. */
  tu?: string;
}

const REG =
  "abandonar abraçar abrir acabar aceitar achar acompanhar aconselhar acordar acostumar acreditar admitir adoecer adorar afetar agarrar agradecer ajudar alcançar almoçar alugar amar andar anotar anunciar apagar aparecer aplicar apoiar apreciar aprender apresentar aproveitar arrumar assinar assistir assustar atender atravessar aumentar avançar avisar baixar bater beber beijar brigar brincar buscar cair calar calcular caminhar cancelar cansar cantar carregar casar celebrar chamar checar chegar cheirar chorar chutar cobrar colar colocar combinar começar comemorar comer comparar compartilhar completar comprar compreender comunicar concluir conectar confiar confirmar conhecer conseguir considerar construir consultar contar continuar controlar conversar convencer convidar copiar corrigir correr cortar costurar cozinhar crescer criar cuidar cumprimentar cumprir curar dançar decidir dedicar deitar deixar demonstrar demorar depender desaparecer descansar descer descobrir desejar desenhar desistir desligar destruir dever digitar dirigir discutir dividir doar dobrar dormir duvidar economizar educar eliminar emagrecer empregar emprestar empurrar encher encontrar enganar engordar ensinar entender entrar entregar enviar envelhecer errar escapar escolher esconder escovar escrever escutar esperar esquecer esquentar estacionar estudar evitar examinar existir experimentar explicar falar faltar fechar ferir ferver ficar formar fugir fumar funcionar ganhar garantir gastar gostar gravar gritar guardar guiar herdar imaginar importar incluir indicar informar insistir instalar interessar investir jantar jogar juntar jurar lavar lembrar levantar levar ligar limpar lutar machucar mandar marcar matar melhorar mentir merecer meter mexer misturar molhar montar morar morder morrer mostrar mover mudar nadar namorar nascer negar notar obedecer obrigar observar ocorrer ocupar odiar oferecer olhar operar ordenar organizar pagar parar parecer participar partir passar passear pegar pensar perceber perdoar perguntar permanecer permitir pertencer pesar pescar pintar planejar plantar praticar precisar preencher preferir prender preocupar preparar prometer proibir proteger provar publicar puxar quebrar queimar querer realizar receber reclamar recomendar reconhecer recordar reduzir refletir regar relaxar repetir reservar resolver respeitar respirar responder reunir rezar roubar saltar salvar secar seguir sentar sentir separar servir significar sofrer soltar sonhar soprar sorrir subir sugerir sumir suportar surgir telefonar temer tentar terminar tirar tocar tomar torcer tossir trabalhar traduzir trancar tratar treinar trocar usar utilizar vencer vender verificar vestir viajar vigiar virar visitar viver voar voltar votar aproximar arrepender aquecer aprovar assumir atacar atualizar barbear conduzir produzir decorar defender desculpar desmaiar despertar devolver divertir engasgar engolir enterrar espalhar estragar exigir exercer fingir gerar habitar impedir incomodar influenciar instruir contribuir diminuir distribuir substituir lançar lamentar molestar oferecer pentear rasgar recear remediar renovar roer sair saudar semear socorrer sobreviver sustentar tremer ultrapassar unir vomitar xingar cuspir acudir consumir cobrir polir moer nomear bloquear chatear ansiar incendiar mediar agir fazer ajustar anoitecer amanhecer estabelecer fornecer cozer coser distinguir perseguir prosseguir competir advertir converter digerir aderir ingerir ler";

const IRR: Record<string, Spec> = {
  ser: { pres: "sou és é somos sois são", impf: "era eras era éramos éreis eram", pretAll: "fui foste foi fomos fostes foram", subj: "sej", tu: "sê" },
  estar: { pres: "estou estás está estamos estais estão", pret: "estiv", subj: "estej" },
  ter: { pres: "tenho tens tem temos tendes têm", impf: "tinha tinhas tinha tínhamos tínheis tinham", pret: "tiv", subj: "tenh" },
  ir: { pres: "vou vais vai vamos ides vão", impf: "ia ias ia íamos íeis iam", pretAll: "fui foste foi fomos fostes foram", subj: "vá vás vá vamos vades vão" },
  haver: { pres: "hei hás há havemos haveis hão", pret: "houv", subj: "haj" },
  fazer: { eu: "faço", pret: "fiz", fut: "far", part: "feito", subj: "faç" },
  dizer: { eu: "digo", pret: "diss", fut: "dir", part: "dito" },
  trazer: { eu: "trago", pret: "troux", fut: "trar" },
  poder: { eu: "posso", pret: "pud" },
  pôr: { pres: "ponho pões põe pomos pondes põem", impf: "punha punhas punha púnhamos púnheis punham", pret: "pus", subj: "ponh", fut: "por", part: "posto" },
  querer: { pret: "quis", subj: "queir" },
  saber: { eu: "sei", pret: "soub", subj: "saib" },
  caber: { eu: "caibo", pret: "coub" },
  ver: { pres: "vejo vês vê vemos vedes veem", pretAll: "vi viste viu vimos vistes viram", subj: "vej", part: "visto" },
  vir: { pres: "venho vens vem vimos vindes vêm", impf: "vinha vinhas vinha vínhamos vínheis vinham", pretAll: "vim vieste veio viemos viestes vieram", subj: "venh", part: "vindo" },
  dar: { pres: "dou dás dá damos dais dão", pretAll: "dei deste deu demos destes deram", subj: "dê dês dê demos deis deem" },
  ler: { pres: "leio lês lê lemos ledes leem", subj: "lei" },
  crer: { pres: "creio crês crê cremos credes creem", subj: "crei" },
  rir: { pres: "rio ris ri rimos rides riem", subj: "ri" },
  sorrir: { pres: "sorrio sorris sorri sorrimos sorrides sorriem", subj: "sorri" },
  perder: { eu: "perco" },
  valer: { eu: "valho" },
  pedir: { eu: "peço" },
  despedir: { eu: "despeço" },
  impedir: { eu: "impeço" },
  medir: { eu: "meço" },
  ouvir: { eu: "ouço" },
  abrir: { part: "aberto" },
  cobrir: { change: "u", part: "coberto" },
  descobrir: { change: "u", part: "descoberto" },
  escrever: { part: "escrito" },
  descrever: { part: "descrito" },
  satisfazer: { eu: "satisfaço", pret: "satisfiz", fut: "satisfar", part: "satisfeito", subj: "satisfaç" },
  desfazer: { eu: "desfaço", pret: "desfiz", fut: "desfar", part: "desfeito", subj: "desfaç" },
  refazer: { eu: "refaço", pret: "refiz", fut: "refar", part: "refeito", subj: "refaç" },
  polir: { pres: "pulo pules pule polimos polis pulem", subj: "pul" },
  proibir: { change: "í" },
  reunir: { change: "ú" },
  saudar: { change: "ú" },
};
for (const p of ["man", "con", "ob", "de", "sus", "re"]) {
  IRR[`${p}ter`] = { ...IRR.ter, pres: `${p}tenho ${p}téns ${p}tém ${p}temos ${p}tendes ${p}têm`, impf: "tinha tinhas tinha tínhamos tínheis tinham".split(" ").map((f) => p + f).join(" "), pret: `${p}tiv`, subj: `${p}tenh` };
}
for (const p of ["com", "pro", "su", "dis", "ex", "im", "o", "re"]) {
  IRR[`${p}por`] = { pres: IRR.pôr!.pres!.split(" ").map((f) => p + f).join(" "), impf: IRR.pôr!.impf!.split(" ").map((f) => p + f).join(" "), pret: `${p}pus`, subj: `${p}ponh`, fut: `${p}por`, part: `${p}posto` };
}
for (const p of ["pre", "re"]) {
  IRR[`${p}ver`] = { pres: IRR.ver!.pres!.split(" ").map((f) => p + f).join(" "), pretAll: IRR.ver!.pretAll!.split(" ").map((f) => p + f).join(" "), subj: `${p}vej`, part: `${p}visto` };
}

const CHANGES: Record<string, string> = {
  ei: "passear barbear pentear recear semear nomear bloquear chatear odiar ansiar incendiar mediar remediar",
  i: "sentir mentir servir vestir seguir conseguir preferir repetir sugerir ferir investir refletir divertir perseguir prosseguir competir advertir digerir aderir ingerir",
  u: "dormir tossir engolir",
  o: "subir fugir sumir cuspir acudir consumir",
  "ói": "construir destruir",
};
const CHANGE_OF = new Map<string, Change>();
for (const [c, list] of Object.entries(CHANGES)) for (const v of list.split(" ")) CHANGE_OF.set(v, c as Change);

const E: Record<string, Record<"a" | "e" | "i", string[]>> = {
  pres: { a: ["o", "as", "a", "amos", "ais", "am"], e: ["o", "es", "e", "emos", "eis", "em"], i: ["o", "es", "e", "imos", "is", "em"] },
  impf: { a: ["ava", "avas", "ava", "ávamos", "áveis", "avam"], e: ["ia", "ias", "ia", "íamos", "íeis", "iam"], i: ["ia", "ias", "ia", "íamos", "íeis", "iam"] },
  pret: { a: ["ei", "aste", "ou", "amos", "astes", "aram"], e: ["i", "este", "eu", "emos", "estes", "eram"], i: ["i", "iste", "iu", "imos", "istes", "iram"] },
  subj: { a: ["e", "es", "e", "emos", "eis", "em"], e: ["a", "as", "a", "amos", "ais", "am"], i: ["a", "as", "a", "amos", "ais", "am"] },
};
const FUT = ["ei", "ás", "á", "emos", "eis", "ão"];
const COND = ["ia", "ias", "ia", "íamos", "íeis", "iam"];
const words = (s: string): string[] => s.split(" ");
const theme = (inf: string): "a" | "e" | "i" => (inf.endsWith("ar") ? "a" : /[eôo]r$/.test(inf) ? "e" : "i");
const stem = (inf: string): string => inf.slice(0, -2);
const spec = (inf: string): Spec => ({ change: CHANGE_OF.get(inf), ...IRR[inf] });

function last(st: string, from: string, to: string): string {
  const at = st.lastIndexOf(from);
  return at < 0 ? st : st.slice(0, at) + to + st.slice(at + 1);
}

function spell(st: string, inf: string, ending: string): string {
  const front = /^[eéií]/.test(ending);
  if (theme(inf) === "a") {
    if (!front) return st;
    if (/c$/.test(st)) return `${st.slice(0, -1)}qu`;
    if (/g$/.test(st)) return `${st}u`;
    if (/ç$/.test(st)) return `${st.slice(0, -1)}c`;
    return st;
  }
  if (front) return st;
  if (/gu$/.test(st)) return st.slice(0, -1);
  if (/g$/.test(st)) return `${st.slice(0, -1)}j`;
  if (/c$/.test(st)) return `${st.slice(0, -1)}ç`;
  return st;
}

/** concluir, cair, sair: vocal + ir. */
const isVowelIr = (inf: string): boolean => /(?:[ao]|[^gq]u)ir$/.test(inf);
const isOer = (inf: string): boolean => /oer$/.test(inf);
const isUzir = (inf: string): boolean => /uzir$/.test(inf);

function present(inf: string): string[] {
  const sp = spec(inf);
  if (sp.pres) return words(sp.pres);
  const th = theme(inf);
  const st = stem(inf);
  return E.pres[th].map((end, i) => {
    if (i === 0 && sp.eu) return sp.eu;
    const boot = i !== 3 && i !== 4;
    if (isVowelIr(inf)) {
      const ai = /[ao]$/.test(st);
      if (i === 0) return ai ? `${st}io` : `${st}o`;
      if (!boot) return `${st}${i === 3 ? "ímos" : "ís"}`;
      if (sp.change === "ói") return `${st.slice(0, -1)}${["", "óis", "ói", "", "", "oem"][i]}`;
      return `${st}${["", "is", "i", "", "", "em"][i]}`;
    }
    if (isOer(inf) && boot) return `${st.slice(0, -1)}${["oo", "óis", "ói", "", "", "oem"][i]}`;
    let s = st;
    if (sp.change === "ei" && boot) s = /e$/.test(st) ? `${st}i` : last(st, "i", "ei");
    if ((sp.change === "í" || sp.change === "ú") && boot) s = last(st, sp.change === "í" ? "i" : "u", sp.change);
    if (i === 0 && sp.change === "i") s = last(st, "e", "i");
    if (i === 0 && sp.change === "u") s = last(st, "o", "u");
    if (boot && i !== 0 && sp.change === "o") s = last(st, "u", "o");
    if (i === 2 && (isUzir(inf) || /(?:querer|zer)$/.test(inf)) && !/cozer$/.test(inf)) return s;
    return spell(s, inf, end) + end;
  });
}

function preterite(inf: string): string[] {
  const sp = spec(inf);
  if (sp.pretAll) return words(sp.pretAll);
  if (sp.pret) {
    const s = sp.pret;
    // eu e ele: fiz/fez, pus/pôs, quis/quis; os outros levam -e («tive/teve», «pude/pôde»).
    const root = s.replace(/^(?:satis|des|re|com|pro|su|dis|ex|im|o|man|con|ob|de|sus)(?=(?:tiv|pus|fiz)$)/, "");
    const pre = s.slice(0, s.length - root.length);
    const pair: Record<string, [string, string]> = {
      tiv: ["tive", "teve"], estiv: ["estive", "esteve"], fiz: ["fiz", "fez"], pus: ["pus", "pôs"], quis: ["quis", "quis"], pud: ["pude", "pôde"],
    };
    const [a, b] = pair[root] ?? [`${root}e`, `${root}e`];
    return [pre + a, `${s}este`, pre + b, `${s}emos`, `${s}estes`, `${s}eram`];
  }
  const th = theme(inf);
  const st = stem(inf);
  return E.pret[th].map((end, i) => {
    if (isVowelIr(inf)) return st + (i === 2 ? end : end.replace(/^i/, "í"));
    if (isOer(inf) && i === 0) return `${st}í`;
    return spell(st, inf, end) + end;
  });
}

function subjunctive(inf: string): string[] {
  const sp = spec(inf);
  if (sp.subj?.includes(" ")) return words(sp.subj);
  const th = theme(inf);
  if (th === "a" && !sp.subj) {
    const p = present(inf);
    return E.subj.a.map((end, i) => (i === 3 || i === 4 || !sp.change ? spell(stem(inf), inf, end) : p[0]!.slice(0, -1)) + end);
  }
  const s = sp.subj ?? present(inf)[0]!.slice(0, -1);
  const flat = (x: string): string => (sp.change === "í" || sp.change === "ú" ? x.replace("í", "i").replace("ú", "u") : x);
  return E.subj.i.map((end, i) => (i === 3 || i === 4 ? flat(s) : s) + end);
}

/** Raíz de «fizer», «falar», «cair»: la 3.ª del plural del pretérito sin -am. */
const futureStem = (inf: string): string => preterite(inf)[5]!.slice(0, -2);
const personal = (s: string): string[] => {
  const flat = s.replace(/ír$/, "ir");
  return [flat, `${s}es`, flat, `${flat}mos`, `${flat}des`, `${s}em`];
};
const ACUTE: Record<string, string> = { a: "á", e: "ê", i: "í" };

export function conjugatePt(inf: string, tense: PtTense): string[] {
  const sp = spec(inf);
  const base = sp.fut ?? inf;
  switch (tense) {
    case "pres":
      return present(inf);
    case "impf":
      if (sp.impf) return words(sp.impf);
      return E.impf[theme(inf)].map((e) => stem(inf) + (isVowelIr(inf) || isOer(inf) ? e.replace(/^i/, "í") : e));
    case "pret":
      return preterite(inf);
    case "fut":
      return FUT.map((e) => base + e);
    case "cond":
      return COND.map((e) => base + e);
    case "subj":
      return subjunctive(inf);
    case "subjImpf": {
      if (inf === "ser" || inf === "ir") return words("fosse fosses fosse fôssemos fôsseis fossem");
      const s = preterite(inf)[5]!.slice(0, -3);
      const open = sp.pret || sp.pretAll ? { ...ACUTE, e: "é" } : ACUTE;
      const nos = s.slice(0, -1) + ((open as Record<string, string>)[s.slice(-1)] ?? s.slice(-1));
      return [`${s}sse`, `${s}sses`, `${s}sse`, `${nos}ssemos`, `${nos}sseis`, `${s}ssem`];
    }
    case "subjFut":
      return personal(futureStem(inf));
    case "infPess":
      return inf === "pôr" ? ["pôr", "pores", "pôr", "pormos", "pordes", "porem"] : personal(isVowelIr(inf) ? `${stem(inf)}ír` : inf);
    case "imper": {
      const s = subjunctive(inf);
      return ["", sp.tu ?? present(inf)[1]!.replace(/ns$/, "m").replace(/s$/, ""), s[2]!, s[3]!, "", s[5]!];
    }
  }
}

export function participlePt(inf: string): string {
  const sp = IRR[inf];
  if (sp?.part) return sp.part;
  if (theme(inf) === "a") return `${stem(inf)}ado`;
  return stem(inf) + (isVowelIr(inf) || isOer(inf) ? "ído" : "ido");
}

export function gerundPt(inf: string): string {
  return inf === "pôr" || /por$/.test(inf) ? inf.replace(/[ôo]r$/, "ondo") : `${inf.slice(0, -1)}ndo`;
}

export const VERBS_PT: ReadonlySet<string> = new Set([...words(REG), ...Object.keys(IRR)].filter(Boolean));
