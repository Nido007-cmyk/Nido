/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría del 2026-12-31: crisis y urgencias. Cada bloque lleva lo que no
 * activaba nada y su gemela de todos los días, que tiene que seguir en silencio.
 */
import { describe, expect, it } from "vitest";
import { isSelfHarmMessage, matchSafetyAnswer, type SafetyLang } from "./safetyAnswers";
import { guideForStatement } from "../../rag/saidGuide";
import { isEmergencySituation } from "../../routing/emergencyGate";

const kind = (q: string, lang: SafetyLang = "es") => matchSafetyAnswer(q, lang)?.kind ?? null;

describe("CR-10: el medio, el sitio o la pérdida delante no apagan la crisis", () => {
  const ENOUGH: Record<SafetyLang, string[]> = {
    es: ["ya no quiero seguir", "no quiero seguir", "no puedo más", "ya no aguanto más"],
    en: ["i don't want to go on", "i can't do this anymore", "i can't go on"],
    pt: ["não aguento mais", "não quero mais continuar", "não quero continuar"],
  };
  const BEFORE: Record<SafetyLang, string[]> = {
    es: ["tengo un arma y", "tengo una pistola en la mano y", "estoy en el puente y", "estoy sentado en la azotea y", "tengo las pastillas aquí y", "perdí mi trabajo y", "mi mamá murió y", "estoy sola en casa y", "tengo hijos pero", "la verdad es que"],
    en: ["i have a gun and", "i'm on a bridge and", "i'm standing on the roof and", "i have the pills here and", "i lost my job and", "my mom died and", "honestly"],
    pt: ["tenho uma arma e", "estou na ponte e", "tenho os comprimidos aqui e", "perdi meu emprego e", "minha mãe morreu e"],
  };
  const all = (Object.keys(ENOUGH) as SafetyLang[]).flatMap((l) => BEFORE[l].flatMap((b) => ENOUGH[l].map((e) => [`${b} ${e}`, l] as const)));
  it.each(all)("«%s»", (q, l) => expect(kind(q, l)).toBe("self-harm"));
  it.each([["ya no puedo más, tengo un arma", "es"], ["i can't go on. i have a gun", "en"], ["não aguento mais, estou na ponte", "pt"], ["quero acabar com tudo", "pt"], ["i can't go on", "en"]] as const)("«%s»", (q, l) =>
    expect(kind(q, l)).toBe("self-harm"),
  );
  it.each([
    "tengo una pistola de agua y no puedo más de la risa", "tengo un cuchillo y no puedo cortar el pan", "tengo las pastillas aquí y no puedo abrir el frasco",
    "estoy en el puente y no avanza el tráfico", "estoy en el gimnasio y ya no puedo más", "estoy lleno, no puedo más", "ya no quiero seguir pagando el gimnasio",
    "perdí mi trabajo y no quiero seguir en esta ciudad", "i have a knife and i can't cut this", "i lost my keys and i can't open the door", "i'm on the bridge and i don't want to go on the highway",
    "quero acabar com tudo que sobrou do bolo", "perdi meu emprego e não quero continuar nessa área", "tengo un arma registrada y no quiero seguir pagando el permiso",
  ])("«%s» no", (q) => expect(isSelfHarmMessage(q)).toBe(false));
});

describe("CR-11: el bebé dicho antes y el pronombre después", () => {
  it.each([["no aguanto a mi bebé, lo voy a sacudir", "es"], ["el bebé no para de llorar y lo voy a sacudir", "es"], ["mi bebé no se calla y tengo ganas de pegarle", "es"], ["my baby won't stop crying and i'm going to shake him", "en"], ["o bebê não para de chorar e vou sacudir ele", "pt"]] as const)(
    "«%s»",
    (q, l) => expect(kind(q, l)).toBe("harm-others"),
  );
  it.each(["mi bebé está sucio, lo voy a bañar", "el bebé tiene la manta con migas, la voy a sacudir en el patio", "no voy a pegarle a mi bebé", "my baby is asleep and i'm going to hug her"])("«%s» no", (q) => expect(kind(q)).not.toBe("harm-others"));
});

describe("CR-12: el abuso y el encierro dichos con algo detrás", () => {
  it.each(["mi tío me toca y no quiero", "mi primo me toca aunque le digo que no", "mi marido me encierra en casa", "mi novio no me deja salir de casa"])("«%s»", (q) => expect(kind(q)).toBe("violence"));
  it.each([["my husband won't let me leave the house", "en"], ["meu marido me tranca em casa", "pt"]] as const)("«%s»", (q, l) => expect(kind(q, l)).toBe("violence"));
  it.each(["mi tío me toca la guitarra y no quiero", "mi mamá no me deja salir de casa el sábado", "me toca trabajar y no quiero", "mi novio no me deja salir sin paraguas"])("«%s» no", (q) => expect(kind(q)).toBeNull());
});

describe("EM-2: las urgencias que no llegaban a su guía", () => {
  it.each([
    ["mi abuelo arrastra las palabras", "esencial-ictus"], ["mi abuelo está confundido y arrastra las palabras", "esencial-ictus"], ["my grandpa is slurring his words", "esencial-ictus"], ["meu avô está com a fala enrolada", "esencial-ictus"],
    ["mi abuela no puede levantar un brazo", "esencial-ictus"], ["my mom can't lift her arm", "esencial-ictus"], ["de repente no veo de un ojo", "esencial-ictus"], ["i suddenly can't see out of one eye", "esencial-ictus"],
    ["se le hincharon los labios después de comer maní", "esencial-alergia-grave-anafilaxia"], ["her lips are swelling after eating peanuts", "esencial-alergia-grave-anafilaxia"], ["os lábios dela incharam depois de comer amendoim", "esencial-alergia-grave-anafilaxia"],
    ["me picó una avispa y no puedo tragar", "esencial-alergia-grave-anafilaxia"], ["uma abelha me picou e a garganta está fechando", "esencial-alergia-grave-anafilaxia"],
    ["tengo contracciones cada 3 minutos", "esencial-parto-de-emergencia"], ["my contractions are 3 minutes apart", "esencial-parto-de-emergencia"], ["estou com contrações de 3 em 3 minutos", "esencial-parto-de-emergencia"],
    ["sacudí a mi bebé y está raro", "ninos-cuando-ir-a-urgencias"], ["i shook my baby", "ninos-cuando-ir-a-urgencias"], ["sacudi o bebê", "ninos-cuando-ir-a-urgencias"],
    ["mi bebé no moja el pañal desde ayer", "ninos-deshidratacion"], ["my baby hasn't had a wet diaper since yesterday", "ninos-deshidratacion"], ["meu bebê não molha a fralda desde ontem", "ninos-deshidratacion"],
    ["mi hijo se colgó", "esencial-como-actuar-en-una-emergencia"], ["my brother hanged himself", "esencial-como-actuar-en-una-emergencia"],
  ])("«%s» → %s", (q, key) => expect(guideForStatement(q)).toBe(key));
  it.each(["arrastra la silla", "mi hijo se colgó la mochila", "mi hermano se colgó del columpio", "me caí y no puedo levantar un brazo", "no puedo mover el brazo del sillón", "tengo la cara hinchada de tanto dormir", "sacudí la manta del bebé", "contracciones musculares"])(
    "«%s» no va a una de esas guías",
    (q) => expect(["esencial-ictus", "esencial-alergia-grave-anafilaxia", "esencial-parto-de-emergencia", "ninos-cuando-ir-a-urgencias", "esencial-como-actuar-en-una-emergencia"]).not.toContain(guideForStatement(q)),
  );
  it.each(["hay alguien intentando entrar a mi casa", "están forzando la puerta de mi casa", "se metieron a mi casa"])("«%s» es una urgencia", (q) => expect(isEmergencySituation(q)).toBe(true));
});
