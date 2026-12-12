/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría de la casa sobre la 0.1.146 (A-04): las gemelas de idioma
 * que faltaban en las tablas de reglas. Cada frase caía al modelo; ahora
 * toma la misma ruta que su gemela en español. scripts/check-rule-census.mjs
 * vigila que no vuelvan a abrirse huecos.
 */
import { describe, expect, it } from "vitest";
import { CHOICE_LIST_CAP, extractToolAction, runToolAction, type ChoiceStore } from "./toolRouter";

const route = (t: string) => extractToolAction(t, undefined, { fills: false });

describe("A-04: enviar por NIDO en portugués (5 → 9 formas)", () => {
  it.each([
    ["manda para a Ana pelo nido que chego tarde", "Ana", "chego tarde"],
    ["manda pra Ana uma mensagem pelo nido: oi", "Ana", "oi"],
    ["manda uma mensagem para a Ana pelo nido que oi", "Ana", "oi"],
    ["diz para a Ana pelo nido que estou chegando", "Ana", "estou chegando"],
    ["envie pro João via nido: já saí", "João", "já saí"],
  ])("«%s»", (t, to, text) => {
    expect(route(t)).toMatchObject({ kind: "nidoSend", to, text, lang: "pt" });
  });
  it("la forma sin marca sigue igual", () => {
    expect(route("manda uma mensagem para a Ana que oi")).toMatchObject({ kind: "nidoSend", to: "Ana", text: "oi" });
  });
});

describe("A-04: olvidar desde el chat en inglés y portugués (2 → 4)", () => {
  it.each([
    ["remove from your memory my address", "my address", "en"],
    ["delete the fact about the clinic", "the clinic", "en"],
    ["exclui da memória meu endereço", "meu endereço", "pt"],
    ["apaga o fato da clínica", "clínica", "pt"],
  ])("«%s»", (t, query, lang) => {
    expect(route(t)).toMatchObject({ kind: "memoryForget", query, lang });
  });
  it("sin objeto no inventa una consulta", () => {
    expect(route("remove from your memory that")).toBeNull();
  });
});

describe("A-04: arranques y búsqueda de notas", () => {
  it("«set a reminder» y «note:» arrancan como en español", () => {
    expect(route("set a reminder")).toMatchObject({ kind: "reminderStarter", lang: "en" });
    expect(route("note:")).toMatchObject({ kind: "noteStarter", lang: "en" });
  });
  it("«encuentra X en mis notas» y «busca X nas minhas notas»", () => {
    expect(route("encuentra la receta en mis notas")).toMatchObject({ kind: "noteSearch", query: "receta", lang: "es" });
    expect(route("busca a receita nas minhas notas")).toMatchObject({ kind: "noteSearch", query: "receita", lang: "pt" });
  });
});


describe("A-06: un solo tope para la pregunta «¿cuál?»", () => {
  const notes = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}`, title: `Receta ${i + 1}` }));
  const reminders = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, text: `Pagar factura ${i + 1}`, dueAt: null }));
  const mk = () => {
    const choiceStore: ChoiceStore = { current: null };
    const deps = {
      dispatch: async () => ({ status: "ok" as const, text: "ok" }),
      isDisabled: () => false,
      listNotes: async () => notes,
      listReminders: async () => reminders,
      choiceStore,
    } as unknown as Parameters<typeof runToolAction>[1];
    return { deps, choiceStore };
  };
  it("el tope es el mismo que el de la pregunta sin objetivo", () => {
    expect(CHOICE_LIST_CAP).toBe(20);
  });
  it.each([
    ["leer nota", { kind: "noteRead", query: "receta", lang: "es" }],
    ["borrar nota", { kind: "noteDelete", target: { type: "one", query: "receta" }, lang: "es" }],
    ["borrar recordatorio", { kind: "reminderDelete", target: { type: "one", query: "pagar factura" }, lang: "es" }],
  ])("%s: con 12 coincidencias se ofrecen las 12 (antes 8)", async (_l, action) => {
    const { deps, choiceStore } = mk();
    const out = await runToolAction(action as Parameters<typeof runToolAction>[0], deps);
    expect(choiceStore.current?.candidates.length).toBe(12);
    expect(out.response.split("\n").filter((l) => l.startsWith("• ")).length).toBe(12);
  });
});

describe("caza de la familia A-02: buscar en notas con el contenido ilegible", () => {
  const base = {
    dispatch: async () => ({ status: "ok" as const, text: "ok" }),
    isDisabled: () => false,
    listNotes: async () => [{ id: "n1", title: "Compras" }],
  };
  it.each([
    ["es", /Solo busqué en los títulos/],
    ["en", /only searched the titles/],
    ["pt", /Só procurei nos títulos/],
  ] as const)("%s: lo dice en vez de callarlo", async (lang, re) => {
    const deps = { ...base, listNotesFull: async () => { throw new Error("db"); } } as unknown as Parameters<typeof runToolAction>[1];
    const out = await runToolAction({ kind: "noteSearch", query: "leche", lang } as Parameters<typeof runToolAction>[0], deps);
    expect(out.response).toMatch(re);
  });
  it("sin proveedor con cuerpo (degradación prevista) no hay aviso", async () => {
    const out = await runToolAction({ kind: "noteSearch", query: "compras", lang: "es" } as Parameters<typeof runToolAction>[0], base as unknown as Parameters<typeof runToolAction>[1]);
    expect(out.response).not.toMatch(/Solo busqué/);
  });
});
