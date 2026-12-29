/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { attachEs, firstToSecond, readVerb, thirdToSecond, wishInf } from "./persons";
import { conjugateEn, gerundEn, participleEn, pastEn, thirdEn, VERBS_EN } from "./verbsEn";
import { conjugateEs, gerundEs, participleEs, VERBS_ES, type EsTense } from "./verbsEs";
import { conjugatePt, gerundPt, participlePt, VERBS_PT, type PtTense } from "./verbsPt";

const ES: EsTense[] = ["pres", "impf", "pret", "fut", "cond", "subj", "subjImpf", "imper"];
const PT: PtTense[] = ["pres", "impf", "pret", "fut", "cond", "subj", "subjImpf", "subjFut", "infPess", "imper"];

/** Huella corta y estable de una lista larga. */
const print = (all: string[]): string => {
  let h = 0x811c9dc5;
  for (const c of all.join("|")) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return `${all.length}:${h.toString(16)}`;
};

describe("verbos comprobados contra un diccionario morfológico (LanguageTool 6.8)", () => {
  // Si una huella cambia a propósito, hay que repetir la comprobación entera:
  // scripts/idiomas/README.md.
  it("no cambia ninguna forma sin volver a comprobarlas todas", () => {
    expect(print([...VERBS_ES].sort().flatMap((v) => [v, ...ES.flatMap((t) => conjugateEs(v, t)), gerundEs(v), participleEs(v)]))).toMatchInlineSnapshot(`"33966:6727de4f"`);
    expect(print([...VERBS_PT].sort().flatMap((v) => [v, ...PT.flatMap((t) => conjugatePt(v, t)), gerundPt(v), participlePt(v)]))).toMatchInlineSnapshot(`"29547:d67679f9"`);
    expect(print([...VERBS_EN].sort().flatMap((v) => [v, thirdEn(v), pastEn(v), participleEn(v), gerundEn(v)]))).toMatchInlineSnapshot(`"2155:dc4599a1"`);
  });
  it.each([
    ["ir", "pret", "fui fuiste fue fuimos fuisteis fueron"],
    ["hacer", "fut", "haré harás hará haremos haréis harán"],
    ["poder", "subj", "pueda puedas pueda podamos podáis puedan"],
    ["decir", "cond", "diría dirías diría diríamos diríais dirían"],
    ["dormir", "pret", "dormí dormiste durmió dormimos dormisteis durmieron"],
    ["buscar", "subj", "busque busques busque busquemos busquéis busquen"],
    ["traducir", "pret", "traduje tradujiste tradujo tradujimos tradujisteis tradujeron"],
    ["construir", "pres", "construyo construyes construye construimos construís construyen"],
    ["guiar", "pret", "guie guiaste guio guiamos guiasteis guiaron"],
  ] as const)("%s, %s", (v, t, forms) => expect(conjugateEs(v, t).join(" ")).toBe(forms));
  it.each([
    ["ter", "pres", "tenho tens tem temos tendes têm"],
    ["fazer", "fut", "farei farás fará faremos fareis farão"],
    ["poder", "pret", "pude pudeste pôde pudemos pudestes puderam"],
    ["ir", "subjImpf", "fosse fosses fosse fôssemos fôsseis fossem"],
    ["passear", "pres", "passeio passeias passeia passeamos passeais passeiam"],
    ["ver", "subjFut", "vir vires vir virmos virdes virem"],
  ] as const)("%s, %s (pt)", (v, t, forms) => expect(conjugatePt(v, t).join(" ")).toBe(forms));
  it("inglés", () => {
    expect(conjugateEn("be", "past")).toEqual(["was", "were", "was", "were", "were"]);
    expect(["study", "go", "have", "stop"].map(thirdEn)).toEqual(["studies", "goes", "has", "stops"]);
    expect(["lie", "run", "make", "see", "visit"].map(gerundEn)).toEqual(["lying", "running", "making", "seeing", "visiting"]);
  });
});

describe("quién hace la acción", () => {
  it("reconoce todas las formas que sabe conjugar", () => {
    for (const v of VERBS_ES) for (const t of ES) conjugateEs(v, t).forEach((f, i) => f && expect(readVerb(f, "es").some((x) => x.inf === v && x.person === i), `${v} ${f}`).toBe(true));
    for (const v of VERBS_PT) for (const t of PT.slice(0, 8)) conjugatePt(v, t).forEach((f, i) => f && expect(readVerb(f, "pt").some((x) => x.inf === v && x.person === i), `${v} ${f}`).toBe(true));
  });
  it.each([
    ["perdí", "perdiste"], ["fui", "fuiste"], ["estuve", "estuviste"], ["debo", "debes"], ["he", "has"], ["casé", "casaste"], ["vendí", "vendiste"], ["hago", "haces"],
  ])("%s → %s", (a, b) => expect(firstToSecond(a, "es")).toBe(b));
  it("«tenía» puede ser yo o ella: solo se cambia si se dijo «yo»", () => {
    expect(firstToSecond("tenía", "es")).toBeNull();
    expect(firstToSecond("tenía", "es", true)).toBe("tenías");
  });
  it.each([["fui", "foi"], ["perdi", "perdeu"], ["devo", "deve"], ["comprei", "comprou"], ["tenho", "tem"]])("pt %s → %s", (a, b) => expect(firstToSecond(a, "pt")).toBe(b));
  it("de ella a ti, y lo que se pide", () => {
    expect(["viene", "quiere", "llegó", "puede"].map(thirdToSecond)).toEqual(["vienes", "quieres", "llegaste", "puedes"]);
    expect(["llame", "venga", "traiga", "espere"].map((w) => wishInf(w, "es"))).toEqual(["llamar", "venir", "traer", "esperar"]);
    expect(readVerb("mesa", "es")).toEqual([]);
  });
  it.each([
    ["llama", ["me"], "llámame"], ["di", ["me"], "dime"], ["di", ["me", "lo"], "dímelo"], ["haz", ["lo"], "hazlo"], ["espera", ["me"], "espérame"], ["busca", ["me"], "búscame"],
    ["llame", ["me"], "llámeme"], ["vuelve", ["te"], "vuélvete"], ["cuida", ["lo"], "cuídalo"], ["trae", ["me"], "tráeme"], ["envía", ["me"], "envíame"], ["oye", ["me"], "óyeme"],
    ["limpia", ["la"], "límpiala"], ["mantén", ["lo"], "mantenlo"], ["busque", ["me"], "búsqueme"], ["da", ["me"], "dame"], ["dé", ["me"], "deme"], ["lee", ["lo"], "léelo"],
    ["está", ["te"], "estate"], ["compón", ["lo"], "componlo"], ["peina", ["te"], "péinate"], ["compra", [], "compra"], ["construye", ["lo"], "constrúyelo"], ["sigue", ["me"], "sígueme"],
  ])("%s + %j → %s", (f, c, out) => expect(attachEs(f, ...c)).toBe(out));
});
