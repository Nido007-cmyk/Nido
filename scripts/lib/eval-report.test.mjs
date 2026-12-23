/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { configStats, dedupeRows, energyLines, energyStats, formatAnswers, formatReport, formatTable, mean, median, parseRows } from "./eval-report.mjs";

const row = (over) => ({
  runId: "eval-1",
  evalSetVersion: "1",
  configId: "model:phi",
  configLabel: "Phi",
  queryId: "q1",
  category: "explanation",
  query: "How do vaccines work?",
  modelId: "phi",
  promptFormat: "chat-template",
  answer: "They train the immune system.",
  outcome: "success",
  retrievalUsed: true,
  retrievedTitles: ["Vaccine"],
  expectedKbHit: true,
  modelResidency: "resident",
  modelLoadMs: 0,
  modelSwitches: 0,
  crossMessageModelSwitch: false,
  ttftMs: 1000,
  generationLatencyMs: 9000,
  totalLatencyMs: 11000,
  tokPerSec: 10,
  peakRssBytes: 3 * 1024 ** 3,
  ...over,
});

describe("reading rows", () => {
  it("reads JSONL and Metro log lines, ignoring everything else", () => {
    const a = row({ queryId: "a" });
    const b = row({ queryId: "b" });
    const text = [JSON.stringify(a), " LOG  [EVAL] run eval-1 start", ` LOG  [EVAL] ${JSON.stringify(b)}`, "garbage", "{not json"].join("\n");
    expect(parseRows(text).map((r) => r.queryId)).toEqual(["a", "b"]);
  });

  it("dedupes by run, config and query", () => {
    expect(dedupeRows([row({ answer: "old" }), row({ answer: "new" })])).toEqual([row({ answer: "new" })]);
  });

  // Re-firmado con la clave nueva (L-31): la misma medición
  // con el mismo tono sigue deduplicando a la última.
  it("dedupes by run, config, tone and query", () => {
    const a = row({ personalityId: "succinct", answer: "old" });
    const b = row({ personalityId: "succinct", answer: "new" });
    expect(dedupeRows([a, b])).toEqual([b]);
  });

  it("L-31: two tones of one question are two measurements, not one", () => {
    const succinct = row({ personalityId: "succinct", answer: "short" });
    const detailed = row({ personalityId: "detailed", answer: "long" });
    // Hoy la clave no lleva el tono y una de las dos
    // desaparece del resumen en silencio.
    expect(dedupeRows([succinct, detailed])).toEqual([succinct, detailed]);
  });

  it("L-31: the report and the table name two configs when the tone differs", () => {
    const rows = [
      row({ queryId: "a", personalityId: "succinct" }),
      row({ queryId: "a", personalityId: "detailed" }),
    ];
    const report = formatReport(dedupeRows(rows));
    expect(report).toContain("Phi · Succinct & Direct");
    expect(report).toContain("Phi · Thorough & Detailed");
    const table = formatTable(dedupeRows(rows));
    expect(table).toContain("Phi · Succinct & Direct");
    expect(table).toContain("Phi · Thorough & Detailed");
  });

  it("L-31: the peak is labelled in the unit it is computed in (GiB)", () => {
    const table = formatTable([row({})]);
    // El cómputo divide por 1024³: 3 GiB exactos.
    expect(table).toContain("3.00 GiB");
    expect(table).not.toContain("3.00 GB");
  });
});

describe("statistics", () => {
  it("computes median and mean over numbers only", () => {
    expect(median([3, 1, undefined, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(mean([2, 4, null])).toBe(3);
    expect(median([])).toBeUndefined();
  });

  it("averages model load only over queries that loaded, and counts residency", () => {
    const s = configStats([
      row({ queryId: "a", modelResidency: "cold", modelLoadMs: 8000, crossMessageModelSwitch: false }),
      row({ queryId: "b" }),
      row({ queryId: "c", outcome: "failure", retrievalUsed: false, expectedKbHit: false }),
      row({ queryId: "d", expectedKbHit: null }),
    ]);
    expect(s).toMatchObject({ n: 4, ok: 3, failed: 1, retrievalUsed: 3, kbHit: "2/3" });
    expect(s.load).toEqual({ avg: 8000, p50: 8000, count: 1 });
    expect(s.residency).toEqual({ cold: 1, switched: 0, resident: 3 });
    expect(s.peakRss).toBe(3 * 1024 ** 3);
  });
});

describe("formatting", () => {
  const rows = [
    row({ queryId: "a", modelResidency: "cold", modelLoadMs: 8000 }),
    row({ queryId: "b" }),
    row({ configId: "adaptive", configLabel: "Adaptive", queryId: "a", modelId: "qwen", promptFormat: "chat-template" }),
    row({ configId: "adaptive", configLabel: "Adaptive", queryId: "b", outcome: "failure", errorMessage: "empty answer" }),
  ];

  it("prints a block per config with the requested metrics", () => {
    const report = formatReport(rows);
    for (const s of ["NIDO Device Evaluation — eval-1 (set v1, 2 queries)", "Phi", "Adaptive", "TTFT:", "Model load:", "Generation:", "Tokens/sec:", "Peak RSS:", "Residency:", "Model switches:", "Retrieval:", "Models used:     qwen, phi", "Adaptive / b: failure — empty answer"]) {
      expect(report).toContain(s);
    }
  });

  it("prints a table and a grading sheet", () => {
    expect(formatTable(rows).split("\n")[0]).toMatch(/^run \/ config\s+format/);
    const answers = formatAnswers(rows);
    expect(answers).toContain("## a (explanation)");
    expect(answers).toContain("### Adaptive — phi · chat-template · failure · retrieval: Vaccine");
    expect(answers).toContain("empty answer");
  });
});

describe("battery and heat (2026-12-05)", () => {
  const e = (over) => row({ batteryLevelStartPct: 80, batteryLevelEndPct: 79, batteryTempStartC: 31.2, batteryTempEndC: 33, thermalStatusStart: 0, thermalStatusEnd: 1, chargingDuringQuery: false, chargeUsedMah: 10, ...over });

  it("runs without readings print exactly what they printed before", () => {
    expect(energyStats([row({})])).toBeNull();
    expect(formatReport([row({})])).not.toContain("Battery");
  });

  it("reports level, drawn mAh on battery, temperatures and the worst thermal status", () => {
    const g = [e({ queryId: "a" }), e({ queryId: "b", batteryLevelStartPct: 79, batteryLevelEndPct: 77, batteryTempEndC: 36.4, thermalStatusEnd: 2, chargeUsedMah: 15.5 })];
    const s = energyStats(g);
    expect(s).toMatchObject({ levelStart: 80, levelEnd: 77, charging: 0, mah: 25.5, mahQueries: 2, tempStart: 31.2, tempMax: 36.4, thermalMax: 2 });
    expect(energyLines(s, 2)).toEqual([
      "  Battery:         80% → 77% · 26 mAh drawn over 2 of 2 queries on battery",
      "  Battery temp:    31.2 °C at start · max 36.4 °C",
      "  Thermal status:  max moderate (2)",
    ]);
    expect(formatReport(g)).toContain("Thermal status:  max moderate (2)");
  });

  it("says when the phone was plugged in instead of passing a charger's counter off as drain", () => {
    const g = [e({ queryId: "a", chargingDuringQuery: true, chargeUsedMah: undefined }), e({ queryId: "b" })];
    expect(energyLines(energyStats(g), 2)[0]).toBe("  Battery:         80% → 79% · 10 mAh drawn over 1 of 2 queries on battery · plugged in for 1 of 2 (no drain for those)");
  });
});
