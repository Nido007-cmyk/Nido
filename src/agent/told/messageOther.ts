/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * messageOther.ts: lo de message.ts, en inglés y en portugués.
 *
 * «Write a message to my brother telling him I picked up his kids» → «Hi! I
 * picked up your kids». Las personas las cambia relay.ts, el mismo que cambia
 * los recados. Si en la frase queda un «her» o un «dele» que no se sabe de
 * quién es, null.
 */
import { englishToReader, relayText } from "../../lang/relay";

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const EN = /^(?:(?:hey|hi|please|nido)[,\s]+)*(?:(?:can|could|would) you (?:please )?|help me |i need (?:you to )?|i want (?:you to )?)?(?:(?:write|draft|compose|prepare)(?: me)? )?(?:an? )?(?:(?:short|quick|brief|simple|polite|kind) )*(?:message|text|note|sms)(?: message)? (?:to|for) ((?:(?!\s(?:saying|telling|asking|that|to|letting|explaining)\s)(?:(?<=\b(?:Mrs?|Ms|Dr))\.|[^:"“”.\n])){2,60}?)(?:\s*:\s*|,?\s+(?:saying|(?:telling|letting) (?:him|her|them)(?: know)?|that says|to (?:say|tell (?:him|her|them))|explaining)\s+(?:that\s+)?|,?\s+(asking (?:him|her|them)(?: not)? to|to ask (?:him|her|them) to)\s+)(.{4,400})$/isu;
const PT = /^(?:(?:oi|por favor|nido)[,\s]+)*(?:(?:você )?(?:pode|poderia) |me ajude a |preciso (?:de )?|quero )?(?:(?:escrev[ae]r?|redija|fa[çz][ae]?|prepare)(?: para mim)? )?(?:uma? )?(?:mensagem|mensagenzinha|recado|texto|sms|bilhete)(?: (?:curt[ao]|simples|r[áa]pid[ao]|breve|educad[ao]|gentil))* (?:para|pra|pro|ao|à) (?:(?:o|a|os|as) )?((?:(?!\s(?:dizendo|pedindo|avisando|que|para|falando|contando)\s)[^:«»"“”.\n]){2,60}?)(?:\s*:\s*|,?\s+(?:dizendo|avisando|falando|contando|explicando|que diga|para dizer)\s+(?:(?:para|a) (?:ele|ela) )?que\s+|,?\s+(pedindo para|pedindo que|para pedir que)\s+)(.{4,400})$/isu;

const ROLE_EN = /^my\s+(mom|dad|mum|brother|sister|cousin|aunt|uncle|grandma|grandpa|friend|boss|neighbor|son|daughter|nephew|niece)$/iu;
const ROLE_PT = /^(?:meu|minha)\s+(mãe|pai|irmão|irmã|primo|prima|tio|tia|avó|avô|amigo|amiga|chefe|vizinho|vizinha|filho|filha|cunhado|cunhada|sogro|sogra|sobrinho|sobrinha)$/iu;
const NAME = /(?:^|\s)((?:(?:Mrs?|Ms|Dr)\.?\s+|(?:[Dd]ona|[Ss]eu|[Ss]enhor[a]?|[Dd]r[a]?\.?)\s+)?\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)?)$/u;
const greet = (to: string, lang: "en" | "pt"): string => {
  const hi = lang === "en" ? "Hi" : "Oi";
  const name = NAME.exec(to)?.[1];
  if (name && !/^(?:My|The|Meu|Minha)$/.test(name)) return `${hi}, ${name}.`;
  const role = (lang === "en" ? ROLE_EN : ROLE_PT).exec(to)?.[1]?.toLowerCase();
  return role && !/^(?:son|daughter|brother|sister|cousin|friend|neighbor|nephew|niece)$/.test(role) ? `${hi}, ${role}.` : `${hi}!`;
};

export function composeOther(query: string, lang: "en" | "pt"): string | null {
  const m = (lang === "en" ? EN : PT).exec(query.trim().replace(/\s+/g, " "));
  if (!m) return null;
  const to = m[1]!.trim().replace(/,$/, "");
  const content = m[3]!.trim().replace(/[.\s]+$/, "");
  if (/["“”«»?]/.test(content) || /^(?:me|myself|mim|tomorrow|amanhã)$/iu.test(to) || to.split(" ").length > 8) return null;
  const asks = m[2];
  const joint = asks ? (lang === "en" ? (/not/iu.test(asks) ? "not to" : "to") : /que$/iu.test(asks) ? "que" : "para") : lang === "en" ? "that" : "que";
  // «…and that she should bring her papers»: dos cosas, sin el segundo «that».
  const parts = content.split(lang === "en" ? /\s+and\s+that\s+/iu : /\s+e\s+que\s+/iu);
  const said = parts.map((x, i) => {
    if (lang === "en") return joint === "that" ? englishToReader(x) : relayText(x, to, lang, joint);
    return relayText(x, to, lang, i === 0 ? joint : "que");
  });
  if (said.some((x) => !x)) return null;
  // «e que ela traga os documentos» → «Traga os documentos».
  let body = said.reduce<string>((all, x, i) => {
    if (i === 0) return x!;
    const order = lang === "pt" && /^(?:ela|ele)\s/iu.test(parts[i]!) && !/^você/iu.test(x!);
    return order ? `${all}. ${cap(x!)}, por favor` : `${all} ${lang === "en" ? "and" : "e"} ${x!.replace(/^(?!I(?:\s|['’])|\p{Lu}\p{Ll}+\s\p{Lu})\p{Lu}/u, (c) => c.toLowerCase())}`;
  }, "");
  if (lang === "en") {
    if (/(?<!\p{L})(?:she|he|her|him|his|hers|herself|himself)(?!\p{L})/iu.test(body)) return null;
    body = body.replace(/(?<!\p{L})i(?=\s|['’](?:m|ll|ve|d)(?!\p{L}))/gu, "I");
    if (asks) body = /^don['’]t/iu.test(body) ? `Please ${body.charAt(0).toLowerCase()}${body.slice(1)}` : `Could you ${body.charAt(0).toLowerCase()}${body.slice(1)}, please?`;
  } else {
    if (/(?<!\p{L})(?:ele|ela|dele|dela|nele|nela|lhe)(?!\p{L})/iu.test(body)) return null;
    // «sua» con otra persona delante podría ser de ella.
    if (asks && joint === "para" && body === content) return null;
    if (asks) body = `${body}, por favor`;
  }
  return `${greet(to, lang)} ${cap(body)}${/[.!?]$/.test(body) ? "" : "."}`;
}
