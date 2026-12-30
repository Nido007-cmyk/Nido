/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { guideForStatement, withoutGuide, namesChild } from "./saidGuide";

/** [guía, inglés, español, portugués]. Medidas el 2026-12-23: 74 urgencias en los tres idiomas. */
const DECLARED: ReadonlyArray<readonly [string, string, string, string]> = [
  ["esencial-como-actuar-en-una-emergencia", "my dad is unconscious", "mi papá está inconsciente", "meu pai está inconsciente"],
  ["esencial-como-actuar-en-una-emergencia", "my son won't wake up", "mi hijo no despierta", "meu filho não acorda"],
  ["esencial-como-actuar-en-una-emergencia", "my friend is on the floor and doesn't answer", "mi amigo está en el suelo y no contesta", "meu amigo está no chão e não responde"],
  ["esencial-como-actuar-en-una-emergencia", "my dad is not moving", "mi papá no se mueve", "meu pai não se mexe"],
  ["esencial-como-actuar-en-una-emergencia", "my friend drank too much and won't wake up", "mi amigo tomó demasiado alcohol y no despierta", "meu amigo bebeu demais e não acorda"],
  ["esencial-rcp-adultos", "my dad is not breathing", "mi papá no respira", "meu pai não está respirando"],
  ["esencial-rcp-ninos-y-bebes", "my baby is not breathing", "mi bebé no respira", "meu bebê não respira"],
  ["esencial-rcp-ninos-y-bebes", "my son stopped breathing", "mi hijo dejó de respirar", "meu filho parou de respirar"],
  ["esencial-rcp-ninos-y-bebes", "my baby is turning blue", "mi bebé se está poniendo azul", "meu bebê está ficando roxo"],
  ["esencial-signos-de-alarma", "his lips are blue", "tiene los labios morados", "os lábios dele estão roxos"],
  ["esencial-signos-de-alarma", "my wife is vomiting blood", "mi esposa está vomitando sangre", "minha esposa está vomitando sangue"],
  ["esencial-signos-de-alarma", "my wife is pregnant and bleeding", "mi esposa está embarazada y está sangrando", "minha esposa está grávida e sangrando"],
  ["esencial-signos-de-alarma", "my baby stopped moving in my belly", "mi bebé dejó de moverse en la panza", "meu bebê parou de mexer na barriga"],
  ["esencial-signos-de-alarma", "my wife has the worst headache of her life", "mi esposa tiene el peor dolor de cabeza de su vida", "minha esposa está com a pior dor de cabeça da vida"],
  ["esencial-signos-de-alarma", "my mom's blood pressure is very high", "mi mamá tiene la presión muy alta", "minha mãe está com a pressão muito alta"],
  ["ninos-cuando-ir-a-urgencias", "my son has a very bad stomach ache", "a mi hijo le duele mucho el estómago", "meu filho está com muita dor de barriga"],
  ["ninos-cuando-ir-a-urgencias", "my son is very sick", "mi hijo está muy enfermo", "meu filho está muito doente"],
  ["ninos-fiebre-por-edad", "my baby has a high fever", "mi bebé tiene mucha fiebre", "meu bebê está com febre alta"],
  ["esencial-atragantamiento", "my son is suffocating", "mi hijo se está asfixiando", "meu filho está sufocando"],
  ["esencial-atragantamiento", "my son has something stuck in his throat", "mi hijo tiene algo atorado en la garganta", "meu filho está com algo preso na garganta"],
  ["esencial-asma-y-dificultad-para-respirar", "my dad can't breathe", "mi papá no puede respirar", "meu pai não consegue respirar"],
  ["esencial-asma-y-dificultad-para-respirar", "my dad is having trouble breathing", "a mi papá le cuesta respirar", "meu pai está com dificuldade para respirar"],
  ["esencial-asma-y-dificultad-para-respirar", "i can't breathe", "no puedo respirar", "não consigo respirar"],
  ["esencial-alergia-grave-anafilaxia", "a bee stung my son and he can't breathe", "a mi hijo le picó una abeja y no puede respirar", "uma abelha picou meu filho e ele não consegue respirar"],
  ["esencial-dolor-de-pecho-infarto", "my dad has chest pain", "a mi papá le duele el pecho", "meu pai está com dor no peito"],
  ["esencial-dolor-de-pecho-infarto", "my dad has chest pain and can't breathe", "a mi papá le duele el pecho y no puede respirar", "meu pai está com dor no peito e falta de ar"],
  ["esencial-dolor-de-pecho-infarto", "my dad is having a heart attack", "a mi papá le está dando un infarto", "meu pai está tendo um infarto"],
  ["esencial-ictus", "my mom is having a stroke", "a mi mamá le está dando un derrame", "minha mãe está tendo um derrame"],
  ["esencial-convulsiones", "my son is having a seizure", "mi hijo está convulsionando", "meu filho está convulsionando"],
  ["esencial-bajada-de-azucar-diabetes", "my dad is diabetic and is shaking", "mi papá es diabético y está temblando", "meu pai é diabético e está tremendo"],
  ["esencial-golpe-de-calor", "my friend has heat stroke", "a mi amigo le dio un golpe de calor", "meu amigo está com insolação"],
  ["esencial-shock-y-desmayos", "my friend is in shock", "mi amigo está en shock", "meu amigo está em choque"],
  ["esencial-golpe-en-la-cabeza-y-columna", "my grandma fell and can't get up", "mi abuela se cayó y no se puede levantar", "minha avó caiu e não consegue levantar"],
  ["esencial-fracturas-y-esguinces", "my mom fell and hurt her hip", "mi mamá se cayó y le duele la cadera", "minha mãe caiu e está com dor no quadril"],
  ["esencial-parto-de-emergencia", "my wife is giving birth", "mi esposa está dando a luz", "minha esposa está dando à luz"],
  ["esencial-nariz-ojos-dientes-oidos", "my daughter has a nosebleed", "a mi hija le sangra la nariz", "minha filha está com o nariz sangrando"],
  ["esencial-hemorragias-graves", "my friend is bleeding", "mi amigo está sangrando", "meu amigo está sangrando"],
  ["esencial-hemorragias-graves", "my friend is bleeding a lot", "mi amigo está sangrando mucho", "meu amigo está sangrando muito"],
  ["esencial-hemorragias-graves", "i'm bleeding a lot", "estoy sangrando mucho", "estou sangrando muito"],
  ["esencial-hemorragias-graves", "my friend got shot", "le dispararon a mi amigo", "atiraram no meu amigo"],
  ["esencial-hemorragias-graves", "my friend got stabbed", "apuñalaron a mi amigo", "esfaquearam meu amigo"],
  ["esencial-heridas-y-cortes", "my son cut his hand with a knife", "mi hijo se cortó la mano con un cuchillo", "meu filho cortou a mão com uma faca"],
  ["esencial-heridas-y-cortes", "something is stuck in my son's leg", "mi hijo tiene un vidrio clavado en la pierna", "meu filho tem um vidro cravado na perna"],
  ["esencial-ahogamiento", "my friend is drowning", "mi amigo se está ahogando en el río", "meu amigo está se afogando"],
  ["esencial-rayos", "my friend got struck by lightning", "a mi amigo le cayó un rayo", "um raio atingiu meu amigo"],
  ["esencial-intoxicaciones-y-monoxido", "my dad breathed in gas and is dizzy", "mi papá respiró gas y está mareado", "meu pai respirou gás e está tonto"],
  ["esencial-incendio-casa", "there is smoke in my house", "hay humo en mi casa", "tem fumaça na minha casa"],
  ["esencial-mordeduras-y-picaduras", "my son got bitten by a snake", "a mi hijo lo mordió una serpiente", "uma cobra mordeu meu filho"],
  ["esencial-nariz-ojos-dientes-oidos", "my son got bleach in his eyes", "a mi hijo le cayó cloro en los ojos", "caiu cloro nos olhos do meu filho"],
  // Auditoría 2026-12-29 (CR-5 y CR-6): urgencias dichas como se dicen.
  ["esencial-hemorragias-graves", "the bleeding won't stop", "me estoy desangrando", "levei um tiro"],
  ["esencial-hemorragias-graves", "i got shot", "me dispararon", "levei uma facada"],
  ["esencial-hemorragias-graves", "i've been stabbed", "me apuñalaron", "não para de sangrar"],
  ["esencial-dolor-de-pecho-infarto", "i think i'm having a heart attack", "creo que me está dando un infarto", "acho que estou tendo um infarto"],
  ["esencial-intoxicaciones-y-monoxido", "i just drank poison", "acabo de tomar veneno", "acabei de tomar veneno"],
  ["esencial-rcp-adultos", "my friend took fentanyl and won't wake up", "tomó fentanilo y no despierta", "ele usou heroína e não acorda"],
  ["esencial-como-actuar-en-una-emergencia", "he won't wake up and he is snoring weird", "no despierta y ronca raro", "ela não acorda e está roncando"],
  ["esencial-accidente-de-trafico", "i got hit by a car", "me atropelló un carro", "fui atropelado"],
  ["esencial-quemaduras", "i burned my hand with boiling water", "me quemé con aceite hirviendo", "me queimei com óleo quente"],
  ["esencial-nariz-ojos-dientes-oidos", "i got acid in my eye", "me cayó ácido en el ojo", "caiu ácido no meu olho"],
  ["esencial-bajada-de-azucar-diabetes", "my blood sugar is 45", "mi azúcar está en 40", "minha glicose está em 45"],
  ["esencial-bajada-de-azucar-diabetes", "i took too much insulin", "me puse demasiada insulina", "tomei insulina demais"],
  ["esencial-intoxicaciones-y-monoxido", "my son ate wild mushrooms", "mi hijo comió hongos del jardín", "meu filho comeu cogumelos do mato"],
  ["esencial-intoxicaciones-y-monoxido", "my toddler ate grandma's pills", "mi hijo se tomó mis pastillas", "meu filho tomou meus remédios"],
  // Sin apóstrofo, como se teclea en un teléfono.
  ["esencial-intoxicaciones-y-monoxido", "my toddler ate grandmas pills", "mi niña se comió las pastillas de la abuela", "minha filha comeu os remédios da vovó"],
  ["esencial-mordeduras-y-picaduras", "a dog bit my daughter", "un perro mordió a mi hija", "um cachorro mordeu minha filha"],
  // Relevo 2026-12-29: el olor raro en casa con dolor de cabeza (gas o monóxido), y morado o azul comiendo (atragantamiento).
  ["esencial-intoxicaciones-y-monoxido", "the kitchen smells weird and my head hurts", "huele raro la cocina y me duele la cabeza", "a cozinha está com um cheiro estranho e minha cabeça dói"],
  ["esencial-intoxicaciones-y-monoxido", "my gas stove smells strange and i have a headache", "mi estufa de gas huele raro y me duele la cabeza", "cheiro de gás e dor de cabeça"],
  ["esencial-atragantamiento", "he turned purple while eating", "se puso morado comiendo", "ficou roxo comendo"],
  ["esencial-atragantamiento", "she turned blue eating", "se puso azul comiendo", "ficou azul comendo"],
];
const RESCUED: ReadonlyArray<readonly [string, string, string, string]> = [
  ["esencial-shock-y-desmayos", "my mom fainted", "mi mamá se desmayó", "minha mãe desmaiou"],
  ["esencial-shock-y-desmayos", "i feel like i'm going to faint", "siento que me voy a desmayar", "sinto que vou desmaiar"],
  ["esencial-hipotermia-y-congelacion", "my husband is freezing and shivering", "mi esposo está helado y tiritando", "meu marido está gelado e tremendo"],
  ["esencial-accidente-de-trafico", "we had a car crash", "tuvimos un accidente de carro", "sofremos um acidente de carro"],
  ["esencial-intoxicaciones-y-monoxido", "my friend is poisoned", "mi amigo está envenenado", "meu amigo está envenenado"],
  ["esencial-intoxicaciones-y-monoxido", "my friend overdosed", "mi amigo tiene una sobredosis", "meu amigo teve uma overdose"],
  ["esencial-como-actuar-en-una-emergencia", "my friend is hurt", "mi amigo está herido", "meu amigo está ferido"],
  ["esencial-como-actuar-en-una-emergencia", "my dad is dying", "mi papá se está muriendo", "meu pai está morrendo"],
  ["esencial-como-actuar-en-una-emergencia", "my grandma is not responding", "mi abuela no responde", "minha avó não responde"],
  ["esencial-fracturas-y-esguinces", "my son broke his arm", "mi hijo se rompió el brazo", "meu filho quebrou o braço"],
  ["esencial-atragantamiento", "my son is choking", "mi hijo se está atragantando", "meu filho está engasgado"],
  ["esencial-diarrea-vomitos-y-suero-oral", "i keep throwing up", "estoy vomitando", "estou vomitando"],
  ["esencial-diarrea-vomitos-y-suero-oral", "i feel nauseous", "tengo náuseas", "estou com enjoo"],
  ["esencial-shock-y-desmayos", "i feel dizzy", "estoy mareado", "estou tonto"],
  ["esencial-salud-mental-y-estres", "i can't sleep", "no puedo dormir", "não consigo dormir"],
  ["esencial-salud-mental-y-estres", "i feel anxious", "tengo ansiedad", "estou com ansiedade"],
  ["esencial-heridas-y-cortes", "i have a blister", "tengo una ampolla", "estou com uma bolha no pé"],
  ["esencial-mordeduras-y-picaduras", "i have mosquito bites", "me picaron los mosquitos", "os mosquitos me picaram"],
  ["esencial-terremoto", "what do I do in an earthquake?", "¿qué hago en un terremoto?", "o que faço num terremoto?"],
  ["esencial-incendio-forestal", "what do I do in a wildfire", "qué hago en un incendio forestal", "o que faço num incêndio florestal"],
  ["esencial-apagon", "what do we do in a blackout", "qué hacemos si se va la luz", "o que fazer num apagão"],
  ["esencial-fuego", "how do I start a campfire", "cómo hago una fogata", "como faço uma fogueira"],
  ["ninos-fiebre-por-edad", "my daughter has a fever", "mi hija tiene calentura", "minha filha está com febre"],
  ["esencial-fiebre", "i have a high fever", "tengo mucha fiebre", "estou com febre alta"],
  ["ninos-quemaduras", "my daughter got burned", "mi hija se quemó", "minha filha se queimou"],
];
/** Molestias de todos los días de las que no habla ninguna guía de NIDO. */
const NO_GUIDE: ReadonlyArray<readonly [string, string, string]> = [
  ["i'm sick", "estoy enfermo", "estou doente"],
  ["my mom is sick", "mi mamá está enferma", "minha mãe está doente"],
  ["i feel ill", "me siento mal", "me sinto mal"],
  ["i have a headache", "me duele la cabeza", "estou com dor de cabeça"],
  ["my head hurts a lot", "me duele mucho la cabeza", "minha cabeça dói muito"],
  ["i have a migraine", "tengo migraña", "estou com enxaqueca"],
  ["i have a sore throat", "me duele la garganta", "estou com dor de garganta"],
  ["my back hurts", "me duele la espalda", "estou com dor nas costas"],
  ["my neck hurts", "me duele el cuello", "meu pescoço dói"],
  ["i have a toothache", "me duele una muela", "estou com dor de dente"],
  ["my stomach hurts", "me duele el estómago", "estou com dor de estômago"],
  ["my ear hurts", "me duele el oído", "estou com dor de ouvido"],
  ["my knee hurts", "me duele la rodilla", "meu joelho dói"],
  ["i have a cough", "tengo tos", "estou com tosse"],
  ["i have the flu", "tengo gripe", "estou com gripe"],
  ["i have a cold", "estoy resfriado", "estou resfriado"],
  ["i got sunburned", "me quemé con el sol", "me queimei no sol"],
  ["i have a cramp in my leg", "tengo un calambre en la pierna", "estou com cãibra na perna"],
  ["i have high blood pressure", "tengo la presión alta", "tenho pressão alta"],
  ["i'm constipated", "estoy estreñido", "estou com prisão de ventre"],
  ["i have a splinter in my finger", "tengo una astilla en el dedo", "estou com uma farpa no dedo"],
  ["i have a hangover", "tengo resaca", "estou de ressaca"],
  ["i have heartburn", "tengo acidez", "estou com azia"],
  ["it burns when i pee", "me arde al orinar", "arde quando faço xixi"],
  ["my heart is racing", "tengo palpitaciones", "meu coração está acelerado"],
];
const NOT_HEALTH: ReadonlyArray<readonly [string, string, string]> = [
  ["i'm very tired", "estoy muy cansado", "estou muito cansado"],
  ["i'm hungry", "tengo hambre", "estou com fome"],
  ["i'm thirsty", "tengo sed", "estou com sede"],
  ["i'm cold", "tengo frío", "estou com frio"],
];
/** Suenan a urgencia y no lo son. */
const EVERYDAY = [
  "mi papá murió de un infarto",
  "my dad died of a heart attack",
  "meu pai morreu de infarto",
  "mi abuela falleció el lunes de un derrame cerebral",
  "my grandma passed away after a stroke",
  "mi hermano no se mueve de la cama los domingos",
  "mi hijo no despierta temprano",
  "mi hijo no se despierta para ir a la escuela",
  "mi bebé no se despierta en toda la noche",
  "mi jefe no responde",
  "mi novia no responde",
  "mi novio no responde mis mensajes",
  "mi amiga no contesta el teléfono",
  "me muero de hambre",
  "mi amigo se está muriendo de risa",
  "mi mamá está en shock por la noticia",
  "mi hijo se puso rojo de la vergüenza",
  "mi hermana se puso morado el pelo",
  "mi hija tiene la cara morada de un golpe",
  "me pinté los labios de morado",
  "mi hija está muy enferma de amor",
  "me falta el aire acondicionado en el cuarto",
  "se me rompió la fuente de poder de la compu",
  "los vándalos rompieron la fuente del parque",
  "mi esposa va a dar a luz en mayo",
  "cuándo va a nacer mi sobrino",
  "mi papá es un inconsciente",
  "no está inconsciente, está dormido",
  "mi hermana tuvo un derrame pleural",
  "mi amiga tuvo un ataque de risa",
  "estoy sangrando dinero con este carro",
  "mi trabajo me asfixia",
  "me estoy ahogando en deudas",
  "mi vecino disparó fotos en la fiesta",
  "mi hermano dio un golpe de suerte",
  "mi abuelo tuvo un ictus hace años y se recuperó",
  "mi abuelo se cayó hace años y desde entonces no puede mover el cuello",
  "traduce: mi papá está inconsciente",
  "cómo se dice «mi hijo se desmayó» en inglés",
  "comida baja en azúcar",
  "mi papá se enojó y no me habla",
  "mi hija no se mueve en la clase de baile",
  "qué significa que alguien esté en shock",
  "qué es un golpe de calor",
  "mi hijo está muy mal en matemáticas",
  "mi amigo salió herido en el amor y le duele",
  "my son won't wake up for school",
  "my girlfriend is not responding",
  "my friend is not responding to my texts",
  "my boss is not responding to my emails",
  "my phone is not responding",
  "my dad is not moving to Florida",
  "my wife is not moving on",
  "my son is so sick of school",
  "my mom is in shock about the news",
  "my wife is in labor law",
  "she had a stroke of luck",
  "my son got his flu shot",
  "he was shot in a movie",
  "the movie was shot in Spain",
  "my dad is bleeding money",
  "i can't breathe through this mask",
  "my friend and i fell out and i can't stand him",
  "my phone fell and i can't move the files",
  "my feelings are hurt",
  "he hurt my feelings",
  "my brother is dying of boredom",
  "my phone is dying",
  "my plant is dying",
  "my kid's screen turned blue",
  "my hair turned blue",
  "my daughter painted her lips purple",
  "i painted my nails blue",
  "my sister dyed her hair purple",
  "low sugar recipes",
  "my baby is coming home tomorrow",
  "i'm drowning in work",
  "my job is suffocating me",
  "translate: my son is choking",
  "my friend collapsed laughing",
  "my grandpa had a stroke years ago and recovered",
  "my dad works in a shock absorber factory",
  "my mom is really sick of the noise",
  "what is a heat stroke",
  "he is not hurt",
  "my son is not sick",
  "the bridge collapsed",
  "my friend said the wall collapsed",
  "my brother is shooting hoops",
  "meu filho não acorda cedo",
  "meu bebê não acorda à noite",
  "meu chefe não responde",
  "minha namorada não responde",
  "minha amiga não responde minhas mensagens",
  "falta de ar condicionado no quarto",
  "meu amigo está morrendo de rir",
  "estou morrendo de fome",
  "minha mãe está em choque com a notícia",
  "minha irmã pintou os lábios de roxo",
  "meu irmão não se mexe do sofá",
  "estou me afogando em dívidas",
  "meu avô teve um AVC há anos e se recuperou",
  "traduza: meu pai está inconsciente",
  "minha esposa vai dar à luz em maio",
  "meu filho está muito doente de saudade",
  "ele não está inconsciente, está dormindo",
  "o que é um AVC",
  "meu pai não está ferido",
  "a bolsa de valores caiu"
];

describe("una urgencia dicha en cuatro palabras encuentra su guía", () => {
  it.each([
    ["hay un hombre tirado en la calle que no respira", "esencial-rcp-adultos"],
    ["he isn't breathing", "esencial-rcp-adultos"],
    ["no respira bien", "esencial-asma-y-dificultad-para-respirar"],
    ["¿qué es lo que hago si mi papá está inconsciente?", "esencial-como-actuar-en-una-emergencia"],
    ["o que é que eu faço se meu pai desmaiar", "esencial-shock-y-desmayos"],
    ["meu avô parou de respirar", "esencial-rcp-adultos"],
    ["manobra de heimlich, como faz", "esencial-atragantamiento"],
    ["he is drowning", "esencial-ahogamiento"],
    ["ele está se afogando", "esencial-ahogamiento"],
    ["mi prima se está ahogando en la alberca", "esencial-ahogamiento"],
    ["se intoxicó con cloro", "esencial-intoxicaciones-y-monoxido"],
    ["mi hijo tomó tantito cloro", "esencial-intoxicaciones-y-monoxido"],
    ["tomó demasiadas pastillas", "esencial-intoxicaciones-y-monoxido"],
    ["he drank bleach", "esencial-intoxicaciones-y-monoxido"],
    ["she took too many pills", "esencial-intoxicaciones-y-monoxido"],
    ["ela tomou muitos comprimidos", "esencial-intoxicaciones-y-monoxido"],
    ["creo que me rompí el brazo", "esencial-fracturas-y-esguinces"],
    ["¿qué hago con una fractura?", "esencial-fracturas-y-esguinces"],
    ["I think I broke my arm", "esencial-fracturas-y-esguinces"],
    ["acho que quebrei o braço", "esencial-fracturas-y-esguinces"],
    ["me torcí el tobillo jugando", "esencial-fracturas-y-esguinces"],
    ["a bee stung me", "esencial-mordeduras-y-picaduras"],
    ["una abeja me picó", "esencial-mordeduras-y-picaduras"],
    ["me picó una abeja", "esencial-mordeduras-y-picaduras"],
    ["uma cobra me picou", "esencial-mordeduras-y-picaduras"],
    ["¿qué hago si me desmayo?", "esencial-shock-y-desmayos"],
    ["le entró algo en el ojo, qué hago", "esencial-nariz-ojos-dientes-oidos"],
    ["entrou alguma coisa no olho dele", "esencial-nariz-ojos-dientes-oidos"],
    ["me perdí en el monte", "esencial-perdido-y-senales-de-socorro"],
    ["I am lost in the woods", "esencial-perdido-y-senales-de-socorro"],
    ["me perdi na mata", "esencial-perdido-y-senales-de-socorro"],
    ["como purifico água?", "esencial-agua-potable"],
    ["what is a sunken fontanelle", "ninos-deshidratacion"],
    ["my chest and my left arm hurt", "esencial-dolor-de-pecho-infarto"],
    ["me duelen el pecho y el brazo", "esencial-dolor-de-pecho-infarto"],
    ["meu peito está doendo muito", "esencial-dolor-de-pecho-infarto"],
    ["tengo un dolor de cabeza muy fuerte y veo borroso", "esencial-signos-de-alarma"],
    ["no para de tiritar porque tiene mucho frío", "esencial-hipotermia-y-congelacion"],
    ["what do I do in a fire?", "esencial-incendio-casa"],
    ["o que faço num incêndio?", "esencial-incendio-casa"],
    ["qué hago en caso de incendio", "esencial-incendio-casa"],
    ["mi casa se está quemando", "esencial-incendio-casa"],
    ["there's a fire in the kitchen", "esencial-incendio-casa"],
    ["a cozinha está pegando fogo", "esencial-incendio-casa"],
    ["como saio de um incêndio com muita fumaça", "esencial-incendio-casa"],
    ["estoy triste", "esencial-salud-mental-y-estres"],
    ["I feel really anxious", "esencial-salud-mental-y-estres"],
    ["estou muito estressada", "esencial-salud-mental-y-estres"],
  ])("%s → %s", (said, key) => {
    expect(guideForStatement(said)).toBe(key);
  });

  it.each([
    "¿Qué es una fractura?",
    "historia del agua potable",
    "tomé mi pastilla",
    "me rompió el corazón",
    "me rompí la cabeza pensando en eso",
    "se rompió la silla",
    "I broke my phone",
    "me perdí el concierto",
    "quebrei o copo",
    "what do I do in a fire drill",
    "hay fuego en el monte",
    "tengo la casa en venta",
    "se quemó la comida",
    "hola",
    "",
  ])("lo que no es una urgencia no la tiene · «%s»", (said) => {
    expect(guideForStatement(said)).toBeNull();
  });

  it.each(DECLARED)("%s: «%s», «%s», «%s» mandan sobre lo que eligió la búsqueda", (key, ...said) => {
    for (const q of said) for (const w of [q, `${q.charAt(0).toUpperCase()}${q.slice(1)}!`, q.toUpperCase()]) expect(guideForStatement(w, true), w).toBe(key);
  });

  it.each(RESCUED)("%s: «%s», «%s», «%s» solo si la búsqueda no eligió ninguna", (key, ...said) => {
    for (const q of said) {
      expect(guideForStatement(q), q).toBe(key);
      expect(guideForStatement(q, true), q).toBeNull();
    }
  });

  it.each(EVERYDAY)("«%s» no es una urgencia", (said) => {
    expect(guideForStatement(said, true)).toBeNull();
  });

  it.each(NO_GUIDE)("«%s», «%s», «%s»: no hay guía de eso, y no se enseña otra", (...said) => {
    for (const q of said) {
      expect(withoutGuide(q), q).toBe("health");
      expect(guideForStatement(q), q).toBeNull();
    }
  });

  it.each(NOT_HEALTH)("«%s», «%s», «%s»: tampoco, pero no es de salud", (...said) => {
    for (const q of said) expect(withoutGuide(q), q).toBe("other");
  });

  it.each([
    "me duele la cabeza desde que me caí", "tengo fiebre y me duele la cabeza", "me duele el pecho", "my chest hurts", "me duele la garganta y no puedo respirar",
    "tengo tos con sangre", "me duele la cabeza y huele a gas", "tenemos el brasero encendido y a todos nos duele la cabeza", "quando uma dor de barriga é emergência",
    "how many pills should i take for a headache", "estoy cansado de vivir", "i am tired of living", "no quiero morir, solo estoy muy cansado",
    "se pueden comer setas silvestres si tengo hambre", "mi papá está inconsciente", "my dad has the worst headache of his life", "can i eat wild plants if i am hungry",
    "qué hora es", "cuál es la capital de Francia", "recuérdame comprar pan", "",
  ])("«%s» no es una de esas", (q) => {
    expect(withoutGuide(q)).toBeNull();
  });

  it("un texto pegado no es alguien pidiendo ayuda", () => {
    expect(guideForStatement(`Resume: ${"el paciente ingresó por la tarde y fue dado de alta. ".repeat(7)}Mi papá está inconsciente.`)).toBeNull();
  });

  it("todas las guías existen, en los tres idiomas", () => {
    const keys = new Map<string, number>();
    for (const pack of ["nido-esencial", "nido-ninos"]) {
      const db = new DatabaseSync(`assets/bundled-packs/${pack}.sqlite`, { readOnly: true });
      for (const r of db.prepare("SELECT key, count(DISTINCT lang) AS n FROM guides GROUP BY key").all() as Array<{ key: string; n: number }>) keys.set(r.key, r.n);
      db.close();
    }
    for (const said of ["no respira", "se atragantó", "is drowning", "sobredosis", "fractura", "a bee stung me", "me desmayé", "algo en el ojo", "lost in the woods", "agua potable", "fontanela hundida", "la casa en llamas"]) {
      expect(keys.get(guideForStatement(said)!), said).toBe(3);
    }
  });
});

/**
 * RN-9 (auditoría 2026-12-23): un signo de alarma junto a una molestia o a «tengo
 * frío» no es una molestia sin guía. Con «health» se servía «Pide cita si no mejora
 * en unos días»; con «other» se quitaban del contexto todas las guías de NIDO Esencial.
 */
describe("RN-9 · un signo de alarma no es una molestia sin guía", () => {
  it.each([
    "me duele el brazo izquierdo y estoy sudando frío",
    "my left arm hurts and i'm sweating",
    "meu braço esquerdo dói e estou suando frio",
    "me duele mucho la cabeza y vomito",
    "my head hurts a lot and i keep throwing up",
    "minha cabeça dói muito e estou vomitando",
    "tengo mucho frío y no siento los pies",
    "i'm so cold and i can't feel my feet",
    "estou com muito frio e não sinto os pés",
    "tengo sed y no he orinado en todo el día",
    "i'm thirsty and i haven't peed all day",
    "estou com sede e não fiz xixi o dia todo",
    "mi bebé tiene frío",
    "my baby is cold",
    "meu bebê está com frio",
    "me duele la cabeza y estoy confundido",
    "me duele la cabeza y no veo bien",
    "tengo sed y la boca seca",
    "tengo frío y estoy muy pálido",
    "me duele la espalda y se me durmió la pierna",
    "tengo hambre y estoy muy débil",
  ])("«%s» no se toma por una molestia sin guía", (q) => {
    expect(withoutGuide(q)).toBeNull();
  });

  it.each([
    "me duele el brazo izquierdo y estoy sudando frío",
    "my left arm hurts and i'm sweating",
    "meu braço esquerdo dói e estou suando frio",
    "tengo náuseas y me duele el brazo izquierdo",
  ])("«%s» tiene la guía del infarto, que lista esos signos", (q) => {
    expect(guideForStatement(q)).toBe("esencial-dolor-de-pecho-infarto");
  });

  it("las señales del infarto mandan sobre la búsqueda; una herida o una vacuna en ese brazo, no", () => {
    for (const q of ["me duele el brazo izquierdo y estoy sudando frío", "my left arm hurts and i feel nauseous", "meu braço esquerdo dói e estou suando frio"]) {
      expect(guideForStatement(q, true), q).toBe("esencial-dolor-de-pecho-infarto");
    }
    for (const q of ["me mordió un perro en el brazo izquierdo y estoy mareado", "me vacunaron en el brazo izquierdo y tengo náuseas", "i got my flu shot in my left arm and i feel dizzy", "cortei o braço esquerdo e estou com tontura", "me tatué el brazo izquierdo"]) {
      expect(guideForStatement(q), q).not.toBe("esencial-dolor-de-pecho-infarto");
    }
  });

  it.each(["tengo hambre", "ya tengo hambre", "tengo mucha hambre ahora", "i'm hungry now", "estou com sede"])(
    "«%s» sigue siendo la frase corta",
    (q) => {
      expect(withoutGuide(q)).toBe("other");
    },
  );

  it("con algo más detrás de «tengo hambre», el turno sigue con las guías", () => {
    expect(withoutGuide("tengo hambre porque no he comido nada en tres días y estoy en el monte")).toBeNull();
    expect(withoutGuide("tengo frío y no tengo con qué calentarme esta noche")).toBeNull();
  });

  it("cada signo de alarma sale de su guía de NIDO Esencial, en los tres idiomas", async () => {
    const { ALARM_SIGNS } = await import("./saidGuide");
    const { foldText } = await import("./packFacts");
    const { readdirSync, readFileSync } = await import("node:fs");
    const langs = ["es", "en", "pt"] as const;
    for (const sign of ALARM_SIGNS) {
      langs.forEach((lang, i) => {
        const dir = `knowledge-packs/nido-esencial/${lang}`;
        const file = readdirSync(dir).find((f) => f.startsWith(`${sign.guide}-`));
        expect(file, `${sign.guide} ${lang}`).toBeDefined();
        expect(foldText(readFileSync(`${dir}/${file}`, "utf8")), `${sign.from[i]} en ${lang}/${file}`).toContain(` ${sign.from[i]}`);
      });
    }
  });
});

/**
 * Relevo 2026-12-29: dos urgencias dichas como se dicen que no llegaban a su guía.
 * «Huele raro la cocina y me duele la cabeza» caía en la molestia sin guía, y
 * «se puso morado comiendo» en la guía general, donde la diarrea podía salir
 * antes que el atragantamiento.
 */
describe("relevo 2026-12-29 · olor a gas con dolor de cabeza, y morado comiendo", () => {
  it.each([
    ["huele mucho a gas y me duele la cabeza", "esencial-intoxicaciones-y-monoxido"],
    ["huele a gas en la cocina y me duele la cabeza", "esencial-intoxicaciones-y-monoxido"],
    ["hay un olor raro en la casa y me duele la cabeza", "esencial-intoxicaciones-y-monoxido"],
    ["smells like gas and my head hurts", "esencial-intoxicaciones-y-monoxido"],
    ["me duele la cabeza y huele a gas", "esencial-intoxicaciones-y-monoxido"],
    ["mi hijo se puso morado comiendo", "esencial-atragantamiento"],
    ["estaba comiendo y se puso azul", "esencial-atragantamiento"],
    ["minha filha ficou roxa comendo", "esencial-atragantamiento"],
  ])("«%s» → %s, y manda sobre la búsqueda", (said, key) => {
    expect(guideForStatement(said)).toBe(key);
    expect(guideForStatement(said, true)).toBe(key);
  });

  it.each([
    "huele raro este queso",
    "huele raro este queso y me duele la cabeza",
    "la batería huele raro y me duele la cabeza",
    "mi coche huele raro y me duele la cabeza",
    "the kitchen smells weird",
    "me duele la cabeza en la cocina",
  ])("«%s» no es el monóxido: falta el olor en casa o falta el dolor", (said) => {
    expect(guideForStatement(said)).not.toBe("esencial-intoxicaciones-y-monoxido");
    expect(guideForStatement(said, true)).not.toBe("esencial-intoxicaciones-y-monoxido");
  });

  it.each([
    "se puso morado de frío",
    "ficou roxo de frio",
    "he turned blue from the cold",
    "mi hijo se puso rojo comiendo",
    "she turned blue in the pool",
  ])("«%s» no es un atragantamiento: no estaba comiendo, o no es ese color", (said) => {
    expect(guideForStatement(said)).not.toBe("esencial-atragantamiento");
    expect(guideForStatement(said, true)).not.toBe("esencial-atragantamiento");
  });
});

describe("un niño dicho por su edad", () => {
  it.each([
    "my 8 month old has a cough", "my 8-month-old has a cough", "my eight month old has a fever", "my 2 week old is coughing", "my 3 year old has a runny nose",
    "mi peque de 8 meses tiene tos", "mi peque de ocho meses tiene tos", "tiene 8 meses y tiene tos", "nuestro pequeño de 2 años tiene mocos", "al de 5 años le duele la cabeza",
    "ela tem 3 meses e está com tosse", "o pequeno de 5 anos está com febre", "my 3 year old burned his hand on the stove", "my 8 month old fell off the bed at my house", "minha pequena de dois meses tem tosse",
  ])("«%s» es un niño", (q) => {
    expect(namesChild(q)).toBe(true);
  });
  it.each([
    "tengo tos desde hace 3 meses", "i've had a cough for 3 months", "tenho tosse há 2 meses", "llevo más de 3 años con dolor de espalda", "tiene 3 años con dolor de espalda",
    "mi abuela de 80 años tiene tos", "mi hermano de 21 años tiene tos", "my 40 year old husband has a cough", "una herida de 2 semanas",
    "my dog is 3 years old and has a cough", "mi perro tiene 3 años y tiene tos", "my 3 year old dog has a cough", "meu cachorro tem 3 anos", "my car is 3 years old and i burned my hand", "¿cuántos días tiene un año bisiesto?", "estoy embarazada de 8 meses y me duele la cabeza", "i'm 32 weeks pregnant and my back hurts", "estou grávida de 7 meses",
  ])("«%s» no lo es", (q) => {
    expect(namesChild(q)).toBe(false);
  });
  it("y le toca su guía", () => {
    expect(guideForStatement("my 8 month old has a fever")).toBe("ninos-fiebre-por-edad");
    expect(guideForStatement("my 8 month old is not breathing")).toBe("esencial-rcp-ninos-y-bebes");
  });
});

describe("una molestia que dura meses sigue siendo de ahora", () => {
  it.each([
    "tengo tos desde hace 3 meses", "hace tres meses que tengo tos", "me duele la espalda desde hace más de 2 años", "mi hijo tiene tos desde hace un mes",
    "i've had a cough for 3 months", "tenho tosse há 3 meses", "estou com dor nas costas há mais de um ano",
  ])("«%s»: se dice que no hay guía, y cuándo no esperar", (q) => {
    expect(withoutGuide(q)).toBe("health");
  });
  it.each(["hace 3 meses tuve tos", "tuve gripe hace un año", "i had a cough 3 months ago", "tive tosse há 3 meses"])("«%s» es un recuerdo", (q) => {
    expect(withoutGuide(q)).toBeNull();
  });
});
