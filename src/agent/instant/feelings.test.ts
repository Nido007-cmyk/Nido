/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Tengo hambre» esperaba al modelo casi tres minutos para que lo repitiera
 * (tablet emulada, 2026-12-23). Lo que se dice al pasar lo contesta NIDO, y lo
 * que cada respuesta promete tiene que existir.
 */
process.env.TZ = "America/Phoenix";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { extractReminderAction } from "../loop/actionRouter";
import { instantAnswer, resetInstant } from "./index";
import { nodeOffset } from "./testkit";
import type { Lang } from "./text";

const NOW = new Date("2026-12-22T13:10:00Z");
const ask = (q: string, uiLang: Lang) => instantAnswer(q, { now: NOW, uiLang, region: "MX", zone: "America/Phoenix", offset: nodeOffset, random: () => 0.42 });

beforeEach(() => resetInstant());

const SAID: Array<[string, Lang, string[]]> = [
  ["about:hungry", "es", ["tengo hambre", "Ya me dio hambre", "me muero de hambre", "qué hago de comer hoy", "¿qué ceno?"]],
  ["about:hungry", "en", ["I'm hungry", "i'm starving", "what should I cook tonight?", "what can I make for dinner"]],
  ["about:hungry", "pt", ["estou com fome", "tô com muita fome", "o que faço para jantar?"]],
  ["about:thirsty", "es", ["tengo sed", "tengo mucha sed"]],
  ["about:thirsty", "en", ["i'm thirsty", "I am so thirsty"]],
  ["about:thirsty", "pt", ["estou com sede"]],
  ["about:tired", "es", ["estoy cansado", "tengo mucho sueño", "estoy muy agotada", "me dio sueño"]],
  ["about:tired", "en", ["i'm tired", "I'm so sleepy", "i am exhausted"]],
  ["about:tired", "pt", ["estou cansada", "tô com sono", "estou exausto"]],
  ["about:cold", "es", ["tengo frío", "qué frío", "hace mucho frío", "tengo mucho frío"]],
  ["about:cold", "en", ["i'm cold", "I'm freezing", "it's so cold"]],
  ["about:cold", "pt", ["estou com frio", "que frio", "tô com muito frio"]],
  ["about:hot", "es", ["tengo calor", "qué calor hace", "hace mucho calor"]],
  ["about:hot", "en", ["i'm hot", "it's too hot"]],
  ["about:hot", "pt", ["estou com calor", "que calor"]],
];

describe("lo que se dice al pasar", () => {
  it.each(SAID.flatMap(([kind, l, qs]) => qs.map((q) => [q, kind, l] as const)))("«%s» → %s", (q, kind, l) => {
    expect(ask(q, l)?.kind).toBe(kind);
  });

  it.each([
    ["tengo hambre desde hace tres días y no tengo dinero", "es"], ["mi bebé tiene frío", "es"], ["tengo frío y fiebre", "es"], ["qué puedo comer si tengo diarrea", "es"], ["qué puedo comer", "es"], ["estoy cansado de vivir", "es"], ["tengo sueño y me duele el pecho", "es"],
    ["i'm hungry and dizzy", "en"], ["my baby is cold", "en"], ["i'm tired of living", "en"], ["i'm cold and confused", "en"], ["what can i eat with diarrhea", "en"],
    ["estou cansado de viver", "pt"], ["meu bebê está com frio", "pt"], ["estou com frio e tremendo muito", "pt"],
  ] as Array<[string, Lang]>)("«%s» no es eso", (q, l) => {
    expect(ask(q, l)?.kind ?? "").not.toMatch(/^about:(?:hungry|thirsty|tired|cold|hot)$/);
  });
});

describe("lo que esas respuestas ofrecen existe", () => {
  it.each([
    ["Hipotermia", "es/19-hipotermia-y-congelacion"], ["Hypothermia", "en/19-hypothermia-and-frostbite"], ["Hipotermia", "pt/19-hipotermia-e-congelamento"],
    ["Golpe de calor", "es/18-golpe-de-calor"], ["Heat stroke", "en/18-heat-stroke"], ["Insolação", "pt/18-insolacao"],
  ])("«%s» es el título de una guía (%s)", (words, file) => {
    expect(readFileSync(`knowledge-packs/nido-esencial/${file}.md`, "utf8")).toMatch(new RegExp(`^title: ${words}\\b`, "m"));
  });

  it.each([["cuánto dura el pollo en el refrigerador", "es"], ["cuánto dura el arroz cocido", "es"], ["how long does chicken last in the fridge", "en"], ["how long does cooked rice last", "en"], ["quanto dura o frango na geladeira", "pt"], ["quanto dura o arroz cozido", "pt"]] as Array<[string, Lang]>)("«%s» la contesta NIDO", (q, l) => {
    expect(ask(q, l)).not.toBeNull();
  });

  it.each(["despiértame en 20 minutos", "wake me up in 20 minutes", "me acorde em 20 minutos"])("«%s» crea el aviso", (q) => {
    expect(extractReminderAction(q, NOW)?.dueAt).toBe("2026-12-22T13:30:00.000Z");
  });
});
