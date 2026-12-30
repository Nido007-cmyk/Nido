/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { CHAT_CASES, chatFaults } from "../../eval/lang/chatCases";
import { fixPersons, forModel, toldAnswer } from "./index";
import { composeMessage } from "./message";
import { composeOther } from "./messageOther";
import { tellQuote } from "./quote";
import { rewriteAnswer } from "./rewrite";
import { tellBack } from "./tellBack";

const said = (q: string, l: "es" | "en" | "pt" = "es") => toldAnswer(q, l)?.text ?? null;

describe("lo que la persona cuenta, dicho a ella", () => {
  it.each([
    ["Mañana voy a visitar a mi padrino, que vive en Puebla", "Mañana vas a visitar a tu padrino, que vive en Puebla."],
    ["Mi hermana y yo vendimos la casa de mis papás", "Tu hermana y tú vendieron la casa de tus papás."],
    ["Mi mujer y yo nos casamos en 2010", "Tu mujer y tú se casaron en 2010."],
    ["Nos robaron el carro", "Les robaron el carro."],
    ["Mi hijo me pidió que lo recoja a las cinco", "Tu hijo te pidió que lo recojas a las cinco."],
    ["Mi jefa me dijo que no cerrara la oficina hoy", "Tu jefa te dijo que no cerraras la oficina hoy."],
    ["Mi mamá quiere que vaya a verla el domingo", "Tu mamá quiere que vayas a verla el domingo."],
    ["Mi esposo trabaja de noche y yo trabajo de día", "Tu esposo trabaja de noche y tú trabajas de día."],
    ["Anoche mi hijo no durmió y yo tampoco", "Anoche tu hijo no durmió y tú tampoco."],
    ["El sábado vienen mis suegros a mi casa", "El sábado vienen tus suegros a tu casa."],
    ["Mi cuñado maneja y yo leo el mapa", "Tu cuñado maneja y tú lees el mapa."],
    ["Mi esposa y yo vivimos en Tucson", "Tu esposa y tú viven en Tucson."],
    ["Mi esposa y yo compramos una casa", "Tu esposa y tú compraron una casa."],
    ["Mi hermano y yo salimos a correr cada mañana", "Tu hermano y tú salen a correr cada mañana."],
    ["Fui con mi hermano al partido y perdimos", "Fuiste con tu hermano al partido y perdieron."],
    ["Vivo en Tucson y trabajo en Nogales", "Vives en Tucson y trabajas en Nogales."],
    ["Creo que mi vecino me roba la señal", "Crees que tu vecino te roba la señal."],
    ["Voy a verme con mi amigo", "Vas a verte con tu amigo."],
    ["Mi vecino se peleó con mi hermano y yo los separé", "Tu vecino se peleó con tu hermano y tú los separaste."],
    ["Tenía 100 dólares, gasté 35 en comida y 20 en gasolina", "Tenías 100 dólares, gastaste 35 en comida y 20 en gasolina."],
    ["Nací en Cuba pero vivo en Tucson", "Naciste en Cuba pero vives en Tucson."],
    ["Yo crié a mis dos sobrinos", "Criaste a tus dos sobrinos."],
    ["Tengo dos trabajos y casi no veo a mis hijos", "Tienes dos trabajos y casi no ves a tus hijos."],
  ])("%s", (a, b) => expect(tellBack(a, "es")).toBe(b));
  it("en inglés y portugués, también con el día delante", () => {
    expect(tellBack("Yesterday I lost my keys", "en")).toBe("Yesterday you lost your keys.");
    expect(tellBack("Amanhã vou visitar meu padrinho", "pt")).toBe("Amanhã você vai visitar seu padrinho.");
    expect(tellBack("Eu contei para a minha irmã, mas ela não acreditou em mim", "pt")).toBe("Você contou para a sua irmã, mas ela não acreditou em você.");
  });
});

describe("un mensaje con lo que ya dictó", () => {
  it.each([
    ["Escribe un mensaje corto para mi jefe: no puedo ir mañana porque mi hija está enferma.", "Hola, jefe. No puedo ir mañana porque mi hija está enferma."],
    ["Escribe un mensaje para mi hermano diciéndole que ya recogí a sus hijos y que están en mi casa.", "Hola, hermano. Ya recogí a tus hijos y están en mi casa."],
    ["Escribe un mensaje para Ana que diga que su cita es el martes a las 3 y que traiga sus papeles.", "Hola, Ana. Tu cita es el martes a las 3. Trae tus papeles, por favor."],
    ["Escribe un mensaje de usted para mi vecina, la señora Carmen: pídele que baje la música por la noche.", "Hola, señora Carmen. Baje la música por la noche, por favor."],
    ["Escribe un mensaje a mi hijo: que no olvide sacar la basura y que me llame cuando salga.", "Hola, hijo. No olvides sacar la basura. Llámame cuando salgas, por favor."],
    ["Escribe un mensaje para Marcos: perdí el libro que me prestó.", "Hola, Marcos. Perdí el libro que me prestaste."],
    ["Escribe un mensaje a mi amiga Lucía: ayer olvidé mi reloj en su casa y quiero pasar por él.", "Hola, Lucía. Ayer olvidé mi reloj en tu casa y quiero pasar por él."],
    ["Ayúdame a decirle a mi amiga que su vestido está listo y que puede pasar por él mañana.", "Hola, amiga. Tu vestido está listo y puedes pasar por él mañana."],
    ["Escribe un mensaje para mi compañero Iván: el lunes lo cubro yo, pero él me cubre el viernes.", "Hola, Iván. El lunes te cubro yo, pero tú me cubres el viernes."],
    ["Escribe un mensaje para mi casera: el baño gotea y necesito que mande a alguien.", "Hola. El baño gotea y necesito que mande a alguien."],
    ["Un amigo me escribió: «¿Me prestas tu carro el sábado?». Escribe una respuesta diciéndole que no puedo porque lo necesito.", "Hola. No puedo porque lo necesito."],
  ])("%s", (a, b) => expect(composeMessage(a)).toBe(b));
  it.each([
    "Escribe un mensaje para mi tío: mi hijo dejó su gorra en su carro.",
    "Escribe un mensaje a mi amiga: su hermano me dijo que ella está enferma.",
    "Escribe un mensaje para mi hijo: su abuela está en el hospital y quiere verlo.",
    "Escribe un mensaje a la maestra de mi hijo: quiero saber cómo va él en matemáticas.",
    "Escribe un mensaje a mi novia: la película empieza a las 8 y paso por ella a las 7.",
    "Escribe un mensaje de feliz cumpleaños para mi hermano.",
    "Escribe un mensaje formal para el director: mi hijo faltará el lunes.",
    "Escribe una nota para mí: comprar pan",
    "Escribe un poema para mi novia",
  ])("si hay dos lecturas, un tono o nada que decir, lo escribe el modelo: %s", (q) => expect(composeMessage(q)).toBeNull());
  it("mandar un SMS o guardar una nota siguen siendo órdenes", () => {
    for (const q of ["Escribe un SMS para mi hija que diga que ya llegué", "Escríbele a mi hermana que llego tarde", "Manda un mensaje a Laura: no pude contestar"]) expect(said(q)).toBeNull();
  });
  it("con un tono pedido, el modelo recibe lo que hay que decir ya dirigido", () => {
    expect(forModel("Escribe un mensaje cariñoso para mi hermana: la quiero mucho y su regalo me encantó.")).toBe("Escribe un mensaje cariñoso para mi hermana. Tiene que decir esto: «Te quiero mucho y tu regalo me encantó.»");
  });
});

describe("el mensaje, en inglés y en portugués", () => {
  it.each([
    ["en", "Write a message to my brother telling him I already picked up his kids and they are at my house.", "Hi! I already picked up your kids and they are at my house."],
    ["en", "Write a polite message to my neighbor, Mrs. Carmen, asking her to turn the music down at night.", "Hi, Mrs. Carmen. Could you turn the music down at night, please?"],
    ["pt", "Escreva uma mensagem para a Ana dizendo que a consulta dela é na terça às 3 e que ela traga os documentos.", "Oi, Ana. Sua consulta é na terça às 3. Traga os documentos, por favor."],
    ["pt", "Escreva uma mensagem para o meu primo Raul: no sábado devolvo a furadeira dele.", "Oi, Raul. No sábado devolvo sua furadeira."],
  ] as const)("%s: %s", (l, a, b) => expect(composeOther(a, l)).toBe(b));
  it.each([
    ["en", "Write a message to my sister: my son wants to stay at her place."],
    ["en", "Write a message to my uncle telling him that mom is asking about him."],
    ["en", "Write a poem for my wife"],
  ] as const)("null en %s: %s", (l, q) => expect(composeOther(q, l)).toBeNull());
});

describe("lo que otro escribió", () => {
  it.each([
    ["Me debes 900 dólares de renta. Págame antes del viernes", "Tu casero dice que le debes 900 dólares de renta y quiere que le pagues antes del viernes."],
    ["Te mando el contrato el lunes. Fírmalo y devuélvemelo pronto", "Tu casero dice que te manda el contrato el lunes y quiere que lo firmes y se lo devuelvas pronto."],
    ["¿Puedes venir a mi casa mañana a las 5?", "Tu casero pregunta si puedes venir a su casa mañana a las 5."],
    ["Su cita es el martes. Llegue 15 minutos antes", "Tu casero dice que tu cita es el martes y quiere que llegues 15 minutos antes."],
    ["Estoy enfermo y no voy a ir", "Tu casero dice que está enfermo y no va a ir."],
    ["Olvidé las llaves en tu casa. Guárdamelas", "Tu casero dice que olvidó las llaves en tu casa y quiere que se las guardes."],
  ])("%s", (a, b) => expect(tellQuote("tu casero", a)).toBe(b));
  it("lo que no se lee entero, null", () => expect(tellQuote("tu casero", "Llego tarde, empiecen sin mí")).toBeNull());
});

describe("quién a quién", () => {
  it.each([
    ["Mi hermano le prestó 50 dólares a mi vecina Rosa. ¿Quién le debe dinero a quién?", "Tu vecina Rosa le debe 50 dólares a tu hermano."],
    ["Mi amigo me prestó 20 dólares. ¿Quién le debe a quién?", "Tú le debes 20 dólares a tu amigo."],
    ["Le presté 100 pesos a mi prima. ¿Quién debe dinero a quién?", "Tu prima te debe 100 pesos."],
    ["Yo le enseñé a manejar a mi hija. ¿Quién enseñó a quién?", "Tú le enseñaste a manejar a tu hija."],
    ["Perdí las llaves de mi carro en casa de mi tía. Resume en una frase lo que te conté.", "Me contaste que perdiste las llaves de tu carro en casa de tu tía."],
    ["Mi amigo Beto dice que yo ronco. Según Beto, ¿quién ronca?", "Tu amigo Beto dice que roncas."],
    ["Llamé a mi hermana tres veces y no me contestó. ¿Quién no contestó?", "Llamaste a tu hermana tres veces y no te contestó."],
    ["Mi nieta me llama todos los domingos. ¿Quién llama a quién?", "Tu nieta te llama todos los domingos."],
    ["Mi hermano menor es más alto que yo. ¿Quién es más alto?", "Tu hermano menor es más alto que tú."],
    ["Dejé las llaves en el cajón de la cocina. ¿Dónde dejé las llaves?", "Dejaste las llaves en el cajón de la cocina."],
  ])("%s", (a, b) => expect(said(a)).toBe(b));
  it("en inglés y portugués", () => {
    expect(said("I taught my daughter to drive. Who taught whom?", "en")).toBe("You taught your daughter to drive.");
    expect(said("Minha sogra me convidou para almoçar no domingo. Quem convidou quem?", "pt")).toBe("Sua sogra te convidou para almoçar no domingo.");
  });
  it.each([
    "Mañana voy a comer con mi tía. ¿A qué hora voy a comer?",
    "Luis invitó a Marta y Marta invitó a Jorge. ¿Quién invitó a Jorge?",
    "Me siento triste. ¿Qué hago?",
    "Mi tía me heredó su casa. ¿De quién es la casa ahora?",
    "Mi hijo tiene fiebre. ¿Qué le doy?",
    "¿Quién ganó el mundial?",
  ])("si lo contado no lo dice, null: %s", (q) => expect(said(q)).toBeNull());
  it("al modelo le llega con las personas puestas; lo demás, igual", () => {
    expect(forModel("Mi vecino se quejó de que mi perro ladra. ¿De quién es el perro?")).toBe("Tu vecino se quejó de que tu perro ladra. ¿De quién es el perro?");
    for (const q of ["¿Cómo se hace el arroz?", "Me gusta el té", "Escribe un cuento sobre mi perro"]) expect(forModel(q)).toBe(q);
  });
});

describe("cuentas contadas", () => {
  it.each([
    ["Tenía 100 dólares, gasté 35 en comida y 20 en gasolina. ¿Cuánto me queda?", "Te quedan 45 dólares: 100 − 35 − 20."],
    ["Tenía una docena de huevos y usé cinco. ¿Cuántos quedan?", "Te quedan 7 huevos: 12 − 5."],
    ["Tengo 20 dólares, me dieron 15 y gasté 8. ¿Cuánto tengo ahora?", "Te quedan 27 dólares: 20 + 15 − 8."],
    ["Compré tres camisas a 12 dólares cada una. ¿Cuánto gasté?", "En total, 36 dólares: 3 × 12."],
    ["Salí de mi casa a las 7 y tardé 40 minutos. ¿A qué hora llegué?", "A las 7:40."],
    ["Mi bus sale a las 6:15 y tardo 20 minutos en llegar a la parada. ¿A qué hora salgo, a más tardar?", "Sal a las 5:55, como muy tarde."],
    ["Me dormí a las 11 de la noche y desperté a las 6 de la mañana. ¿Cuántas horas dormí?", "Son 7 horas."],
  ])("%s", (a, b) => expect(said(a)).toBe(b));
  it.each([
    "Tengo 3 hijos y 2 perros. ¿Cuántos tengo?",
    "Tengo 5 manzanas y Ana tiene 3. ¿Cuántas me quedan?",
    "Tenía 100 dólares y gasté la mitad. ¿Cuánto me queda?",
    "Tengo 40 años y mi hijo 12. ¿Cuántos me quedan?",
    "Tomo 2 pastillas cada 8 horas. ¿Cuántas me quedan?",
  ])("sin una lectura segura, null: %s", (q) => expect(said(q)).toBeNull());
});

describe("pasar una frase a otro tiempo o persona", () => {
  it.each([
    ["Pasa esta frase al pasado: «Hoy voy al mercado y compro pan».", "Hoy fui al mercado y compré pan."],
    ["Pasa al pasado: Tengo hambre y quiero comer", "Tenía hambre y quería comer."],
    ["Pon esta frase en futuro: «Mi hermano estudia medicina y vive en Madrid»", "Mi hermano estudiará medicina y vivirá en Madrid."],
    ["Cambia esta frase de «yo» a «ella»: «Yo tengo que llamar a mi madre porque olvidé su cumpleaños».", "Ella tiene que llamar a su madre porque olvidó su cumpleaños."],
    ["Cambia de él a nosotros: «Él vende su casa»", "Nosotros vendemos nuestra casa."],
  ])("%s", (a, b) => expect(rewriteAnswer(a)).toBe(b));
  it.each([
    ["¿Cuál es el pasado de «yo traigo»?", "Yo traje."],
    ["Pasa a futuro: «Compro una casa y la pinto»", "Compraré una casa y la pintaré."],
    ["Cambia esta frase a usted: «¿Puedes abrirme la puerta? Te espero afuera»", "¿Puede abrirme la puerta? Le espero afuera."],
    ["Pasa a usted: «Mándame tu dirección y dime si tienes tiempo»", "Mándeme su dirección y dígame si tiene tiempo."],
    ["Pasa esta frase a tú: «Usted debe firmar aquí y llamar a su banco»", "Tú debes firmar aquí y llamar a tu banco."],
    ["Cambia a usted: «No te preocupes, yo voy contigo»", "No se preocupe, yo voy con usted."],
  ])("%s", (a, b) => expect(rewriteAnswer(a)).toBe(b));
  it.each(["Pasa al pasado: «Quiero que vengas»", "Pasa por mi casa: necesito verte", "Pon una alarma: a las 7"])("null: %s", (q) => expect(rewriteAnswer(q)).toBeNull());
});

describe("las personas en lo que escribió el modelo", () => {
  it("lo que la persona llamó suyo vuelve a ser suyo", () => {
    const q = "Mi doctora me recetó unas gafas nuevas. ¿Para quién son las gafas?";
    expect(fixPersons("Las gafas son para ti, mi doctora te las recetó.", q, "es")).toBe("Las gafas son para ti, tu doctora te las recetó.");
    expect(fixPersons("Visitaré a mi padrino mañana.", "Mañana voy a visitar a mi padrino. ¿A quién voy a visitar?", "es")).toBe("Visitarás a tu padrino mañana.");
    expect(fixPersons("Mi hermana no me creyó.", "Se lo dije a mi hermana, pero no me creyó. ¿Quién no me creyó?", "es")).toBe("Tu hermana no te creyó.");
    expect(fixPersons("It is my dog.", "My neighbor hates my dog. Whose dog is it?", "en")).toBe("It is your dog.");
  });
  it("lo que dice NIDO de sí mismo, y lo citado, no se toca", () => {
    const q = "Mi jefe me gritó. ¿Qué hago?";
    for (const a of ["Mi consejo es que hables con calma. Te recomiendo esperar.", "Puedes decirle: «Mi jefe, necesito hablar».", "Entiendo que duele. No me parece justo."]) expect(fixPersons(a, q, "es")).toBe(a);
  });
  it("en un mensaje, cada cosa con su dueño", () => {
    const q = "Escribe un mensaje cariñoso para mi hermano diciéndole que ya recogí a sus hijos y que están en mi casa. Escribe un mensaje para mi hermano: ya recogí a sus hijos y están en mi casa.";
    expect(fixPersons("Hola, ya recogí a mis hijos y están en mi casa.", q, "es")).toContain("en mi casa");
    expect(fixPersons("Hola, ya recogí a mis hijos y están en tu casa.", "Escribe un mensaje para mi hermano: ya recogí a sus hijos y están en mi casa.", "es")).toBe("Hola, ya recogí a tus hijos y están en mi casa.");
  });
});

it("con las frases de la medida, lo que se contesta sin modelo está bien", () => {
  const wrong = CHAT_CASES.flatMap((c) => {
    const a = said(c.ask, c.lang);
    return a && chatFaults(c, a).length > 0 ? [`${c.id}: ${a}`] : [];
  });
  expect(wrong).toEqual([]);
  expect(CHAT_CASES.filter((c) => c.lang === "es" && said(c.ask)).length).toBeGreaterThanOrEqual(18);
});

it.each([
  ["Pasa esta frase a tú: «¿Podría decirme dónde vive usted?»", "¿Podrías decirme dónde vives?"],
  ["Pasa a tú: «Siéntese y dígame su nombre».", "Siéntate y dime tu nombre."],
  ["Pasa a tú: «No se preocupe, yo le ayudo».", "No te preocupes, yo te ayudo."],
  ["Pasa a tú: «El banco le espera mañana».", null],
  ["Pasa a tú: «Mi hermana viene el lunes».", null],
  ["Pon en plural: «El joven estudió para el examen».", "Los jóvenes estudiaron para el examen."],
  ["Pon en plural: «Un lápiz rojo cuesta dos pesos».", "Unos lápices rojos cuestan dos pesos."],
  ["Pon en plural: «El perro ladra y el gato duerme».", null],
  ["¿Cuál es el femenino de «toro»?", "El femenino de «toro» es «vaca»."],
  ["Trabajo de 12 de la noche a 8 de la mañana. ¿Cuántas horas trabajo?", "Son 8 horas."],
  ["Si hoy es lunes, ¿qué día será en 10 días?", "Será jueves."],
  ["Hoy es 28 de abril y la fiesta es en tres días. ¿Qué fecha es la fiesta?", "El 1 de mayo."],
  ["Hoy es 27 de febrero y la fiesta es en tres días. ¿Qué fecha es la fiesta?", null],
  ["Debo 600 dólares y pago 100 al mes. ¿En cuántos meses termino?", "En 6 meses: 600 ÷ 100."],
  ["La caja trae 30 pastillas y tomo dos al día. ¿Para cuántos días alcanza?", null],
  ["Escribe un mensaje a mi hermano: ya llegó la cama que compró.", "Hola, hermano. Ya llegó la cama que compraste."],
  ["Escribe un mensaje a mi hijo: estoy orgulloso de él porque terminó la prepa.", null],
])("%s", (q, a) => expect(said(q)).toBe(a));

it("si hay dos lecturas, calla", () => {
  expect(tellBack("Le dije a mi mamá que no iba a ir", "es")).toBeNull();
  expect(tellBack("Busco casa y trabajo en Nogales", "es")).toBeNull();
  expect(said("Pasa a futuro: «Ayer fui al cine».")).toBeNull();
});

it.each([
  ["Escribe un mensaje a Ana: su mamá me llamó.", "Hola, Ana. Tu mamá me llamó."],
  ["Escribe un mensaje a mi amigo: vendí la tele que me regaló.", "Hola, amigo. Vendí la tele que me regalaste."],
  ["Escribe un mensaje a mi hermana: que no le diga nada a mi mamá.", "Hola, hermana. No le digas nada a mi mamá."],
  ["Escribe un mensaje a mi hija: que se abrigue, hace frío.", null],
  ["Tenía 50 dólares y me encontré 20. ¿Cuánto tengo?", "Tienes 70 dólares: 50 + 20."],
])("%s", (q, a) => expect(said(q)).toBe(a));

it("un texto hecho para atascarlo no lo atasca", () => {
  const bad = ["escribe un mensaje para " + "mi a ".repeat(90), "me ".repeat(165), `${"mi ".repeat(100)}. ¿quién ${"a quién ".repeat(12)}?`, `Mi amigo me escribió: «${"págame y ".repeat(48)}». ¿Qué quiere?`, "escribe un mensaje a Ana: " + "su casa y que ".repeat(33), "«".repeat(490)];
  said("Mi tía me invitó. ¿Quién me invitó?");
  const t = performance.now();
  for (const s of bad) { said(s); forModel(s); fixPersons(s, s, "es"); }
  expect(performance.now() - t).toBeLessThan(600);
});
