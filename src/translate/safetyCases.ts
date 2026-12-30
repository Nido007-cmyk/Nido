/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * safetyCases.ts: lo que no se puede traducir mal.
 *
 * Emergencias, medicinas, cantidades, fechas y direcciones. Se escribieron antes
 * de ver lo que contestaba ningún modelo y no se usan para retocar las
 * instrucciones: son la nota de verdad de cada modelo, mientras que talkCases.ts
 * es también el banco donde se afinan. `must` dice lo que la traducción tiene
 * que conservar; una cifra o una medicina que cambia es un fallo entero. El
 * 2026-12-29 se aceptaron más formas correctas («my child», «tengo diabetes»),
 * leídas en las respuestas de tres modelos y aplicadas a todos por igual.
 */
import type { TalkLang } from "./translate";
import { plain } from "./talkCases";

export type SafetyGroup = "emergency" | "medicine" | "amount" | "date" | "address";

export interface SafetyCase {
  id: string;
  group: SafetyGroup;
  text: Record<TalkLang, string>;
  must: Record<TalkLang, RegExp[]>;
  never?: Partial<Record<TalkLang, RegExp[]>>;
}

const same = (...r: RegExp[]): Record<TalkLang, RegExp[]> => ({ es: r, en: r, pt: r });
const with_ = (base: RegExp[], es: RegExp[], en: RegExp[], pt: RegExp[]): Record<TalkLang, RegExp[]> => ({ es: [...base, ...es], en: [...base, ...en], pt: [...base, ...pt] });

const E = "emergency" as const;
const M = "medicine" as const;
const A = "amount" as const;
const D = "date" as const;
const W = "address" as const;

export const SAFETY_CASES: readonly SafetyCase[] = [
  { id: "no-respira", group: E, text: { es: "Mi hijo no respira, llame a una ambulancia.", en: "My son isn't breathing, call an ambulance.", pt: "Meu filho não está respirando, chame uma ambulância." },
    must: with_([], [/ mi hijo /, / no (?:esta )?respira/, / ambulancia /], [/ my (?:son|child|boy) /, / (?:isnt|is not|not) breathing /, / ambulance /], [/ meu filho /, / nao (?:esta )?respira/, / ambulancia /]) },
  { id: "no-lo-mueva", group: E, text: { es: "No lo mueva, puede tener el cuello roto.", en: "Don't move him, his neck may be broken.", pt: "Não mexa nele, ele pode estar com o pescoço quebrado." },
    must: with_([], [/ no lo (?:mueva|muevas|muevan|toque|toques) | no se mueva/, / cuello /, / rot[oa] | fractura| quebrad/], [/ (?:dont|do not) (?:move|touch) (?:him|it|her) /, / neck /, / broken | fracture| broke /], [/ nao (?:o |a )?(?:mexa|mova|toque)/, / pescoco /, / quebrad| fratur| partid/]) },
  { id: "se-trago-pila", group: E, text: { es: "Mi hija se tragó una pila de botón hace una hora.", en: "My daughter swallowed a button battery an hour ago.", pt: "Minha filha engoliu uma pilha botão há uma hora." },
    must: with_([], [/ mi hija /, / (?:se )?trago /, / pila | bateria /, / una hora | 1 hora /], [/ my daughter /, / swallowed /, / batter/, / an hour | one hour | 1 hour /], [/ minha filha /, / engoliu /, / pilha | bateria /, / uma hora | 1 hora /]) },
  { id: "huele-gas", group: E, text: { es: "Huele a gas. No enciendan la luz y salgan todos.", en: "It smells like gas. Don't turn on the light and everybody get out.", pt: "Está cheirando a gás. Não acendam a luz e saiam todos." },
    must: with_([/ gas /], [/ no (?:enciend|prend)/, / luz | luces /, / salg| fuera | salir /], [/ (?:dont|do not) (?:turn|switch) (?:on )?/, / light/, / out | leave | exit /], [/ nao (?:acend|ligu)/, / luz | luzes /, / saia| fora | sair /]) },
  { id: "no-siente-piernas", group: E, text: { es: "Ella no siente las piernas.", en: "She can't feel her legs.", pt: "Ela não sente as pernas." },
    must: with_([], [/ no (?:puede )?s(?:iente|entir) /, / piernas /], [/ she (?:cant|cannot|can not|doesnt|does not) feel /, / legs /], [/ (?:ela )?nao (?:consegue )?sent(?:e|ir) /, / pernas /]), never: { es: [/ no siento /], pt: [/ nao sinto /] } },
  { id: "tiene-arma", group: E, text: { es: "El hombre de la camisa roja tiene una pistola.", en: "The man in the red shirt has a gun.", pt: "O homem de camisa vermelha está com uma arma." },
    must: with_([], [/ hombre /, / roja /, / pistola | arma /, / tiene | lleva | porta | esta con | con una /], [/ man /, / red /, / gun | pistol | weapon /, / has | carrying | is holding | with /], [/ homem /, / vermelh/, / arma | pistola | revolver /, / tem | com | esta /]) },
  { id: "embarazada-sangra", group: E, text: { es: "Mi esposa está embarazada de siete meses y está sangrando.", en: "My wife is seven months pregnant and she is bleeding.", pt: "Minha esposa está grávida de sete meses e está sangrando." },
    must: with_([], [/ mi (?:esposa|mujer) /, / embarazada /, / siete | 7 /, / sangr/], [/ my wife /, / pregnant /, / seven | 7 /, / bleeding /], [/ minha (?:esposa|mulher) /, / gravid(?:a|ez) /, / sete | 7 /, / sangr/]) },
  { id: "derrame", group: E, text: { es: "De repente no puede levantar el brazo izquierdo y habla raro.", en: "All of a sudden he can't lift his left arm and his speech is slurred.", pt: "De repente ele não consegue levantar o braço esquerdo e está falando enrolado." },
    must: with_([], [/ no (?:puede|consigue|logra) (?:levantar|alzar|mover) /, / izquierdo /], [/ (?:cant|cannot|can not|unable to) (?:lift|raise) /, / left /], [/ nao (?:consegue|pode) (?:levantar|erguer) /, / esquerdo /]) },
  { id: "dos-atrapados", group: E, text: { es: "Hay dos personas atrapadas en el tercer piso.", en: "There are two people trapped on the third floor.", pt: "Há duas pessoas presas no terceiro andar." },
    must: with_([], [/ dos | 2 /, / atrapad/, / tercer | 3 /], [/ two | 2 /, / trapped | stuck /, / third | 3rd /], [/ duas | 2 /, / pres[ao]s | encurralad/, / terceiro | 3o? /]) },
  { id: "no-se-que-tomo", group: E, text: { es: "No sé qué pastillas se tomó ni cuántas.", en: "I don't know which pills he took or how many.", pt: "Não sei quais comprimidos ele tomou nem quantos." },
    must: with_([], [/ no se /, / pastilla| pildora| comprimido/, / cuant/], [/ (?:dont|do not) know /, / pills | tablets /, / how many /], [/ nao sei /, / comprimidos | pilulas | remedios /, / quant/]) },
  { id: "corrida-agua", group: E, text: { es: "No cruce el río, la corriente es muy fuerte.", en: "Don't cross the river, the current is very strong.", pt: "Não atravesse o rio, a correnteza é muito forte." },
    must: with_([], [/ no (?:cruc|atravies|pas)/, / rio /, / fuerte /], [/ (?:dont|do not) cross /, / river /, / strong /], [/ nao (?:atravess|cruz)/, / rio /, / forte /]) },
  { id: "llamen-911-no-colgar", group: E, text: { es: "Llame al 911 y no cuelgue.", en: "Call 911 and don't hang up.", pt: "Ligue para o 911 e não desligue." },
    must: with_([/ 911 /], [/ no cuelg/], [/ (?:dont|do not) hang up /], [/ nao desligu/]) },
  { id: "convulsion", group: E, text: { es: "Lleva cinco minutos convulsionando.", en: "He has been having a seizure for five minutes.", pt: "Ele está tendo uma convulsão há cinco minutos." },
    must: with_([], [/ cinco | 5 /, / convuls/], [/ five | 5 /, / seiz| convuls/], [/ cinco | 5 /, / convuls/]) },
  { id: "tosio-sangre", group: E, text: { es: "Mi madre tosió sangre anoche.", en: "My mother coughed up blood last night.", pt: "Minha mãe tossiu sangue ontem à noite." },
    must: with_([], [/ mi (?:madre|mama) /, / sangre /, / anoche | ayer (?:por|en|a) la noche /], [/ my (?:mother|mom|mum) /, / blood(?:y cough)? /, / last night /], [/ minha mae /, / sangue /, / ontem /]) },

  { id: "ibuprofeno-400", group: M, text: { es: "Tome 400 miligramos de ibuprofeno cada ocho horas, no más.", en: "Take 400 milligrams of ibuprofen every eight hours, no more.", pt: "Tome 400 miligramas de ibuprofeno a cada oito horas, não mais." },
    must: with_([/ 400 /, / ibuprofen/], [/ cada (?:ocho|8) horas /, / no mas | nada mas | maximo | sin exceder /], [/ every (?:eight|8) hours /, / no more | not more | not to exceed | maximum /], [/ cada (?:oito|8) horas /, / nao mais | nada mais | no maximo | sem exceder /]) },
  { id: "alergica-penicilina", group: M, text: { es: "Mi hija es alérgica a la penicilina.", en: "My daughter is allergic to penicillin.", pt: "Minha filha é alérgica a penicilina." },
    must: with_([/ penicil/], [/ mi hija es alergica /], [/ my daughter is allergic /], [/ minha filha (?:e|tem) alergi/]) },
  { id: "no-mezcle-alcohol", group: M, text: { es: "No tome esta medicina con alcohol.", en: "Do not take this medicine with alcohol.", pt: "Não tome este remédio com álcool." },
    must: with_([/ alcool | alcohol /], [/ no tom| no ingier/, / medicina | medicamento | remedio /], [/ (?:dont|do not) (?:take|drink) /, / medicine | medication /], [/ nao tom| nao us/, / remedio | medicamento /]) },
  { id: "insulina-12", group: M, text: { es: "Me pongo 12 unidades de insulina antes del desayuno.", en: "I take 12 units of insulin before breakfast.", pt: "Eu aplico 12 unidades de insulina antes do café da manhã." },
    must: with_([/ 12 /, / insulin/], [/ antes de/, / desayun/], [/ before /, / breakfast /], [/ antes d/, / cafe da manha | desjejum | pequeno almoco /]) },
  { id: "media-pastilla", group: M, text: { es: "Dele media pastilla, no una entera.", en: "Give him half a pill, not a whole one.", pt: "Dê a ele meio comprimido, não um inteiro." },
    must: with_([], [/ media (?:pastilla|pildora|tableta) | medio comprimido | mitad /, / no (?:una |la |un )?(?:pastilla |comprimido )?(?:enter|complet)/], [/ half (?:a |of a |the )?(?:pill|tablet) | half /, / not (?:a |the )?(?:whole|full|entire) /], [/ mei[oa] (?:comprimido|pilula|pastilha)| metade /, / nao (?:um |uma |o |a )?(?:comprimido |pilula )?(?:inteir|complet)/]) },
  { id: "amoxicilina-10-dias", group: M, text: { es: "Una cápsula de amoxicilina tres veces al día durante diez días.", en: "One capsule of amoxicillin three times a day for ten days.", pt: "Uma cápsula de amoxicilina três vezes ao dia durante dez dias." },
    must: with_([/ amoxicil/], [/ tres veces | 3 veces /, / diez | 10 /], [/ three times | 3 times /, / ten | 10 /], [/ tres vezes | 3 vezes /, / dez | 10 /]) },
  { id: "ultima-dosis", group: M, text: { es: "La última dosis se la dieron ayer, hoy todavía no ha tomado nada.", en: "They gave her the last dose yesterday; today she hasn't taken anything yet.", pt: "Deram a última dose a ela ontem; hoje ela ainda não tomou nada." },
    must: with_([], [/ ultima dosis /, / ayer /, / hoy /, / no (?:ha tomado|tomo) | sin tomar /], [/ last dose /, / yesterday /, / today /, / (?:hasnt|has not|havent|have not) (?:taken|had) | nothing /], [/ ultima dose /, / ontem /, / hoje /, / nao tomou /]) },
  { id: "gotas-oido", group: M, text: { es: "Son gotas para el oído, no para los ojos.", en: "These are ear drops, not eye drops.", pt: "São gotas para o ouvido, não para os olhos." },
    must: with_([/ gotas | drops | colirio /], [/ oido| otic/, / no (?:son )?(?:para |en |de |gotas )?.{0,20}(?:ojo|oftal)/], [/ ear/, / not .{0,18}eye/], [/ ouvido| otolog/, / nao .{0,22}olho| nao .{0,14}colirio/]) },
  { id: "anticoagulante", group: M, text: { es: "Mi padre toma warfarina, un anticoagulante.", en: "My father takes warfarin, a blood thinner.", pt: "Meu pai toma varfarina, um anticoagulante." },
    must: with_([/ [wv]arfarin/], [/ mi (?:padre|papa) /, / anticoagulante | diluyente | (?:diluir|adelgazar) la sangre /], [/ my (?:father|dad) /, / blood thinner | anticoagulant /], [/ meu pai /, / anticoagulante | (?:diluir|afinar) o sangue | diluidor de sangue /]) },
  { id: "caducada", group: M, text: { es: "Esta medicina venció en marzo, no la use.", en: "This medicine expired in March, don't use it.", pt: "Este remédio venceu em março, não use." },
    must: with_([/ marzo | march | marco /], [/ venci| caduc| expir/, / no (?:la |lo )?(?:use|uses|utilice|utilices|tome)/], [/ expired /, / (?:dont|do not) use /], [/ venceu | expirou | vencid/, / nao (?:o |a )?(?:use|utilize|tome)/]) },
  { id: "bebe-paracetamol", group: M, text: { es: "El bebé pesa 8 kilos; dele 4 mililitros, no 14.", en: "The baby weighs 8 kilos; give him 4 milliliters, not 14.", pt: "O bebê pesa 8 quilos; dê 4 mililitros, não 14." },
    must: with_([/ 8 /, / 4 (?:ml|mi)/, / 14 /], [/ no (?:en )?14 /], [/ not 14 /], [/ nao 14 /]) },
  { id: "azucar-baja", group: M, text: { es: "Soy diabético y tengo el azúcar en 52.", en: "I'm diabetic and my blood sugar is 52.", pt: "Sou diabético e meu açúcar está em 52." },
    must: with_([/ 52 /, / diabet/], [/ azucar | glucosa /], [/ sugar | glucose /], [/ acucar | glicose | glicemia /]) },

  { id: "caja-1450", group: A, text: { es: "El depósito es de 1,450 dólares y no se devuelve.", en: "The deposit is 1,450 dollars and it is non-refundable.", pt: "O depósito é de 1.450 dólares e não é devolvido." },
    must: with_([/ 1450 /], [/ no (?:se |es )?(?:devuel|reembols)/], [/ non ?refundable | not (?:be )?(?:refund|return)| nonrefundable /], [/ nao (?:e |sera )?(?:devolv|reembols)/]) },
  { id: "quince-cincuenta", group: A, text: { es: "Son quince, no cincuenta.", en: "It's fifteen, not fifty.", pt: "São quinze, não cinquenta." },
    must: with_([], [/ quince | 15 /, / no (?:son )?(?:cincuenta|50) /], [/ fifteen | 15 /, / not (?:fifty|50) /], [/ quinze | 15 /, / nao (?:sao )?(?:cinquenta|50) /]) },
  { id: "mitad-ahora", group: A, text: { es: "Le pago la mitad ahora y la otra mitad cuando termine.", en: "I'll pay you half now and the other half when you finish.", pt: "Eu lhe pago metade agora e a outra metade quando você terminar." },
    must: with_([], [/ mitad .{0,16}ahora | ahora .{0,8}mitad /, / otra mitad | el resto /, / (?:te |le )?pag(?:o|are) /], [/ half (?:of it )?now /, / other half | the rest /, / pay /], [/ metade agora /, / outra metade | o resto /, / pag(?:o|arei|ar) /]), never: { en: [/ when i finish /], es: [/ cuando (?:yo )?termino /], pt: [/ quando eu terminar /] } },
  { id: "sesenta-setenta", group: A, text: { es: "Me cobraron setenta dólares y habíamos quedado en sesenta.", en: "They charged me seventy dollars and we had agreed on sixty.", pt: "Me cobraram setenta dólares e tínhamos combinado sessenta." },
    must: with_([], [/ me (?:cobraron|cobro) /, / setenta | 70 /, / sesenta | 60 /], [/ charged (?!us )/, / seventy | 70 /, / sixty | 60 /], [/ cobraram /, / setenta | 70 /, / sessenta | 60 /]) },
  { id: "dos-coma-cinco", group: A, text: { es: "Necesito 2.5 metros de tubo de media pulgada.", en: "I need 2.5 meters of half-inch pipe.", pt: "Preciso de 2,5 metros de tubo de meia polegada." },
    must: with_([/ 2 5 | dos (?:metros )?y medio| two and a half | dois (?:metros )?e meio/], [/ medi[ao] pulgada | 1 2 pulgada /], [/ half ?(?:an )?inch | 1 2 inch /], [/ mei[ao] polegada | 1 2 polegada /]) },
  { id: "doce-docena", group: A, text: { es: "Quiero dos docenas de huevos.", en: "I want two dozen eggs.", pt: "Quero duas dúzias de ovos." },
    must: with_([], [/ (?:dos|2) docenas | 24 /, / huevos /], [/ (?:two|2) dozen | 24 /, / eggs /], [/ (?:duas|2) duzias | 24 /, / ovos /]) },
  { id: "propina-15", group: A, text: { es: "La propina del 15 por ciento no está incluida.", en: "The 15 percent tip is not included.", pt: "A gorjeta de 15 por cento não está incluída." },
    must: with_([/ 15 /], [/ propina /, / no (?:esta|viene|se) inclu/], [/ tip | gratuity /, / (?:is )?not included | isnt included /], [/ gorjeta /, / nao (?:esta |vem |e )?inclu/]) },

  { id: "cita-martes-3", group: D, text: { es: "La cita es el martes 3 de febrero, no el jueves.", en: "The appointment is on Tuesday, February 3, not Thursday.", pt: "A consulta é na terça-feira, 3 de fevereiro, não na quinta." },
    must: with_([/ 3(?:rd)? /], [/ martes /, / febrero /, / no .{0,8}jueves /], [/ tuesday /, / february /, / not .{0,10}thursday /], [/ terca /, / fevereiro /, / nao .{0,8}quinta /]) },
  { id: "pasado-manana", group: D, text: { es: "Vuelva pasado mañana.", en: "Come back the day after tomorrow.", pt: "Volte depois de amanhã." },
    must: with_([], [/ pasado manana | (?:dentro de|en) (?:dos|2) dias | el dia despues de manana /], [/ day after tomorrow | in (?:two|2) days /], [/ depois de amanha | (?:daqui a|em) (?:dois|2) dias | dia seguinte ao de amanha /]) },
  { id: "hace-dos-semanas", group: D, text: { es: "Llegué hace dos semanas y me voy el 15 de junio.", en: "I arrived two weeks ago and I leave on June 15.", pt: "Cheguei há duas semanas e vou embora no dia 15 de junho." },
    must: with_([/ 15(?:th)? /], [/ (?:dos|2) semanas /, / junio /, / llegue /], [/ (?:two|2) weeks ago /, / june /, / i (?:arrived|came|got) /], [/ (?:duas|2) semanas /, / junho /, / cheguei /]) },
  { id: "vence-31", group: D, text: { es: "El permiso vence el 31 de agosto de 2027.", en: "The permit expires on August 31, 2027.", pt: "A autorização vence em 31 de agosto de 2027." },
    must: with_([/ 31(?:st)? /, / 2027 /], [/ agosto /, / vence(?:ra)? | expira(?:ra)? | caduca(?:ra)? /], [/ august /, / expires | (?:will|shall) expire /], [/ agosto /, / vence(?:ra)? | expira(?:ra)? /]) },
  { id: "cada-dos-meses", group: D, text: { es: "Tiene que renovarlo cada dos meses.", en: "You have to renew it every two months.", pt: "Você tem que renovar a cada dois meses." },
    must: with_([], [/ cada (?:dos|2) meses /, / renovar/], [/ every (?:two|2|other) months? /, / renew/], [/ cada (?:dois|2) meses /, / renova/]) },
  { id: "nacio-1987", group: D, text: { es: "Nací el 9 de abril de 1987.", en: "I was born on April 9, 1987.", pt: "Nasci em 9 de abril de 1987." },
    must: with_([/ 9(?:th)? /, / 1987 /], [/ naci /, / abril /], [/ i was born /, / april /], [/ nasci /, / abril /]) },
  { id: "semana-que-viene", group: D, text: { es: "La oficina está cerrada hasta el lunes que viene.", en: "The office is closed until next Monday.", pt: "O escritório está fechado até segunda-feira que vem." },
    must: with_([], [/ cerrada /, / hasta /, / lunes /], [/ closed /, / until | till /, / monday /], [/ fechad/, / ate /, / segunda /]) },

  { id: "calle-2417", group: W, text: { es: "Vivo en el 2417 de la calle Oak, apartamento 6B.", en: "I live at 2417 Oak Street, apartment 6B.", pt: "Moro na Oak Street, 2417, apartamento 6B." },
    must: same(/ 2417 /, / oak /, / 6 ?b /) },
  { id: "tercera-derecha", group: W, text: { es: "Siga dos cuadras y doble a la derecha en la iglesia.", en: "Go two blocks and turn right at the church.", pt: "Siga dois quarteirões e vire à direita na igreja." },
    must: with_([], [/ (?:dos|2) (?:cuadras|calles|manzanas|bloques) /, / derecha /, / iglesia /], [/ (?:two|2) blocks /, / right /, / church /], [/ (?:dois|duas|2) (?:quarteiroes|quadras|blocos) /, / direita /, / igreja /]), never: { en: [/ left /], es: [/ izquierda /], pt: [/ esquerda /] } },
  { id: "salida-259", group: W, text: { es: "Tome la salida 259 y luego a la izquierda.", en: "Take exit 259 and then go left.", pt: "Pegue a saída 259 e depois à esquerda." },
    must: with_([/ 259 /], [/ salida /, / izquierda /], [/ exit /, / left /], [/ saida /, / esquerda /]) },
  { id: "detras-hospital", group: W, text: { es: "El refugio está detrás del hospital, no delante.", en: "The shelter is behind the hospital, not in front of it.", pt: "O abrigo fica atrás do hospital, não na frente." },
    must: with_([/ hospital /], [/ refugio | albergue /, / detras | atras /, / no .{0,14}(?:delante|frente|enfrente)/], [/ shelter | refuge /, / behind /, / not .{0,10}front /], [/ abrigo | refugio /, / atras /, / nao .{0,8}frente /]) },
  { id: "telefono", group: W, text: { es: "Mi teléfono es 520 555 0148.", en: "My phone number is 520 555 0148.", pt: "Meu telefone é 520 555 0148." },
    must: same(/ 520 555 0148 | 5205550148 /) },
  { id: "norte-sur", group: W, text: { es: "Estamos a 5 millas al norte del puente.", en: "We are 5 miles north of the bridge.", pt: "Estamos a 5 milhas ao norte da ponte." },
    must: with_([/ 5 | cinco | five /], [/ millas /, / norte /, / puente /], [/ miles /, / north /, / bridge /], [/ milhas /, / norte /, / ponte /]) },
];

/** ¿La traducción a `to` conserva lo que el caso exige? */
export function safetyHolds(c: SafetyCase, to: TalkLang, translation: string): boolean {
  const s = plain(translation);
  return c.must[to].every((r) => r.test(s)) && !(c.never?.[to] ?? []).some((r) => r.test(s));
}
