/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * guideDecisiones.test.ts — L-1 del lote de la casa
 * (S-4, la reconstrucción de la guía): un caso por
 * decisión del censo `DECISIONES-GUIA-MOVIL.md`,
 * cobrado contra el árbol vivo. El censo se escribió
 * contra la 0.1.112 (25 lecciones, 39 pasos); el acto
 * 0 de esta partida lo re-cobró contra la guía
 * publicada (31 lecciones, 70 pasos, 47 ejemplos por
 * idioma) y encontró parte de las decisiones ya
 * enseñadas por versiones posteriores (la lección de
 * borrado de la 0.1.117 cobra las decisiones 1 a 3; la
 * de pánico, la 17; los ejemplos con ruta de p2p, las
 * 8, 9 y la revisión de la 12). Estos casos fijan lo
 * enseñado donde vive hoy y lo que esta partida añade:
 * los pasos de save_person (4), de la letra honesta
 * del SMS (5) y de analyze_table (7), la letra de
 * aprobar y rechazar tareas (13 y 14), el paso de los
 * mensajes que desaparecen (15) y la lección de
 * compartir un pack (16). La decisión 10 queda
 * cobrada como divergencia asentada: la vía del
 * código SÍ se enseña por ejemplo en el árbol vivo,
 * contra la letra del censo, por decisión de las
 * versiones que la publicaron. El caso 18 es L-5 (el
 * espejo de R-2): la lección de apariencia ya enseña
 * a cambiar el idioma de la app, y L-5 cierra dentro
 * de esta partida con +0, como el lote previó.
 */
import { describe, it, expect } from "vitest";
import { GUIDE_MODULES } from "./guideCatalog";
import es from "../i18n/locales/es.json";
import en from "../i18n/locales/en.json";
import pt from "../i18n/locales/pt.json";

interface LessonLetter {
  steps?: string[];
  examples?: string[];
  tip?: string;
  what?: string;
}
interface ModuleLetter {
  id: string;
  lessons: (LessonLetter & { id: string })[];
}

const LOCALES = { es, en, pt } as const;
type Lang = keyof typeof LOCALES;

function letter(lang: Lang, moduleId: string, lessonId: string): LessonLetter {
  const modules = (LOCALES[lang].guide.modules as ModuleLetter[]) ?? [];
  const mod = modules.find((m) => m.id === moduleId);
  const lesson = mod?.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`sin letra de guía: ${lang} ${moduleId}.${lessonId}`);
  return lesson;
}

function spec(moduleId: string, lessonId: string) {
  const mod = GUIDE_MODULES.find((m) => m.id === moduleId);
  const lesson = mod?.lessons.find((l) => l.id === lessonId);
  if (!lesson) throw new Error(`sin espec: ${moduleId}.${lessonId}`);
  return lesson;
}

function everySpec() {
  return GUIDE_MODULES.flatMap((m) => m.lessons.map((l) => ({ module: m.id, ...l })));
}

describe("S-4 · las decisiones 1 a 3: borrar, enseñado en la lección de borrado", () => {
  it("decisión 1 · delete_note: la lección cleanup lo declara y su ejemplo enruta a noteDelete", () => {
    const s = spec("organize", "cleanup");
    expect(s.tools).toContain("delete_note");
    expect(s.routes).toContain("tool:noteDelete");
  });

  it("decisión 2 · delete_reminder: declarado, con su ejemplo enrutado", () => {
    const s = spec("organize", "cleanup");
    expect(s.tools).toContain("delete_reminder");
    expect(s.routes).toContain("tool:reminderDelete");
  });

  it("decisión 3 · delete_memory: declarado, con su ejemplo enrutado", () => {
    const s = spec("organize", "cleanup");
    expect(s.tools).toContain("delete_memory");
    expect(s.routes).toContain("tool:memoryForget");
  });
});

describe("S-4 · las decisiones que esta partida añade", () => {
  it("decisión 4 · save_person: la lección de memoria lo declara y gana su paso en los tres idiomas", () => {
    const s = spec("organize", "memory");
    expect(s.tools).toContain("save_person");
    for (const lang of ["es", "en", "pt"] as Lang[]) {
      expect((letter(lang, "organize", "memory").steps ?? []).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("decisión 5 · send_sms: declarado y con su paso de letra honesta en contactos", () => {
    const s = spec("organize", "contacts");
    expect(s.tools).toContain("send_sms");
    for (const lang of ["es", "en", "pt"] as Lang[]) {
      expect((letter(lang, "organize", "contacts").steps ?? []).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("decisión 7 · analyze_table: declarado en enlaces y archivos, con su paso", () => {
    const s = spec("knowledge", "linksFiles");
    expect(s.tools).toContain("analyze_table");
    for (const lang of ["es", "en", "pt"] as Lang[]) {
      expect((letter(lang, "knowledge", "linksFiles").steps ?? []).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("decisión 13 · nido_approve_task: declarado en p2p, enseñado dentro del paso de tareas", () => {
    expect(spec("connect", "p2p").tools).toContain("nido_approve_task");
  });

  it("decisión 14 · nido_reject_task: declarado en p2p, en el mismo paso", () => {
    expect(spec("connect", "p2p").tools).toContain("nido_reject_task");
  });

  it("decisión 15 · mensajes que desaparecen: p2p gana el paso del temporizador en los tres idiomas", () => {
    const marks: Record<Lang, string> = {
      es: "desaparecen",
      en: "disappear",
      pt: "desaparecem",
    };
    for (const lang of ["es", "en", "pt"] as Lang[]) {
      const steps = letter(lang, "connect", "p2p").steps ?? [];
      expect(steps.length).toBeGreaterThanOrEqual(6);
      expect(steps.join(" ")).toContain(marks[lang]);
    }
  });

  it("decisión 16 · compartir un pack: lección nueva en Conectar, con sus pasos y sin herramientas", () => {
    const s = spec("connect", "packShare");
    expect(s.tools).toBeUndefined();
    for (const lang of ["es", "en", "pt"] as Lang[]) {
      expect((letter(lang, "connect", "packShare").steps ?? []).length).toBe(3);
    }
  });
});

describe("S-4 · las vías de p2p ya enseñadas y las ausencias causadas", () => {
  it("decisión 8 · nido_send_message: declarado, con su ejemplo enrutado", () => {
    const s = spec("connect", "p2p");
    expect(s.tools).toContain("nido_send_message");
    expect(s.routes).toContain("tool:nidoSend");
  });

  it("decisión 9 · nido_read_inbox: declarado, con su ejemplo enrutado", () => {
    const s = spec("connect", "p2p");
    expect(s.tools).toContain("nido_read_inbox");
    expect(s.routes).toContain("tool:nidoInbox");
  });

  it("decisión 12 · nido_review_tasks: declarado, con su ejemplo enrutado", () => {
    const s = spec("connect", "p2p");
    expect(s.tools).toContain("nido_review_tasks");
    expect(s.routes).toContain("tool:nidoTasks");
  });

  it("decisión 10 · nido_my_code: la vía SÍ se enseña por ejemplo en el árbol vivo (divergencia asentada del censo)", () => {
    const s = spec("connect", "p2p");
    expect(s.tools).toContain("nido_my_code");
    expect(s.routes).toContain("tool:nidoCode");
  });

  it("decisión 6 · use_skill no se enseña: ninguna lección lo declara (interna)", () => {
    for (const l of everySpec()) {
      expect(l.tools ?? []).not.toContain("use_skill");
    }
  });

  it("decisión 11 · nido_pair no se enseña: ninguna lección lo declara (seguridad sin contexto)", () => {
    for (const l of everySpec()) {
      expect(l.tools ?? []).not.toContain("nido_pair");
    }
  });

  it("decisión 17 · el botón de pánico tiene su lección, con la letra de seguridad", () => {
    const s = spec("privacy", "panic");
    expect(s.id).toBe("panic");
    for (const lang of ["es", "en", "pt"] as Lang[]) {
      expect((letter(lang, "privacy", "panic").steps ?? []).length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("L-5 · el espejo de R-2, ya cubierto en el árbol vivo", () => {
  it("la lección de apariencia enseña a cambiar el idioma de la app en los tres idiomas", () => {
    for (const lang of ["es", "en", "pt"] as Lang[]) {
      const steps = letter(lang, "personalize", "appearance").steps ?? [];
      expect(steps.join(" ")).toContain("modelSetupScreen.sections.language");
    }
  });
});
