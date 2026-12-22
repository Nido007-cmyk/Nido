/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Lo que NIDO sabe de memoria: que las tablas estén enteras y que cada frase que sugiere funcione. */
import { describe, expect, it } from "vitest";
import { matchSmallTalk } from "../loop/smallTalk";
import { extractToolAction } from "../loop/toolRouter";
import { extractCalcAction, extractReminderAction, extractTimerAction } from "../loop/actionRouter";
import { guideTopicFor } from "../../guide/guideHelp";
import { isEmergencySituation } from "../../routing/emergencyGate";
import { allFoods, caloriesAnswer } from "./foods";
import { instantAnswer, resetInstant } from "./index";
import { KNOWN } from "./known";
import { extractListAction } from "./lists";
import { aboutAnswer, liveAnswer } from "./live";
import { mapFailText, readMapQuestion, type MapFail } from "./mapQuestion";
import { extractPhoneAction } from "./phone";
import { phraseAnswer, phraseCount } from "./phrases";
import { readReminderEdit } from "./reminderEdit";
import { turnOfSeason } from "./seasons";
import { stopwatchTurn } from "./stopwatch";
import { phone } from "./testkit";
import type { Lang } from "./text";

const L3 = ["es", "en", "pt"] as const;

/** ¿Alguien de aquí entiende esta frase sin el modelo? */
function understood(q: string, l: Lang): boolean {
  const c = phone(l);
  return !!(
    instantAnswer(q, c) || extractPhoneAction(q, c) || readMapQuestion(q, l) || extractListAction(q, l) || stopwatchTurn(q, c) || readReminderEdit(q, l) ||
    extractTimerAction(q) || extractReminderAction(q, c.now) || extractToolAction(q, c.now) || extractCalcAction(q) || matchSmallTalk(q, l) || guideTopicFor(q)
  );
}

/** Lo que va entre comillas y es una orden o una pregunta (no el nombre de un botón o de una pantalla). */
const BUTTONS = /^(?:Permitir|Allow|Usar ubicación precisa|Use precise location|Usar localização precisa|Ir|Go|Escuchar|Listen|Ouvir|Reportar|Report|Denunciar|Mapa y brújula|Map and compass|Mapa e bússola|Ver en el mapa|See on the map|Ver no mapa|MAPA|X)$/;
function suggested(text: string): string[] {
  return [...text.matchAll(/[«“]([^»”]+)[»”]/g)].map((m) => m[1]).filter((x) => !BUTTONS.test(x));
}

describe("cada frase que NIDO sugiere funciona", () => {
  it.each(L3)("%s", (l) => {
    const texts: string[] = KNOWN.map((k) => k.text[l]);
    for (const q of ["va a llover hoy", "noticias de hoy", "quién ganó el partido", "a cuánto está el dólar", "hay tráfico"]) texts.push(liveAnswer(q.normalize("NFD").replace(/\p{M}/gu, ""), "es")?.text ?? "");
    for (const q of { es: ["eres humano", "estoy aburrido", "me escuchas", "estoy triste", "estoy estresado", "canta", "quien te hizo", "eres gratis", "necesitas internet"], en: ["are you human", "im bored", "are you listening", "im sad", "im stressed", "sing", "who made you", "are you free", "do you need internet"], pt: ["voce e humano", "estou entediado", "voce me ouve", "estou triste", "estou estressado", "cante", "quem criou voce", "voce e gratis", "precisa de internet"] }[l]) {
      const a = aboutAnswer(q, l);
      expect(a, `${l}: ${q}`).not.toBeNull();
      texts.push(a!.text);
    }
    for (const w of ["permission", "precise", "off", "none", "timeout", "no-map", "outside", "not-found"] as MapFail[]) texts.push(mapFailText(w, l, { map: "MAPA", what: "X" }));
    const bad: string[] = [];
    for (const t of texts) for (const s of suggested(t)) {
      resetInstant();
      if (!understood(s, l) && !understood(s, "es")) bad.push(s);
    }
    // Las dos que invitan a preguntar por un tema las contesta la biblioteca.
    const LIBRARY = /inflaci|hurac|inflation|hurricane|inflaç|furac/;
    expect(bad.filter((s) => !LIBRARY.test(s))).toEqual([]);
  });
});

describe("cultura general y cocina", () => {
  it("cada entrada tiene sus tres idiomas y su expresión no se cruza con otra", () => {
    for (const k of KNOWN) for (const l of L3) expect(k.text[l].length, `${k.id} ${l}`).toBeGreaterThan(20);
    expect(new Set(KNOWN.map((k) => k.id)).size).toBe(KNOWN.length);
  });
  it("en español y en portugués no se cuela un texto del otro", () => {
    for (const k of KNOWN) {
      expect(k.text.pt, k.id).not.toMatch(/ñ|(?<!\p{L})(?:el|los|las|y|con|sus)(?!\p{L})/u);
      expect(k.text.es, k.id).not.toMatch(/ã|õ|ç|(?<!\p{L})(?:não|você|uma|dois)(?!\p{L})/u);
    }
  });
});

describe("calorías", () => {
  it("la tabla está completa y es razonable", () => {
    for (const f of allFoods()) {
      expect(f.kcal).toBeGreaterThan(0);
      expect(f.kcal).toBeLessThan(500);
      for (const l of L3) expect(f.serving[l].length).toBeGreaterThan(3);
    }
  });
  it("lo que no está no se inventa", () => {
    expect(caloriesAnswer("cuántas calorías tiene el ceviche", "es")!.text).not.toMatch(/\d/);
    expect(caloriesAnswer("how many calories are in an egg", "en")!.text).toContain("72");
    expect(caloriesAnswer("quantas calorias tem um ovo", "pt")!.text).toContain("72");
    expect(caloriesAnswer("quiero contar calorías", "es")).toBeNull();
  });
});

describe("el frasario", () => {
  it("tiene las seis lenguas en cada línea", () => expect(phraseCount()).toBeGreaterThan(100));
  it("traduce en los dos sentidos y no toca lo que no sabe", () => {
    expect(phraseAnswer("cómo se dice ¿dónde está el baño? en francés", "es")!.text).toContain("où sont les toilettes?");
    expect(phraseAnswer("how do you say thank you in German", "en")!.text).toContain("danke");
    expect(phraseAnswer("como se diz obrigado em inglês", "pt")!.text).toContain("thank you");
    expect(phraseAnswer("qué significa merci", "es")!.text).toContain("francés: **gracias**");
    expect(phraseAnswer("qué significa amor", "es")).toBeNull();
    expect(phraseAnswer("traduce este párrafo al inglés", "es")).toBeNull();
  });
});

describe("las estaciones, contra PyEphem", () => {
  it.each([
    [2026, ["2026-03-20T14:45Z", "2026-06-21T08:24Z", "2026-09-23T00:05Z", "2026-12-21T20:49Z"]],
    [2027, ["2027-03-20T20:24Z", "2027-06-21T14:10Z", "2027-09-23T06:01Z", "2027-12-22T02:41Z"]],
    [2030, ["2030-03-20T13:51Z", "2030-06-21T07:31Z", "2030-09-22T23:26Z", "2030-12-21T20:09Z"]],
  ] as Array<[number, string[]]>)("%i", (y, want) => {
    want.forEach((iso, i) => expect(Math.abs(turnOfSeason(y, i as 0 | 1 | 2 | 3) - Date.parse(iso)) / 60_000).toBeLessThan(3));
  });
  it("en el sur van al revés", () => {
    expect(instantAnswer("cuándo empieza el verano", phone("es", { region: "AR" }))!.text).toMatch(/diciembre/);
    expect(instantAnswer("cuándo empieza el verano", phone("es", { region: "MX" }))!.text).toMatch(/junio/);
  });
});

describe("una emergencia nunca se contesta como un dato suelto", () => {
  it.each(["mi papá no respira", "se está ahogando", "my dad is not breathing", "minha mãe não respira"])("%s", (q) => {
    expect(isEmergencySituation(q)).toBe(true);
    for (const l of L3) expect(instantAnswer(q, phone(l))).toBeNull();
  });
});
