/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { readFileSync } from "node:fs";
import i18next from "i18next";
import { beforeAll, describe, expect, it } from "vitest";
import { countLessonItems, composeGuideAnswer } from "./guideAnswer";
import { GUIDE_TOPIC_LESSONS, allLessonIds, lessonTextKey, topicsOfLesson } from "./guideCatalog";
import { rankLessons, type GuideLessonText, type GuideTopic } from "./guideHelp";

const LANGS = ["es", "en", "pt"] as const;
beforeAll(async () => {
  await i18next.init({
    resources: Object.fromEntries(LANGS.map((l) => [l, { translation: JSON.parse(readFileSync(`src/i18n/locales/${l}.json`, "utf8")) }])),
    lng: "es",
    interpolation: { escapeValue: false },
  });
});
const at = (lang: string) => {
  const t = i18next.getFixedT(lang);
  return { t: t as never, exists: (k: string) => i18next.exists(k, { lng: lang }) };
};
const texts = (lang: string): GuideLessonText[] =>
  allLessonIds().map((id) => {
    const i18n = at(lang);
    const t = i18next.getFixedT(lang);
    const base = lessonTextKey(id)!;
    const list = (k: string) => Array.from({ length: countLessonItems(i18n, `${base}.${k}`) }, (_, i) => t(`${base}.${k}.${i}`));
    return { id, title: t(`${base}.title`), body: [t(`${base}.what`), ...list("steps"), ...list("examples")].join(" ") };
  });

describe("la lección contada en el chat", () => {
  const topics = Object.keys(GUIDE_TOPIC_LESSONS) as GuideTopic[];
  it.each(LANGS)("todos los temas tienen lección, texto y ningún nombre sin resolver (%s)", (lang) => {
    for (const topic of topics) {
      const a = composeGuideAnswer(topic, at(lang));
      expect(a, topic).not.toBeNull();
      expect(a!.text, topic).not.toMatch(/\$t\(|\{\{|guide\.modules|undefined/);
      expect(a!.text.length, topic).toBeGreaterThan(80);
    }
  });
  it("si la función está apagada, lo dice antes de prometerla", () => {
    const on = composeGuideAnswer("reminders", at("es"))!.text;
    const off = composeGuideAnswer("reminders", at("es"), ["create_reminder"])!.text;
    expect(on).not.toContain("está desactivada");
    expect(off).toContain("está desactivada");
  });
});

/** Lo que la gente escribe en un buscador: sin forma, con erratas, en su idioma. */
const SEARCHES: ReadonlyArray<readonly [(typeof LANGS)[number], string, string]> = [
  ["es", "cambiar de telefono", "privacy.backup"],
  ["es", "letra mas grande", "personalize.appearance"],
  ["es", "mpaas", "knowledge.maps"],
  ["es", "manos libres", "connect.voice"],
  ["es", "huella", "privacy.hardware"],
  ["es", "esta muy lento", "personalize.problems"],
  ["es", "pastilla", "organize.reminders"],
  ["es", "como mando mensajes a mi familia", "connect.p2p"],
  ["es", "resumen diario", "organize.scheduledTasks"],
  ["es", "recordatoiro", "organize.reminders"],
  ["en", "change phones", "privacy.backup"],
  ["en", "bigger text", "personalize.appearance"],
  ["en", "dark mode", "personalize.appearance"],
  ["en", "talk instead of typing", "connect.voice"],
  ["en", "scan a receipt", "knowledge.scanned"],
  ["en", "delete everything", "privacy.erase"],
  ["en", "route to hospital", "knowledge.maps"],
  ["pt", "trocar de celular", "privacy.backup"],
  ["pt", "letra maior", "personalize.appearance"],
  ["pt", "lembrete de remedio", "organize.reminders"],
  ["pt", "ligar para alguem", "organize.contacts"],
];

describe("el buscador de la guía", () => {
  it.each(SEARCHES)("%s · «%s» → %s", (lang, query, id) => {
    expect(rankLessons(query, texts(lang), topicsOfLesson).slice(0, 2)).toContain(id);
  });
  it("lo que no está, no está", () => {
    expect(rankLessons("xyzzyq", texts("es"), topicsOfLesson)).toEqual([]);
    expect(rankLessons("como", texts("es"), topicsOfLesson)).toEqual([]);
  });
});
