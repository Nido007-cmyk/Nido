/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La palabra sola: «infarto», «heat stroke», «engasgo». Quien la escribe así
 * suele tenerlo delante, y contestaba la enciclopedia con la definición; la guía
 * con lo que hay que hacer quedaba nombrada al final (tablet emulada, 2026-12-23).
 *
 * Aquí la palabra abre su guía, sin buscar. «¿Qué es un infarto?» sigue siendo de
 * la enciclopedia. Solo están las que no significan otra cosa: «corte» también es
 * un juzgado y «picada», una botana.
 */
import { foldText } from "./packFacts";

const WORDS: Readonly<Record<string, string>> = {
  "esencial-rcp-adultos": "rcp|cpr|reanimacion|reanimacion cardiopulmonar|resuscitation|reanimacao|paro cardiaco|paro cardiorrespiratorio|parada cardiaca|parada cardiorrespiratoria|cardiac arrest|masaje cardiaco|massagem cardiaca|chest compressions",
  "esencial-rcp-ninos-y-bebes": "rcp (?:en |a |em |para )?(?:un |una |um |uma )?(?:bebes?|ninos?|ninas?|recien nacidos?|criancas?)|rcp infantil|(?:baby|infant|child) cpr|cpr (?:for |on )?(?:a |an )?(?:baby|babies|infants?|child|children)",
  "esencial-desfibrilador-dea": "desfibrilador|dea|defibrillator|aed",
  "esencial-atragantamiento": "atragantamiento|atragantad[oa]|atragantarse|asfixia|choking|suffocation|engasgo|engasgad[oa]|engasgar|(?:maniobra de |manobra de )?heimlich(?: maneuver)?",
  "esencial-hemorragias-graves": "hemorragias?(?: graves?)?|sangrado|sangrado fuerte|sangramiento|desangrado|torniquete|(?:severe |heavy )?bleeding|hemorrhage|tourniquet|sangramento",
  "esencial-heridas-y-cortes": "heridas?|herida abierta|cortadas?|cortaduras?|raspon(?:es)?|wounds?|open wound|scrapes?|feridas?|arranh(?:ao|oes)|machucado",
  "esencial-quemaduras": "quemaduras?|quemad[oa]|burns?|scalds?|queimaduras?|queimad[oa]",
  "esencial-fracturas-y-esguinces": "fracturas?|hueso roto|brazo roto|pierna rota|esguinces?|torceduras?|luxacion|tobillo torcido|fractures?|broken (?:bone|arm|leg|wrist|ankle|finger)|sprains?|sprained ankle|dislocation|fraturas?|osso quebrado|braco quebrado|perna quebrada|entorses?|luxacao|tornozelo torcido",
  "esencial-golpe-en-la-cabeza-y-columna": "golpe en la cabeza|traumatismo (?:craneal|craneoencefalico|craniano)|conmocion(?: cerebral)?|lesion de columna|head (?:injury|trauma)|concussion|spinal injury|(?:batida|pancada) na cabeca|concussao(?: cerebral)?",
  "esencial-shock-y-desmayos": "desmayos?|desmayad[oa]|posicion lateral de seguridad|posicion de recuperacion|fainting|fainted|passed out|recovery position|desmaios?|desmaiad[oa]|posicao lateral de seguranca",
  "esencial-como-actuar-en-una-emergencia": "primeros auxilios|first aid|primeiros socorros|incons?ciente|unconscious|unresponsive|not responding|no responde|desacordad[oa]|nao responde",
  "esencial-alergia-grave-anafilaxia": "anafilaxia|(?:shock|choque) anafilactico|choque anafilatico|reaccion alergica|alergia grave|anaphyla(?:xis|ctic shock)|allergic reaction|severe allergy|reacao alergica",
  "esencial-asma-y-dificultad-para-respirar": "asma|(?:ataque|crisis|crise) de asma|dificultad para respirar|falta de aire|asthma(?: attack)?|shortness of breath|(?:difficulty|trouble) breathing|falta de ar|dificuldade para respirar",
  "esencial-dolor-de-pecho-infarto": "infartos?|infarto (?:al|de) miocardio|ataque (?:cardiaco|al corazon|do coracao)|dolor (?:de|en el) pecho|heart attack|chest pain|myocardial infarction|enfarte|dor no peito",
  "esencial-ictus": "ictus|derrame(?: cerebral)?|embolia(?: cerebral)?|infarto cerebral|accidente cerebrovascular|acv|apoplejia|stroke|avc|acidente vascular cerebral",
  "esencial-convulsiones": "convulsion(?:es)?|convulsions?|seizures?|epileptic (?:fit|seizure)|ataque (?:epileptico|epiletico|de epilepsia)|cris(?:is|e) (?:epileptica|epiletica|convulsiva)|convuls(?:ao|oes)",
  "esencial-bajada-de-azucar-diabetes": "hipogl[iu]cemia|hypoglycemia|baj(?:ada|a|on) de azucar|azucar baja|low blood sugar|baixa de acucar|acucar baixo",
  "esencial-golpe-de-calor": "golpe de calor|insolacion|agotamiento por calor|heat ?stroke|heat exhaustion|sunstroke|insolacao|intermacao|exaustao pelo calor",
  "esencial-hipotermia-y-congelacion": "hipotermia|hypothermia|frostbite",
  "esencial-ahogamiento": "ahogamiento|ahogad[oa]|ahogandose|drowning|drowned|afogamento|afogad[oa]",
  "esencial-intoxicaciones-y-monoxido": "intoxicacion(?: por monoxido(?: de carbono)?)?|envenenamiento|envenenad[oa]|monoxido(?: de carbono)?|poisoning|carbon monoxide(?: poisoning)?|intoxicacao|envenenamento|envenenad[oa]",
  "esencial-mordeduras-y-picaduras": "mordeduras?|picaduras?|(?:mordedura|mordida) de (?:perro|gato|serpiente|vibora|cachorro|cobra)|(?:picadura|picada) de (?:serpiente|vibora|alacran|escorpion|escorpiao|abeja|abelha|avispa|vespa|arana|aranha|medusa|cobra|agua viva)|(?:snake|dog|cat|spider|insect|animal|tick) ?bites?|(?:bee|wasp|scorpion|jellyfish|insect) stings?",
  "esencial-nariz-ojos-dientes-oidos": "sangr(?:ado|e) (?:de|en la|por la) nariz|hemorragia nasal|epistaxis|nose ?bleeds?|bloody nose|sangramento (?:nasal|no nariz)|nariz sangrando|diente roto|knocked out tooth|dente quebrado",
  "esencial-fiebre": "fiebre(?: alta)?|calentura|temperatura alta|(?:high )?fever|high temperature|febre(?: alta)?",
  "esencial-diarrea-vomitos-y-suero-oral": "diarrea|vomitos?|suero (?:oral|casero)|deshidratacion|diarrh?o?ea|vomiting|oral rehydration(?: solution)?|dehydration|diarreia|soro (?:oral|caseiro)|desidratacao",
  "esencial-parto-de-emergencia": "parto(?: de emergencia)?|dar a luz|trabajo de parto|trabalho de parto|childbirth|giving birth|emergency (?:childbirth|birth)",
  "esencial-terremoto": "terremotos?|sismos?|temblor(?:es)?|earthquakes?",
  "esencial-tsunami": "tsunamis?|maremotos?",
  "esencial-inundaciones": "inundacion(?:es)?|floods?|flooding|enchentes?|inundac(?:ao|oes)|alagamentos?",
  "esencial-huracanes": "huracan(?:es)?|ciclon(?:es?)?|hurricanes?|cyclones?|furac(?:ao|oes)",
  "esencial-tornados": "tornados?|tornadoes",
  "esencial-rayos": "tormentas? electricas?|thunderstorms?|lightning|tempestades? eletricas?",
  "esencial-incendio-casa": "incendio(?: en casa)?|house fire|fire at home|incendio em casa|fogo em casa",
  "esencial-incendio-forestal": "incendios? (?:forestal(?:es)?|florestal|florestais)|wild ?fires?|forest fires?",
  "esencial-erupcion-volcanica": "erupcion(?: volcanica)?|volcanic eruption|erupcao(?: vulcanica)?",
  "esencial-calor-y-frio-extremos": "olas? de calor|heat ?waves?|ondas? de calor",
  "esencial-deslizamientos-y-avalanchas": "deslizamiento(?: de tierra)?|deslave|derrumbe|avalanchas?|landslides?|mudslides?|avalanches?|deslizamento(?: de terra)?",
  "esencial-apagon": "apagon|corte de luz|se fue la luz|power (?:outage|cut)|blackout|apagao|queda de energia|falta de luz",
  "esencial-accidente-de-trafico": "accidente de (?:trafico|transito|coche|carro|auto)|choque de (?:autos|carros|coches)|(?:car|traffic|road) (?:accident|crash)|acidente de (?:transito|carro)|batida de carro",
  "esencial-signos-de-alarma": "signos de alarma|senales de alarma|warning signs|sinais de alarme",
};

const RULES = Object.entries(WORDS).map(([key, said]) => [key, new RegExp(`^(?:${said})$`)] as const);
const AROUND = /^(?:(?:un|una|unos|unas|el|la|los|las|a|an|the|um|uma|o|os|as|ayuda|help|ajuda|socorro|auxilio|urgente|emergencia|emergency|por|con|with|com|de|for) )+|(?: (?:ayuda|help|ajuda|socorro|auxilio|urgente|emergencia|emergency|por favor|please|ahora|now|agora))+$/g;

/** La guía de una palabra dicha sola, o null si no es de estas o dice algo más. */
export function guideForWord(text: string): string | null {
  const said = foldText((text ?? "").slice(0, 81)).trim();
  if (!said || said.length > 60) return null;
  const alone = said.replace(AROUND, "").trim();
  return RULES.find(([, re]) => re.test(said) || re.test(alone))?.[0] ?? null;
}
