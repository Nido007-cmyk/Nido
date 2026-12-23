/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ¿Es un nombre lo que sigue a «my son is…» o a «recuerda que mi hijo…»?
 *
 * En ese hueco cabe un nombre, y también cualquier cosa que le pase a esa
 * persona. Se tomaba siempre por nombre: «my son is choking» contestaba «Done,
 * I'll remember Choking (son)» en vez de abrir la guía de atragantamiento, y
 * «recuerda que mi hijo es alérgico» creaba a la persona «Es Alérgico» (tablet
 * emulada, 2026-12-23). Ahora hace falta una prueba de que es un nombre.
 */

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const words = (s: string): Set<string> => new Set(s.trim().split(/\s+/));

/** Nombres de pila corrientes, sin acentos: solo para aceptar los que llegan en minúscula. */
const FIRST_NAMES = words(`
aaron abel abigail abraham ada adam adan adela adelina adolfo adrian adriana agustin agustina aida aitana alan alana alba alberto aldo alejandra alejandro alex alexa alexander alexandra alexandre alexis alfonso alfred alfredo alice alicia aline alison allison alma alonso alvaro amalia amanda amelia america amy ana anabel anderson andre andrea andreia andres andrew angela angelica angelina angelo anita ann anna anne antonia antonio araceli ariana ariel armando arnaldo arthur arturo asher ashley augusto aurora austin ava barbara beatriz belen ben benito benjamin bernardo berta bertha beth betty bianca blas brad braulio brenda brian bruna bruno bryan caio caleb camila camilo carl carla carlos carmela carmen carol carolina caroline catalina catarina cecilia celeste celia cesar charles charlie charlotte chris christian christina christine christopher cindy claire clara claudia claudio clemente cody colin connor cristian cristina cristobal cynthia daisy dalia dan daniel daniela danielle danny dario david debora deborah delia denis denise dennis derek diana diane diego dominic donald dora doris dorothy douglas dulce dylan eddie edgar edith edna eduarda eduardo edward edwin efrain elena eli elias elijah elisa elizabeth ella ellen eloisa elsa elvira emanuel emilia emiliano emilio emily emma enrique eric erica erick erik erika ernesto esmeralda esteban estela esther ethan eugenia eva evelyn ezequiel fabian fabiana fabio fatima federico felipe felix fermin fernanda fernando fidel flavia flavio florencia francisca francisco frank fred frida gabriel gabriela gael gary geraldo gerardo german gilberto gina giovanna gisela gloria gonzalo greg gregorio gregory guadalupe guilherme guillermo gustavo hannah harold harry hector heitor helen helena henrique henry heriberto hernan hilda horacio hugo humberto ian ignacio igor ines ingrid irene iris irma isaac isabel isabela isabella isaias isidro ismael israel itzel ivan ivonne jack jackson jacob jacqueline jaime jake james jane janet jared jasmine jason javier jean jeff jefferson jennifer jenny jeremy jerry jesse jessica jesus jill jim jimena jimmy joan joana joao joaquin joaquina joe joel john johnny jonas jonathan jordan jorge jose josefa josefina joseph josh joshua josue juan juana judith julia julian juliana julie julieta julio justin karen karina karla kate katherine kathy katia keith kelly ken kenneth kevin kim kimberly kyle lara larissa larry laura lauren lautaro lea leandro leo leon leonardo leonel leonor leticia leticia levi liam lidia lilia liliana lily linda lisa livia logan lorena lorenzo louis lourdes luana luca lucas lucero lucia luciana luciano lucy luigi luis luisa luiz luna lydia madison magdalena manuel manuela marc marcela marcelo marcia marco marcos margaret margarita maria mariah mariana marianne mariano maribel marie marilyn marina mario marisa marisol marlene marta martha martin martina mary mason mateo mateus matheus mathew matias matilde matt matthew mauricio mauro max maya megan melissa mercedes mia micaela michael michelle miguel mike milagros milena miranda miriam moises molly monica morgan nancy naomi natalia natalie natan nathan nayeli nelson nestor nicholas nick nicolas nicole nina noah noe noelia noemi nora norma octavio olga oliver olivia omar orlando oscar osvaldo otavio otto pablo paloma pamela paola patricia patrick patty paul paula paulina paulo pedro peggy penelope peter phil philip pilar priscila rachel rafael rafaela ralph ramiro ramon ramona randy raphael raquel raul raymond rebeca rebecca regina reinaldo renata renato rene ricardo richard rita robert roberta roberto rocio rodolfo rodrigo rogelio roger roman romina ronald rosa rosalia rosario ruben ruth ryan sabrina salma salome sam samantha samuel sandra santiago sara sarah saul scott sean sebastian selena sergio sharon sheila silvana silvia simon simone sofia sonia sophia stefania stella stephanie stephen steve steven stuart susan susana susanna tamara tania tatiana ted teo teodoro teresa thais thalia thiago thomas tiago tim timothy tina todd tom tomas tony tyler ulises valentin valentina valeria vanesa vanessa vera veronica vicente victor victoria vincent vinicius violeta virginia vitor viviana walter wanda wendy wesley william wilson ximena xavier yadira yahir yamila yasmin yesenia yolanda zacarias zoe
`);

/** Lo que nunca es un nombre en ese hueco, ni con mayúscula: verbos, estados y palabras de relación. */
const NEVER_A_NAME = words(`
es era esta estaba fue sera tiene tenia tuvo tendra vive vivia vivio trabaja trabajaba estudia estudiaba cumple cumplio nacio murio fallecio toma tomaba come duerme juega va viene llega sale usa lleva necesita quiere puede debe sabe habla padece sufre odia ama adora prefiere cree piensa dice hace da ve vende compra maneja conduce corre nada canta baila lee escribe pinta toca entra empieza termina celebra mide pesa calza viaja visita perdio dejo cambio mayor menor pequeno pequena chico grande mediano mediana unico unica siempre tambien solo casi hoy manana ayer desde cuando con sin por para
e estava foi tem tinha teve mora morava trabalha estuda faz fez nasceu morreu dorme joga vai vem chega sai leva precisa quer pode deve fala odeia prefere acha pensa diz dirige danca escreve comeca mede calca ja sempre tambem so quase hoje amanha ontem mais velho velha novo nova cacula doente com sem
is was has had are were be been lives lived works worked studies studied goes went comes came plays played takes took eats ate likes liked loves loved hates hated wants needs can cannot cant doesnt didnt wont will would should must speaks drives runs swims sings hasnt isnt wasnt turns turned weighs uses wears drinks smokes
a an the on in at to of for with without from by about up down out off over under my your his her our their its this that these those there here not no very so too really quite just only also always never still already almost now today tomorrow tonight i you he she it we they who what where when why how if because
sick ill hurt injured dead dying pregnant allergic diabetic asthmatic epileptic autistic deaf blind mute tired sad angry upset scared afraid lost missing gone drunk high ok okay fine good great bad better worse well home away late early asleep awake alive stuck trapped unconscious unresponsive cold hot warm wet blue pale red purple dizzy weak faint older younger taller shorter oldest youngest single married divorced retired unemployed vegan vegetarian left right ready busy free alone safe
mexican american canadian french spanish german italian chinese japanese korean indian british english irish russian brazilian portuguese colombian cuban dominican peruvian chilean argentine argentinian venezuelan salvadoran guatemalan honduran ecuadorian bolivian african asian european latino latina hispanic native catholic jewish muslim hindu buddhist protestant mormon atheist aries taurus gemini cancer virgo libra scorpio sagittarius capricorn aquarius pisces weird crazy mean nice kind funny smart tall short big small old young new sober stung bitten sweaty nauseous feverish septic broken stolen flat empty full dirty clean slow fast loud
`);

export const isNeverAName = (word: string): boolean => NEVER_A_NAME.has(fold(word));

/** Lo que a un perro, un coche o un trabajo le dura, aunque se diga con las mismas palabras. */
const LASTING = words(`a an the allergic diabetic asthmatic epileptic deaf blind spayed neutered trained red blue purple big small tall short old young native
mexican american canadian french spanish german italian chinese japanese korean british english`);

/** «my dog is choking», «my car is on fire», «my bank is closed»: pasa ahora, no es un dato que guardar. */
export function isPassing(value: string): boolean {
  const w = fold(value.trim().split(/\s+/)[0] ?? "");
  return !LASTING.has(w) && (NEVER_A_NAME.has(w) || /(?:ing|ed)$/.test(w));
}

/** Tras un nombre viene un verbo: «mi hermano yadiel cumple», «my cousin yadiel lives». */
const AFTER_A_NAME = /^\s+(?:cumple|vive|trabaja|estudia|tiene|es|est[áa]|naci[óo]|mora|trabalha|estuda|tem|[ée]|faz|nasceu|is|was|has|lives|works|turns)(?![\p{L}])/iu;

export interface NamePlace {
  /** El mensaje entero, tal como se escribió. */
  text: string;
  /** Lo que viene justo detrás de la primera palabra. */
  after: string;
  /** «my son is X»: ahí cabe cualquier estado, y también los que acaban en -ing y -ed. */
  afterIs?: boolean;
}

export function looksLikeName(raw: string, place: NamePlace): boolean {
  const first = raw.trim().split(/\s+/)[0] ?? "";
  const w = fold(first);
  // «my daughter is Leo's friend» habla de Leo, no de cómo se llama ella.
  if (!w || NEVER_A_NAME.has(w) || /^['’]s(?!\p{L})/u.test(place.after)) return false;
  if (FIRST_NAMES.has(w)) return true;
  if (place.afterIs && /(?:ing|ed)$/.test(w)) return false;
  // Con todo en mayúsculas («MY SON IS CHOKING»), o cada palabra con la suya, la mayúscula no dice nada.
  const others = place.text.split(/\s+/).slice(1).filter((t) => t !== first && /^\p{L}{2,}/u.test(t));
  const capitals = others.filter((t) => /^\p{Lu}/u.test(t)).length;
  const meansSomething = others.length === 0 || capitals < others.length / 2;
  if (/^\p{Lu}/u.test(first) && meansSomething) return true;
  if (place.afterIs) return false;
  return AFTER_A_NAME.test(place.after) || /^[\s.!]*$/.test(place.after);
}
