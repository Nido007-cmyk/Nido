/**
 * MIT License
 * Copyright (c) 2026 BOAR contributors (original idea, Comparison.kt)
 * Copyright (c) 2026 NIDO contributors (modifications)
 * See LICENSE file for details.
 */

/**
 * «¿Qué diferencia hay entre un alacrán y una araña?»: los dos lados tienen que
 * llegar al modelo. La búsqueda suma palabras, y a menudo traía tres trozos de
 * uno y ninguno del otro; el modelo rellenaba el que faltaba de memoria.
 *
 * Adaptado de BOAR (MIT). Allí se reparten los trozos encontrados; aquí, además,
 * cada lado se busca por su nombre en la enciclopedia de la app.
 */
import type { RetrievedChunk } from "./retrieve.types";

const ART = "(?:(?:el|la|los|las|un|una|unos|unas|the|an?|o|os|as|uma?|uns|umas) )?";
/** Un nombre, no una frase: cinco palabras como mucho. */
const SIDE = `${ART}((?:[^\\s,;:?!.]+ ){0,4}?[^\\s,;:?!.]+)`;
const END = "(?=\\s*(?:[,;:?!.]|$))";
const re = (s: string) => new RegExp(s.replace(/ /g, "\\s+").replace(/S1|S2/g, SIDE) + END, "iu");
const PATTERNS = [
  // español
  "(?:diferencias?|se diferencian?) (?:hay |existe |existen |tienen? )?entre S1 (?:y|e) S2",
  "en qu[eé] se (?:diferencian?|parecen?) S1 (?:y|e|de|a|al|del) S2",
  "^[¿\\s]*(?:compara(?:me)?|comparar|comparaci[oó]n (?:entre|de)) S1 (?:y|e|con|contra) S2",
  "^[¿\\s]*(?:qu[eé]|cu[aá]l|qui[eé]n)(?: \\S+){1,4}, S1 o S2",
  "^[¿\\s]*S1 (?:es|son|tiene|pesa|mide|vive) (?:m[aá]s|menos|mejor|mayor|menor|peor)(?: \\p{L}+)? que S2",
  // inglés
  "differences? between S1 and S2",
  "^compare S1 (?:and|with|to) S2",
  "^(?:which|what|who)(?: \\S+){1,4}, S1 or S2",
  "^how (?:does|do|did|is|are) S1 (?:differ|different) from S2",
  "^(?:is|are|does|do|was|were) S1 (?:\\p{L}+er|(?:more|less|better|worse)(?: \\p{L}+)?) than S2",
  // portugués
  "(?:diferen[çc]as?|se diferenciam?) (?:h[aá] |existe |tem )?entre S1 e S2",
  "^compar(?:e|ar|a[çc][aã]o (?:entre|de)) S1 (?:e|com) S2",
  "^(?:qual|quem|o que)(?: \\S+){1,4}, S1 ou S2",
  "^S1 (?:[eé]|s[aã]o|tem|pesa|vive) (?:mais|menos|melhor|maior|menor|pior)(?: \\p{L}+)? (?:do )?que S2",
  // los tres
  "^[¿\\s]*S1 (?:vs\\.?|versus) S2",
].map(re);

/** Los dos nombres que se comparan, o null si no es una comparación clara. */
export function comparedSides(query: string): [string, string] | null {
  const q = query.trim();
  if (q.length > 200) return null;
  for (const p of PATTERNS) {
    const m = p.exec(q);
    if (m && m[1].toLowerCase() !== m[2].toLowerCase()) return [m[1], m[2]];
  }
  return null;
}

/** Un tema de la enciclopedia por su nombre exacto, u otro de sus nombres. */
export type TopicLookup = (name: string) => Promise<{ id: string; title: string; body: string } | null>;

/**
 * Los resultados con un artículo de cada lado delante, si la enciclopedia tiene
 * los dos. Con uno solo no se toca nada: poner el que hay inclinaría la
 * respuesta. Lo demás se conserva en su orden, y lo de la persona no se cae.
 */
export async function withBothSides(query: string, chunks: RetrievedChunk[], topK: number, lookup: TopicLookup): Promise<RetrievedChunk[]> {
  const sides = comparedSides(query);
  if (!sides) return chunks;
  const [a, b] = await Promise.all(sides.map(lookup));
  if (!a || !b || a.id === b.id) return chunks;
  const top = Math.max(1, ...chunks.map((c) => c.score));
  const front = [a, b].map(
    (t): RetrievedChunk => chunks.find((c) => c.chunkId === t.id) ?? { chunkId: t.id, docId: t.id, title: t.title, body: t.body, score: top, sourceKind: "builtin", termCoverage: 1, matchType: "lexical" },
  );
  const rest = chunks.filter((c) => !front.some((f) => f.chunkId === c.chunkId));
  const own = rest.filter((c) => c.sourceKind === "user");
  const others = rest.filter((c) => c.sourceKind !== "user").slice(0, Math.max(0, topK - front.length - own.length));
  return [...front, ...rest.filter((c) => own.includes(c) || others.includes(c))];
}
