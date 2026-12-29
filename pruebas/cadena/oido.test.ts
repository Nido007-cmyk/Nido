import { readFileSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { detectTextLang } from "../../src/rag/grounding";
it("idioma por el texto", () => {
  type R = { kind: string; lang: string; model: string; heard: string; got: string };
  const rows = JSON.parse(readFileSync("oido.json", "utf8")) as R[];
  const by: Record<string, { ok: number; duda: number; mal: string[]; n: number }> = {};
  for (const r of rows) {
    const k = `${r.kind} ${r.lang} ${r.model}`; by[k] ??= { ok: 0, duda: 0, mal: [], n: 0 }; const b = by[k]!; b.n++;
    const d = detectTextLang(r.heard); if (d === null) b.duda++; else if (d === r.lang) b.ok++; else b.mal.push(`${d}: ${r.heard}`);
  }
  for (const [k, b] of Object.entries(by)) console.log(`== idioma ${k}: ${b.ok} bien, ${b.duda} en duda, ${b.mal.length} mal de ${b.n} ${b.mal.slice(0, 5).join(" | ")}`);
  writeFileSync("oido.json", JSON.stringify(rows.filter((r) => r.kind !== "ordenes")));
});
