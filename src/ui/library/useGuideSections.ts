/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Las guías de los paquetes instalados, por colección. La usan la pestaña
 * «Guías» de la Biblioteca y el lector: los dos enseñan las mismas. Solo lee
 * los paquetes; nunca carga el modelo.
 */
import { useEffect, useState } from "react";
import { isCatalogPack, knowledgePacks, listPackGuides, type PackGuideEntry } from "../../rag/packs";

export interface GuideSection {
  packId: string;
  label: string;
  guides: PackGuideEntry[];
}

/** Una guía, o la colección entera si no se dice cuál. */
export interface GuideTarget {
  packId: string;
  guideId?: number;
}

/** `sections` es null mientras carga. Un fallo de la carga no es lo mismo que no tener guías. */
export function useGuideSections(catalogOnly = false): { sections: GuideSection[] | null; failed: boolean } {
  const [sections, setSections] = useState<GuideSection[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const packs = (await knowledgePacks()).filter((p) => !catalogOnly || isCatalogPack(p.id));
        const found: GuideSection[] = [];
        for (const pack of packs) {
          const guides = await listPackGuides(pack.id).catch(() => [] as PackGuideEntry[]);
          if (guides.length > 0) found.push({ packId: pack.id, label: pack.label, guides });
        }
        if (!cancelled) setSections(found);
      } catch (e) {
        console.warn("[library] guides:", e instanceof Error ? e.message : e);
        if (!cancelled) {
          setFailed(true);
          setSections([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalogOnly]);
  return { sections, failed };
}

/**
 * Las guías en el idioma de la app, juntas por tema, y aparte las de cada otro
 * idioma. Un pack trae la misma guía en tres idiomas, y salían las 58 en inglés
 * antes que ninguna en español (tablet emulada, 2026-12-21). Si no hay ninguna
 * en este idioma, se enseñan todas.
 */
export function byLanguage(
  guides: readonly PackGuideEntry[],
  lang: string,
): { mine: PackGuideEntry[]; others: Array<[string, PackGuideEntry[]]> } {
  const together = (list: readonly PackGuideEntry[]) => {
    const order = [...new Set(list.map((g) => g.category))];
    return order.flatMap((c) => list.filter((g) => g.category === c));
  };
  const own = guides.filter((g) => !g.lang || g.lang === lang);
  if (own.length === 0) return { mine: together(guides), others: [] };
  const rest = guides.filter((g) => g.lang && g.lang !== lang);
  const codes = [...new Set(rest.map((g) => g.lang))];
  return { mine: together(own), others: codes.map((c) => [c, together(rest.filter((g) => g.lang === c))]) };
}
