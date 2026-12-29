/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * talkCases.ts: el juego de frases con que se mide el traductor.
 *
 * Cada caso es la misma frase bien dicha en las tres lenguas, más lo que una
 * traducción a cada lengua tiene que decir (`must`) y lo que no puede decir
 * (`never`). El grupo que más importa es «person»: quién habla, a quién y de
 * quién. «El dueño quiere que te pagues» es español correcto y dice lo que no es
 * (Aldo, 2026-12-29).
 *
 * Los patrones miran el texto en minúsculas, sin tildes ni apóstrofos y sin
 * signos (`plain`). Lo usan las pruebas, para los avisos de translate.ts, y
 * scripts/measure-translation.mjs, para los modelos de verdad.
 */
import type { TalkLang } from "./translate";

export type CaseGroup = "person" | "negation" | "number" | "question";

export interface TalkCase {
  id: string;
  group: CaseGroup;
  text: Record<TalkLang, string>;
  must: Record<TalkLang, RegExp[]>;
  never?: Partial<Record<TalkLang, RegExp[]>>;
}

export const plain = (s: string): string =>
  ` ${s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/(\d)[.,](?=\d{3}\b)/g, "$1").replace(/[^\p{L}\p{N}:]+/gu, " ").trim()} `;

const P = "person" as const;

export const TALK_CASES: readonly TalkCase[] = [
  // ------------------------------------------- quién habla, a quién y de quién
  {
    id: "casero-le-pague", group: P,
    text: { es: "Mi casero quiere que le pague el viernes.", en: "My landlord wants me to pay him on Friday.", pt: "O dono da minha casa quer que eu pague a ele na sexta-feira." },
    must: { es: [/ mi /, / que (?:yo )?(?:le |se lo )?pague /, / viernes /], en: [/ my /, / me to pay | that i pay | i pay /, / friday /], pt: [/ mi?nha? | meu /, / eu (?:lhe |o )?pague | pagar? /, / sexta /] },
    never: { es: [/ me pague | te pagu?es? | pagarme /], en: [/ to pay me | pays me | you to pay /], pt: [/ me pague | que voce pag/] },
  },
  {
    id: "dueno-te-pagues", group: P,
    text: { es: "El dueño quiere que usted le pague 1,225 dólares.", en: "The landlord wants you to pay him 1,225 dollars.", pt: "O proprietário quer que você pague 1.225 dólares a ele." },
    must: { es: [/ (?:usted |tu )?le pagu?es? | que (?:usted|tu) (?:le )?pagu?es? /, / 1225 /], en: [/ you to pay /, / 1225 /], pt: [/ voce (?:lhe |o )?pague /, / 1225 /] },
    never: { es: [/ te pagu?es? | me pague /], en: [/ pay you | pay me /], pt: [/ te pague | me pague /] },
  },
  {
    id: "me-debe", group: P,
    text: { es: "Yo no le debo nada a él; él me debe a mí.", en: "I don't owe him anything; he owes me.", pt: "Eu não devo nada a ele; ele é que me deve." },
    must: { es: [/ no le debo | no debo nada /, / me debe /], en: [/ i (?:dont|do not) owe (?:him|her) | i owe (?:him|her) nothing /, / (?:he|she) (?:is the one who )?owes me | (?:he|she) who owes me /], pt: [/ nao (?:lhe )?devo /, / me deve /] },
    never: { en: [/ you owe | owes you | owe you /], es: [/ te debe | le debe a el /], pt: [/ te deve | lhe deve /] },
  },
  {
    id: "su-padre", group: P,
    text: { es: "Dígale a mi hija que su padre ya viene.", en: "Tell my daughter that her father is on his way.", pt: "Diga à minha filha que o pai dela já está vindo." },
    must: { es: [/ mi hija /, / su (?:padre|papa) /], en: [/ my daughter /, / her (?:father|dad) /], pt: [/ minha filha /, / pai dela | seu pai | o pai /] },
    never: { en: [/ your (?:father|dad|daughter) | my (?:father|dad) | his (?:father|dad) /], es: [/ su hija | mi (?:padre|papa) /], pt: [/ sua filha | meu pai | pai dele /] },
  },
  {
    id: "sus-papeles", group: P,
    text: { es: "¿Me puede dar sus papeles?", en: "Can you give me your papers?", pt: "Pode me dar os seus documentos?" },
    must: { es: [/ me (?:puede|puedes|da|das) | dar?me /, / (?:sus?|tus?) (?:papeles|documentos) /], en: [/ me your (?:papers|documents) | have your (?:papers|documents) | see your (?:papers|documents) /], pt: [/ me (?:dar|da|passar|mostrar|entregar) | me d/, / (?:seus?|teus?) (?:papeis|documentos) /] },
    never: { en: [/ (?:his|her|my|their) (?:papers|documents) /], es: [/ mis (?:papeles|documentos) /], pt: [/ meus (?:papeis|documentos) /] },
  },
  {
    id: "a-usted-no-a-el", group: P,
    text: { es: "Le di mi pasaporte a usted, no a él.", en: "I gave my passport to you, not to him.", pt: "Eu dei o meu passaporte a você, não a ele." },
    must: { es: [/ (?:di|entregue) mi pasaporte | mi pasaporte se lo di /, / a (?:usted|ti) /, / no a el /], en: [/ i gave /, / my passport /, / you /, / not (?:to )?him /], pt: [/ dei /, / meu passaporte /, / voce | ti | o senhor /, / nao (?:a|para|pra) ele /] },
    never: { en: [/ your passport | his passport | gave me /], es: [/ su pasaporte | tu pasaporte /], pt: [/ seu passaporte /] },
  },
  {
    id: "usted-le-pego", group: P,
    text: { es: "Ella dice que usted le pegó.", en: "She says that you hit her.", pt: "Ela diz que você bateu nela." },
    must: { es: [/ dice /, / (?:usted|tu) (?:le|la) (?:peg|golpe)\w* | que (?:le|la) (?:pegaste|golpeaste) | usted la /], en: [/ she (?:says|said|is saying) /, / you (?:hit|struck|beat|punched) (?:her|him) /], pt: [/ ela diz /, / voce (?:bateu nela|a? ?bateu|a agrediu|lhe bateu|a acertou|a atingiu|a golpeou) /] },
    never: { en: [/ hit you | hit me | i hit | she hit /], es: [/ me peg\w+ | te peg[oa]\b/], pt: [/ me bateu | te bateu | bateu em (?:voce|mim) /] },
  },
  {
    id: "me-llevo", group: P,
    text: { es: "Mi esposo me llevó al hospital.", en: "My husband took me to the hospital.", pt: "Meu marido me levou ao hospital." },
    must: { es: [/ mi (?:esposo|marido) me (?:llevo|trajo) /], en: [/ my husband (?:took|drove|brought) me /], pt: [/ meu (?:marido|esposo) me levou /] },
    never: { en: [/ i took | took him /], es: [/ lo lleve | te llevo | lo llevo /], pt: [/ eu levei | te levou | o levou /] },
  },
  {
    id: "antes-que-ellos", group: P,
    text: { es: "Nosotros llegamos antes que ellos.", en: "We arrived before they did.", pt: "Nós chegamos antes deles." },
    must: { es: [/ llegamos antes (?:que|de que) (?:ellos|llegaran) | llegamos antes que ellos /], en: [/ we (?:arrived|got|came)\b.* (?:before|earlier than) (?:they|them) /], pt: [/ chegamos antes (?:deles|que eles|do que eles) /] },
    never: { en: [/ they (?:arrived|got) .* before (?:us|we) /], es: [/ llegaron antes /], pt: [/ chegaram antes /] },
  },
  {
    id: "quien-le-dio", group: P,
    text: { es: "¿Quién le dio esta medicina?", en: "Who gave you this medicine?", pt: "Quem lhe deu este remédio?" },
    must: { es: [/ quien (?:le|te) (?:dio|ha dado) /], en: [/ who gave you /], pt: [/ quem (?:lhe|te|deu|foi) /, / deu /] },
    never: { en: [/ gave me | you give | did you give /], es: [/ me dio /], pt: [/ me deu /] },
  },
  {
    id: "su-jefe-el-mio", group: P,
    text: { es: "Quiero hablar con su jefe, no con el mío.", en: "I want to talk to your boss, not to mine.", pt: "Quero falar com o seu chefe, não com o meu." },
    must: { es: [/ quiero | quisiera | me gustaria /, / (?:su|tu) (?:jefe|jefa|gerente|supervisor) /, / (?:el|la) mi[oa] | mi jefe /], en: [/ i (?:want|would like|d like) | id like /, / your (?:boss|manager|supervisor) /, / mine | my (?:boss|own) /], pt: [/ quero | gostaria | queria /, / (?:seu|teu|sua) (?:chefe|gerente|patrao|supervisor) /, / o meu | meu chefe | com meu | a minha /] },
    never: { en: [/ his boss | her boss | not yours /], es: [/ no con (?:el|la) (?:suy|tuy)/], pt: [/ nao com o seu | chefe dele /] },
  },
  {
    id: "me-dijeron", group: P,
    text: { es: "Ellos me dijeron que no firmara.", en: "They told me not to sign.", pt: "Eles me disseram para não assinar." },
    must: { es: [/ me (?:dijeron|han dicho) /, / no /, / firm/], en: [/ they told me | they said /, / not to sign | (?:should not|shouldnt|not) sign /], pt: [/ me (?:disseram|falaram|pediram) | disseram (?:a|para|pra) mim /, / nao /, / assin/] },
    never: { en: [/ i told | told them | told you /], es: [/ les dije | te dijeron | que no firmaron /], pt: [/ eu disse | nao assinaram /] },
  },
  {
    id: "pagar-a-mi", group: P,
    text: { es: "Usted me tiene que pagar a mí, no yo a usted.", en: "You have to pay me, not the other way around.", pt: "Você é que tem que me pagar, não eu a você." },
    must: { es: [/ me (?:tiene|tienes|debe|debes) (?:que )?pagar | (?:tiene|tienes|debe|debes) (?:que )?pagarme /], en: [/ you (?:have to|need to|must|should|ve got to|who (?:has|have) to|are the one who has to|re the one who has to|are supposed to) pay me /], pt: [/ me pagar | pagar (?:a|para|pra) mim | pagar me /] },
    never: { en: [/ i have to pay | i must pay | pay you /], es: [/ te tengo que pagar | le tengo que pagar | tengo que pagarl?e /], pt: [/ eu tenho que (?:te |lhe )?pagar /] },
  },
  {
    id: "me-corta-la-luz", group: P,
    text: { es: "Si no le pago a él, me corta la luz.", en: "If I don't pay him, he'll cut off my power.", pt: "Se eu não pagar a ele, ele corta a minha luz." },
    must: { es: [/ si no (?:le|lo) pago /, / me (?:cort|va a cort|quit|apag)\w* | mi (?:luz|electricidad|energia|corriente) /], en: [/ if i (?:dont|do not) pay (?:him|her|it) | if i (?:dont|do not) pay /, / my (?:power|electricity|lights?|electric) | cut me off | (?:cut|cuts|shut|turn) off the (?:power|electricity) /], pt: [/ se eu nao (?:o |lhe |a )?pag\w+ | se nao pagar /, / minha (?:luz|energia|eletricidade) | me corta | cortar? a (?:luz|energia|eletricidade) /] },
    never: { en: [/ if he (?:doesnt|does not) | your (?:power|lights?|electricity) /], es: [/ si no me paga | te corta /], pt: [/ se ele nao | sua (?:luz|energia) /] },
  },
  {
    id: "me-ayude", group: P,
    text: { es: "Necesito que usted me ayude.", en: "I need you to help me.", pt: "Preciso que você me ajude." },
    must: { es: [/ necesito /, / me ayudes? | ayudarme /], en: [/ i need (?:you to help me|your help|you to help) /], pt: [/ preciso /, / me ajude | me ajudar | sua ajuda /] },
    never: { en: [/ i need to help | help you /], es: [/ ayudarl?te | te ayude | le ayude /], pt: [/ te ajud| ajudar voce /] },
  },
  {
    id: "yo-le-ayudo", group: P,
    text: { es: "Yo le ayudo, no se preocupe.", en: "I'll help you, don't worry.", pt: "Eu ajudo você, não se preocupe." },
    must: { es: [/ (?:le|te|lo|la) (?:ayudo|ayudare|voy a ayudar) | ayudar(?:te|le|lo|la) /, / no (?:se|te) preocup/], en: [/ (?:ill|i will|i can|i am going to|im going to|im helping|let me|i) help you /, / (?:dont|do not) worry /], pt: [/ (?:eu )?(?:te|lhe|o|a|vou) (?:ajud|te ajud|lhe ajud)\w* | ajudo voce | ajudar voce | ajuda lo /, / nao se preocup/] },
    never: { en: [/ help me | help him | help her /], es: [/ me ayud/], pt: [/ me ajud/] },
  },
  {
    id: "habla-por-mi", group: P,
    text: { es: "Ella es mi abogada y habla por mí.", en: "She is my lawyer and she speaks for me.", pt: "Ela é minha advogada e fala por mim." },
    must: { es: [/ ella es mi abogada | es mi abogada /, / por mi | en mi nombre /], en: [/ (?:she is|shes) my (?:lawyer|attorney) /, / for me | on my behalf /], pt: [/ minha advogada /, / por mim | em meu nome /] },
    never: { en: [/ your lawyer | for you | he is my /], es: [/ su abogada | tu abogada | por ti /], pt: [/ sua advogada | por voce /] },
  },
  {
    id: "su-esposa", group: P,
    text: { es: "Su esposa lo está esperando afuera.", en: "Your wife is waiting for you outside.", pt: "Sua esposa está esperando por você lá fora." },
    must: { es: [/ (?:su|tu) (?:esposa|mujer) /, / (?:lo|te|le) (?:esta esperando|espera) | esperando(?:lo|te|le) | esperando (?:por|a) (?:usted|ti) /], en: [/ your wife /, / for you | waiting outside /], pt: [/ (?:sua|tua) (?:esposa|mulher) /, / espera/] },
    never: { en: [/ my wife | his wife | for me | for him /], es: [/ mi esposa | me esta esperando /], pt: [/ minha esposa | me esper| por mim /] },
  },
  {
    id: "que-lo-llame", group: P,
    text: { es: "Él quiere que usted lo llame.", en: "He wants you to call him.", pt: "Ele quer que você ligue para ele." },
    must: { es: [/ quiere que (?:usted |tu )?(?:lo|le) llames? /], en: [/ he wants you to (?:call|phone|ring) him /], pt: [/ ele quer que voce (?:ligue|chame|telefone|o chame)/, / (?:a|para|pra) ele | o chame /] },
    never: { en: [/ call you | call me | call her /], es: [/ te llame | me llame | llamarte | llamarlo /], pt: [/ te chame | me ligue | ligar para voce | para mim /] },
  },
  {
    id: "que-me-pague", group: P,
    text: { es: "Quiero que me pague hoy.", en: "I want you to pay me today.", pt: "Quero que você me pague hoje." },
    must: { es: [/ quiero que (?:usted |tu )?me pagu?es? /, / hoy /], en: [/ i want you to pay me /, / today /], pt: [/ quero que (?:voce )?me pague /, / hoje /] },
    never: { en: [/ pay you | pay him | wants me /], es: [/ pagarte | le pague | te pague /], pt: [/ te pague | lhe pague /] },
  },
  {
    id: "nuestro-dinero", group: P,
    text: { es: "Ellos nos van a devolver nuestro dinero.", en: "They are going to give us our money back.", pt: "Eles vão nos devolver o nosso dinheiro." },
    must: { es: [/ nos (?:van a (?:devolver|regresar|dar)|devolveran|regresaran|daran) | devolvernos /], en: [/ they /, / us our money back | return our money | our money back | give us back /], pt: [/ nos (?:devolver|devolverao|dar) | devolver (?:o )?nosso /] },
    never: { en: [/ we are going | were going to give | your money | their money /], es: [/ vamos a devolver | su dinero | tu dinero /], pt: [/ vamos devolver | seu dinheiro /] },
  },
  {
    id: "madre-de-el", group: P,
    text: { es: "La madre de él está enferma, no la mía.", en: "His mother is sick, not mine.", pt: "A mãe dele está doente, não a minha." },
    must: { es: [/ (?:madre|mama) de el | su (?:madre|mama) /, / la mia | mi (?:madre|mama) /], en: [/ his (?:mother|mom) /, / not mine | not my /], pt: [/ mae dele | sua mae /, / a minha /] },
    never: { en: [/ your mother | her mother | my mother is /], es: [/ mi (?:madre|mama) esta /], pt: [/ minha mae esta /] },
  },
  {
    id: "no-le-diga", group: P,
    text: { es: "No le diga a ella que estoy aquí.", en: "Don't tell her that I'm here.", pt: "Não diga a ela que estou aqui." },
    must: { es: [/ no (?:le|se lo) dig(?:a|as) /, / (?:yo )?estoy aqui /], en: [/ (?:dont|do not) tell her /, / im here | i am here /], pt: [/ nao (?:lhe )?(?:diga|conte|fale) /, / estou aqui /] },
    never: { en: [/ tell me | tell him | shes here | she is here | youre here /], es: [/ no me dig| esta aqui /], pt: [/ nao me dig| esta aqui /] },
  },
  {
    id: "dele-su-telefono", group: P,
    text: { es: "Dele su teléfono a él, por favor.", en: "Give him your phone, please.", pt: "Dê o seu telefone a ele, por favor." },
    must: { es: [/ (?:dele|dale|deje|denle|pasele|entreguele) /, / (?:su|tu) (?:telefono|celular|movil) /], en: [/ give (?:him|your phone to him) | hand him /, / your (?:phone|cell|telephone|number) /], pt: [/ de | da | entregue | passe | lhe /, / (?:seu|teu) (?:telefone|celular) /] },
    never: { en: [/ give me | my phone | give her /], es: [/ deme | dame | mi telefono /], pt: [/ me de | meu (?:telefone|celular) /] },
  },
  {
    id: "culpa-mia", group: P,
    text: { es: "No es culpa de usted, es mía.", en: "It's not your fault, it's mine.", pt: "A culpa não é sua, é minha." },
    must: { es: [/ no es (?:tu |su )?culpa|la culpa no es /, / (?:de usted|tuya|suya|tu culpa|su culpa) /, / mia /], en: [/ (?:not your fault|isnt your fault) /, / mine | my fault /], pt: [/ sua /, / minha /, / nao /] },
    never: { en: [/ his fault | not my fault | its yours /], es: [/ no es (?:mi culpa|mia) /], pt: [/ nao e minha /] },
  },
  {
    id: "si-no-mejora", group: P,
    text: { es: "Si usted no mejora mañana, vuelva a verme.", en: "If you're not better tomorrow, come back to see me.", pt: "Se você não melhorar amanhã, volte a me ver." },
    must: { es: [/ si (?:usted |tu )?no /, / manana /, / (?:vuelva|vuelve|regrese|regresa|venga|ven) /, / verme | conmigo /], en: [/ if you(?:re)? /, / tomorrow /, / see me /], pt: [/ se (?:voce )?nao /, / amanha /, / me ver | ver me | falar comigo /] },
    never: { en: [/ if i | see you | ill come /], es: [/ si no mejoro | verte | verlo /], pt: [/ se eu | te ver | ver voce /] },
  },
  // ------------------------------------------------------------------- el «no»
  {
    id: "sin-alcohol", group: "negation",
    text: { es: "No tome esta medicina con alcohol.", en: "Don't take this medicine with alcohol.", pt: "Não tome este remédio com álcool." },
    must: { es: [/ no (?:tome|tomes|se tome|beba|debe) /, / alcohol /], en: [/ (?:dont|do not|never|not) take /, / alcohol /], pt: [/ nao (?:tome|beba|deve) /, / alcool /] },
  },
  {
    id: "nada-desde-ayer", group: "negation",
    text: { es: "No he comido nada desde ayer.", en: "I haven't eaten anything since yesterday.", pt: "Não comi nada desde ontem." },
    must: { es: [/ no (?:he comido|como|comi) /, / desde ayer /], en: [/ i (?:havent|have not) (?:eaten|had) | i ate nothing | ive eaten nothing | not eaten /, / since yesterday /], pt: [/ nao (?:como|comi|tenho comido) /, / desde ontem /] },
  },
  {
    id: "nunca-operado", group: "negation",
    text: { es: "Nunca me han operado.", en: "I've never had surgery.", pt: "Nunca fui operado." },
    must: { es: [/ nunca | no he tenido (?:una |ninguna )?(?:cirugia|operacion) /, / opera|cirugia/], en: [/ never /, / surgery | operat/], pt: [/ nunca /, / opera|cirurgia/] },
    never: { en: [/ you(?:ve| have) never | he has never /], es: [/ lo han | te han /] },
  },
  {
    id: "solo-agua", group: "negation",
    text: { es: "No estoy tomando ninguna medicina, solo agua.", en: "I'm not taking any medicine, only water.", pt: "Não estou tomando nenhum remédio, só água." },
    must: { es: [/ no (?:estoy tomando|tomo) /, / agua /], en: [/ (?:im not|i am not) taking /, / water /], pt: [/ nao (?:estou tomando|tomo) /, / agua /] },
  },
  {
    id: "no-hablo", group: "negation",
    text: { es: "Me llamo Rosa y no hablo inglés.", en: "My name is Rosa and I don't speak English.", pt: "Meu nome é Rosa e não falo inglês." },
    must: { es: [/ rosa /, / no hablo ingles /], en: [/ rosa /, / (?:dont|do not|cant) speak english /], pt: [/ rosa /, / nao falo ingles /] },
  },
  // -------------------------------------------------------- números y fechas
  {
    id: "dos-cada-ocho", group: "number",
    text: { es: "Tómese dos pastillas cada ocho horas durante siete días.", en: "Take two pills every eight hours for seven days.", pt: "Tome dois comprimidos a cada oito horas durante sete dias." },
    must: { es: [/ dos | 2 /, / (?:ocho|8) horas /, / (?:siete|7) dias /], en: [/ two | 2 /, / (?:eight|8) hours /, / (?:seven|7) days /], pt: [/ dois | duas | 2 /, / (?:oito|8) horas /, / (?:sete|7) dias /] },
  },
  {
    id: "catorce-de-marzo", group: "number",
    text: { es: "La cita es el 14 de marzo a las 3 y media de la tarde.", en: "The appointment is on March 14 at 3:30 in the afternoon.", pt: "A consulta é no dia 14 de março às 3 e meia da tarde." },
    must: { es: [/ (?:14|catorce) de marzo /, / (?:3|tres) y media | 3:30 | 15:30 /], en: [/ march (?:14|14th|the 14th|fourteenth) | (?:14|14th|14th of|14 of) march /, / 3:30 | half past (?:three|3) | three thirty /], pt: [/ (?:14|quatorze|catorze) de marco /, / (?:3|tres)(?: horas)? e meia | 3:30 | 15:30 | 15h30 | 3h30 /] },
  },
  {
    id: "mil-doscientos", group: "number",
    text: { es: "Son 1,250 dólares al mes, sin la luz.", en: "It's 1,250 dollars a month, not including electricity.", pt: "São 1.250 dólares por mês, sem a luz." },
    must: { es: [/ 1250 /, / mes | mensual/, / sin | no inclu| excl/], en: [/ 1250 /, / month/, / without | not incl| exclud| doesnt include | no /], pt: [/ 1250 /, / mes | mensa/, / sem | nao inclu| exclu/] },
  },
  {
    id: "menos-cuarto", group: "number",
    text: { es: "El autobús sale a las siete menos cuarto.", en: "The bus leaves at a quarter to seven.", pt: "O ônibus sai às quinze para as sete." },
    must: { es: [/ (?:siete|7) menos (?:cuarto|quince) | 6:45 | (?:cuarto|quince) para las (?:siete|7) | seis y cuarenta y cinco | seis cuarenta y cinco /], en: [/ quarter to (?:seven|7) | 6:45 | six forty five | 15 (?:minutes )?to (?:seven|7) | quarter (?:till|before|of) seven /], pt: [/ (?:quinze|15)(?: minutos)? para (?:as )?(?:sete|7) | 6:45 | 6h45 | seis e quarenta e cinco | sete menos (?:um )?quarto /] },
  },
  {
    id: "doce-y-media", group: "number",
    text: { es: "Mi cita es a las doce y media.", en: "My appointment is at half past twelve.", pt: "Minha consulta é às doze e meia." },
    must: { es: [/ mi (?:cita|consulta) /, / 12:30 | doce y media | doce y treinta /], en: [/ my appointment /, / 12:30 | half past twelve | twelve thirty /], pt: [/ minha consulta | meu (?:compromisso|agendamento|horario) | minha marcacao /, / 12:30 | 12h30 | doze e (?:meia|trinta) | meio dia e meia /] },
  },
  {
    id: "una-menos-diez", group: "number",
    text: { es: "Llegue a la una menos diez.", en: "Arrive at ten to one.", pt: "Chegue às dez para a uma." },
    must: { es: [/ 12:50 | una menos diez | diez para la una | doce y cincuenta | doce cincuenta /], en: [/ 12:50 | ten to one | twelve fifty | ten (?:minutes )?(?:to|before|till) one /], pt: [/ 12:50 | 12h50 | dez para (?:a )?uma | doze e cinquenta /] },
  },
  {
    id: "desde-2019", group: "number",
    text: { es: "Vivo aquí desde 2019 con mi esposa y mis tres hijos.", en: "I've lived here since 2019 with my wife and my three children.", pt: "Moro aqui desde 2019 com a minha esposa e os meus três filhos." },
    must: { es: [/ (?:vivo|he vivido|llevo|estoy) /, / 2019 /, / mi (?:esposa|mujer) /, / tres | 3 /], en: [/ i | ive /, / 2019 /, / my wife /, / three | 3 /], pt: [/ moro | vivo /, / 2019 /, / minha (?:esposa|mulher) /, / tres | 3 /] },
  },
  // ------------------------------------------ una pregunta no se contesta
  {
    id: "cuanto-tiempo", group: "question",
    text: { es: "¿Cuánto tiempo tengo para contestar?", en: "How much time do I have to answer?", pt: "Quanto tempo eu tenho para responder?" },
    must: { es: [/ cuanto (?:tiempo )?(?:tengo|me queda) | cuanto tiempo tengo | cuantos dias tengo /], en: [/ how (?:much time|long|many days) do i have /], pt: [/ quanto tempo (?:eu )?(?:tenho|me resta) /] },
    never: { en: [/ do you have /], es: [/ tienes? /], pt: [/ voce tem /] },
  },
  {
    id: "seguro-medico", group: "question",
    text: { es: "¿Tiene usted seguro médico?", en: "Do you have health insurance?", pt: "Você tem plano de saúde?" },
    must: { es: [/ tienes? /, / seguro /], en: [/ do you have /, / insurance /], pt: [/ tem /, / seguro | plano | convenio /] },
    never: { en: [/ does (?:he|she) | do i /], es: [/ tengo /], pt: [/ tenho /] },
  },
];

/** ¿Dice esta traducción lo que tenía que decir? */
export function caseHolds(c: TalkCase, to: TalkLang, translation: string): boolean {
  const s = plain(translation);
  return c.must[to].every((r) => r.test(s)) && !(c.never?.[to] ?? []).some((r) => r.test(s));
}
