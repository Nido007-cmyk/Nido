/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * guideAnswer.ts — la lección de la guía, contada en el chat. El texto es el
 * de la propia lección (los mismos nombres de botones que ve la persona), sin
 * modelo y sin una palabra añadida que pueda quedarse vieja.
 */
import { GUIDE_MODULES, GUIDE_TOPIC_LESSONS, lessonTextKey } from "./guideCatalog";
import type { GuideTopic } from "./guideHelp";

type Translate = (key: string, opts?: Record<string, unknown>) => unknown;

export interface GuideI18n {
  t: Translate;
  exists: (key: string) => boolean;
}

/** Cuántos elementos tiene una lista de la lección (pasos, ejemplos). */
export function countLessonItems(i18n: GuideI18n, key: string): number {
  if (!i18n.exists(key)) return 0;
  const v = i18n.t(key, { returnObjects: true });
  return Array.isArray(v) ? v.length : 0;
}

export function composeGuideAnswer(
  topic: GuideTopic,
  i18n: GuideI18n,
  disabledTools: readonly string[] = [],
): { title: string; text: string } | null {
  const id = GUIDE_TOPIC_LESSONS[topic];
  const base = lessonTextKey(id);
  if (base === null || !i18n.exists(`${base}.what`)) return null;
  const say = (key: string) => String(i18n.t(key));
  const title = say(`${base}.title`);
  const steps = Array.from({ length: countLessonItems(i18n, `${base}.steps`) }, (_, i) => `${i + 1}. ${say(`${base}.steps.${i}`)}`);
  const examples = Array.from({ length: Math.min(2, countLessonItems(i18n, `${base}.examples`)) }, (_, i) => say(`${base}.examples.${i}`));
  const lesson = GUIDE_MODULES.flatMap((m) => m.lessons.map((l) => ({ id: `${m.id}.${l.id}`, tools: l.tools ?? [] }))).find((l) => l.id === id);
  const off = lesson?.tools.some((tool) => disabledTools.includes(tool)) ?? false;
  const parts = [
    `**${title}**`,
    off ? say("guide.toolOff") : "",
    say(`${base}.what`),
    steps.join("\n"),
    steps.length === 0 && examples.length > 0 ? `${say("guide.try")}: ${examples.map((e) => `«${e}»`).join(", ")}` : "",
    i18n.exists(`${base}.tip`) ? `${say("guide.tip")}: ${say(`${base}.tip`)}` : "",
    say("guide.source"),
  ];
  return { title, text: parts.filter((p) => p.trim().length > 0).join("\n\n") };
}
