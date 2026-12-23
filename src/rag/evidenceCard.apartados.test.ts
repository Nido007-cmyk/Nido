// El pasaje de la tarjeta de fuente se lee seguido: apartados y viñetas no quedan pegados al texto.
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { buildEvidenceCard } from "./evidenceCard";
import type { RetrievedChunk } from "./retrieve";

const chunk = (title: string, body: string) => ({ chunkId: "x", title, body, source: "", score: 1 }) as unknown as RetrievedChunk;

describe("el pasaje de la fuente principal", () => {
  it("un apartado lleva dos puntos, no se pega a su texto", () => {
    const card = buildEvidenceCard(
      [chunk("Burns", "Rinse for 15 minutes and get help.\n\nSmall burns\nAfter cooling, a minor burn can be treated with aloe vera.\n\nImportant\nBased on Red Cross guidelines.")],
      "how do i treat a burn",
    )!;
    expect(card.excerpt).toBe(
      "Rinse for 15 minutes and get help. Small burns: After cooling, a minor burn can be treated with aloe vera. Important: Based on Red Cross guidelines.",
    );
    expect(card.excerpt).toContain(card.highlight);
  });

  it("las viñetas sin punto final se separan, y no se ven sus guiones", () => {
    const card = buildEvidenceCard([chunk("Mochila", "Qué llevar\n- agua\n- linterna\n- pilas")], "qué llevo en la mochila")!;
    expect(card.excerpt).toBe("Qué llevar: agua; linterna; pilas");
    expect(buildEvidenceCard([chunk("Mochila", "Qué llevar\n- agua\n- linterna de mano")], "linterna")!.highlight).toBe("linterna de mano");
  });

  it("en un documento Markdown no se ven las almohadillas", () => {
    const card = buildEvidenceCard([chunk("garden-notes", "# Garden notes\n\n## Watering\nThe lemon tree gets 12 liters every Tuesday.\n\n## Fertilizer\n- March: 40 grams\n- June: compost")], "how much water does the lemon tree get")!;
    expect(card.excerpt).toBe("Garden notes: Watering: The lemon tree gets 12 liters every Tuesday. Fertilizer: March: 40 grams; June: compost");
    expect(card.highlight).toBe("The lemon tree gets 12 liters every Tuesday.");
  });

  // En la tablet emulada la guía de atragantamiento empezaba dos veces: en la
  // tarjeta y en la respuesta. Los pasos quedaban fuera de la vista (2026-12-23).
  it("si la respuesta es la guía tal como está escrita, no se repite encima", () => {
    const body = "Si no puede hablar, es grave.\n\nAtragantamiento leve\n- Anímala a seguir tosiendo.\n- No le des golpes ni agua.";
    const q = "se atraganta";
    const shown = `Guía «Atragantamiento» de NIDO Esencial, tal como está escrita (sin modelo):\n\n${body}`;
    expect(buildEvidenceCard([chunk("Atragantamiento", body)], q, 0, { servedText: shown })).toBeNull();
    const told = "Anímala a toser y no le des agua [1].";
    expect(buildEvidenceCard([chunk("Atragantamiento", body)], q, 0, { servedText: told })?.title).toBe("Atragantamiento");
  });

  it("en todas las guías que van dentro de la app, la frase en negrita está en el pasaje", () => {
    for (const id of ["nido-esencial", "nido-ninos", "nido-hogar", "nido-crisis"]) {
      const db = new DatabaseSync(`assets/bundled-packs/${id}.sqlite`, { readOnly: true });
      const rows = db.prepare("SELECT title, body FROM chunks").all() as Array<{ title: string; body: string }>;
      db.close();
      expect(rows.length).toBeGreaterThan(20);
      for (const r of rows) {
        const card = buildEvidenceCard([chunk(r.title, r.body)], r.title);
        if (!card) continue;
        expect(buildEvidenceCard([chunk(r.title, r.body)], r.title, 0, { servedText: `${r.title}\n\n${r.body}\n\nFuentes` }), r.title).toBeNull();
        expect(card.excerpt).toContain(card.highlight);
        expect(card.excerpt).not.toMatch(/\n|: :|(?:^|[.:;] )[-*•] /);
      }
    }
  });
});
