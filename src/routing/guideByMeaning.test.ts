/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** La guía por significado: los pesos de la app dan lo mismo que el examen de Python. */
import { describe, expect, it } from "vitest";
import { MODEL_CATALOG } from "../models/manifest";
import exam from "./__fixtures__/guideByMeaningExam.json";
import { guideForStatement } from "../rag/saidGuide";
import { CRISIS, guidesBeside, guideToDoubt, MAX_OFFERED, meaningOf } from "./guideByMeaning";
import { GUIDE_KEYS, GUIDE_WEIGHTS } from "./guideByMeaningWeights";
import { decodeFloat32 } from "./semanticGate";

type Row = { text: string; key: string | null; danger: boolean; guides: string[]; vec: string };
const rows = Object.entries(exam as Record<string, Row[]>).flatMap(([sha, all]) => all.map((r) => ({ ...r, sha })));

describe("guía por significado", () => {
  it("hay pesos para cada modelo de búsqueda del catálogo", () => {
    for (const m of MODEL_CATALOG.filter((x) => x.kind === "embedding")) expect(GUIDE_WEIGHTS[m.sha256], m.id).toBeTruthy();
  });

  it("la app decide lo mismo que el entrenamiento", () => {
    for (const r of rows) {
      const got = meaningOf(decodeFloat32(r.vec), r.sha)!;
      expect(got.danger, r.text).toBe(r.danger);
      if (r.danger) expect(got.guides, r.text).toEqual(r.guides);
      else expect(got.guides).toEqual([]);
    }
  });

  it("con el modelo multilingüe, en la muestra la buena suele estar entre las tres", () => {
    const e5 = MODEL_CATALOG.find((m) => m.id === "multilingual-e5-small-q8")!.sha256;
    const asked = rows.filter((r) => r.sha === e5 && r.key);
    const found = asked.filter((r) => meaningOf(decodeFloat32(r.vec), e5)!.guides.includes(r.key!));
    expect(found.length / asked.length).toBeGreaterThan(0.7);
    for (const r of rows) expect(meaningOf(decodeFloat32(r.vec), r.sha)!.guides.length).toBeLessThanOrEqual(MAX_OFFERED);
  });

  it("debajo de la guía general se ofrecen las suyas; debajo de una propia, solo si el significado no la pone", () => {
    const near = ["esencial-atragantamiento", "esencial-shock-y-desmayos", CRISIS];
    expect(guidesBeside("esencial-como-actuar-en-una-emergencia", near)).toEqual(near);
    expect(guidesBeside("esencial-shock-y-desmayos", near)).toEqual([]);
    expect(guidesBeside("esencial-quemaduras", near)).toEqual(near);
    expect(guidesBeside(null, near)).toEqual([]);
  });
  it("la general se mira por significado aunque la abra una regla; la de un botón, no", () => {
    for (const said of ["mi papa se puso morado comiendo y no le sale la voz", "my dad turned purple while eating and cant speak", "meu pai ficou roxo comendo e nao consegue falar"]) {
      const key = guideForStatement(said, true);
      expect(key, said).toBe("esencial-como-actuar-en-una-emergencia");
      expect(guideToDoubt(key, "rule")).toBe(key);
      expect(guideToDoubt(key, "button")).toBeNull();
    }
    expect(guideToDoubt("esencial-quemaduras", "rule")).toBeNull();
    expect(guideToDoubt("esencial-quemaduras", "likeness")).toBe("esencial-quemaduras");
    expect(guideToDoubt(undefined, "likeness")).toBeNull();
  });

  it("otro modelo, otro tamaño o un vector vacío: no se sabe", () => {
    const [first] = rows;
    expect(meaningOf(decodeFloat32(first!.vec), "abc")).toBeNull();
    expect(meaningOf(new Float32Array(12), first!.sha)).toBeNull();
    expect(meaningOf(new Float32Array(384), first!.sha)).toBeNull();
    expect(meaningOf(decodeFloat32(first!.vec), null)).toBeNull();
  });

  it("cada clave es una guía que viaja en la app, menos la de crisis", () => {
    expect(GUIDE_KEYS).toContain(CRISIS);
    expect(new Set(GUIDE_KEYS).size).toBe(GUIDE_KEYS.length);
  });
});
