/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setPhoneFormat } from "../../utils/phoneFormat";
import type { Place } from "../../maps/places";
import { readMapQuestion } from "./mapQuestion";
import { answerMapQuestion, type MapDeps } from "./mapTurn";

/** El centro de Tucson, dentro del mapa del catálogo. */
const HERE = { lat: 32.2226, lon: -110.9747 };
const PLACES: Place[] = [
  { kind: "hospital", name: "Saint Mary's Hospital", lat: 32.2247, lon: -111.0009 },
  { kind: "hospital", name: "Banner University Medical Center", lat: 32.2407, lon: -110.9446 },
  { kind: "pharmacy", name: "Farmacia Congress", lat: 32.2219, lon: -110.971 },
];
const LABELS: Record<string, string> = { hospital: "Hospital", pharmacy: "Farmacia", supermarket: "Supermercado", area: "Barrio o ciudad", museum: "Museo" };

function deps(over: Partial<MapDeps> & { places?: Place[]; named?: Place[] } = {}): MapDeps & { closed: ReturnType<typeof vi.fn> } {
  const closed = vi.fn(async () => undefined);
  const route = async (_a: unknown, _b: unknown, mode: string) => ({ status: "ready", route: { meters: 3000, seconds: mode === "foot" ? 2280 : 540, steps: [{ kind: "depart", street: "", at: 0 }, { kind: "right", street: "North Stone Avenue", at: 20 }] } });
  const pack = {
    places: async () => over.places ?? PLACES,
    named: async () => (over.named ?? []).map((p) => ({ score: 3, hit: { ...p, source: "place" as const, distanceM: null } })),
    router: async () => ({ route, searchStreets: async () => [] }),
    close: closed,
  };
  return {
    locate: async () => ({ ok: true, ...HERE, accuracyM: 5 }),
    installed: async () => true,
    openPack: async () => pack as never,
    label: (k) => LABELS[k] ?? k,
    mapName: () => "Mapa de Tucson",
    ...over,
    closed,
  };
}
const ask = async (q: string, d = deps()) => answerMapQuestion(readMapQuestion(q, "es")!, d);

beforeEach(() => setPhoneFormat({ region: "MX", clock24: false }));

describe("preguntas al mapa", () => {
  it("«¿dónde estoy?» da la calle, las coordenadas y el margen", async () => {
    const a = await ask("¿dónde estoy?");
    expect(a.text).toContain("cerca de **North Stone Avenue**");
    expect(a.text).toContain("**32.22260, -110.97470**, con un margen de 5 m");
    expect(a.map!.at).toMatchObject(HERE);
  });
  it("«hospital más cercano» los da por distancia y recuerda llamar primero", async () => {
    const a = await ask("hospital más cercano");
    expect(a.text).toMatch(/1\. \*\*Saint Mary's Hospital\*\*, a 2\.5 km al oeste\n2\. \*\*Banner/);
    expect(a.text).toContain("Si es una emergencia, llama primero");
    expect(a.map!.at!.name).toBe("Saint Mary's Hospital");
  });
  it("«llévame a la farmacia» trae la ruta por la calle, a pie y en coche", async () => {
    const a = await ask("llévame a la farmacia");
    expect(a.text).toContain("**Farmacia Congress**");
    expect(a.text).toContain("Por la calle son 3 km: 38 min a pie o 9 min en coche");
  });
  it("en Estados Unidos, en pies y millas", async () => {
    setPhoneFormat({ region: "US", clock24: false });
    const a = await ask("hospital más cercano");
    expect(a.text).toContain("a 1.5 mi al oeste");
  });
  it("lo que no está en el mapa se dice con el nombre que escribió la persona", async () => {
    expect((await ask("cómo llego a la Universidad de Nárnia")).text).toContain("No encontré «Universidad de Nárnia» en Mapa de Tucson");
    expect((await ask("supermercado cerca")).text).toContain("no hay nada marcado como «Supermercado»");
  });
  it("una ciudad lejana se contesta con la distancia, sin mapa", async () => {
    const a = await ask("qué tan lejos está Phoenix", deps({ installed: async () => false }));
    expect(a.text).toMatch(/\*\*Phoenix\*\* está a unos 1[67]0 km al noroeste, en línea recta/);
  });
  it("cada motivo por el que no puede trae qué hacer", async () => {
    const why = async (w: string) => (await ask("dónde estoy", deps({ locate: async () => ({ ok: false, why: w as never }) }))).text;
    expect(await why("permission")).toContain("Permitir");
    expect(await why("off")).toContain("abre los ajustes de ubicación");
    expect(await why("timeout")).toContain("ventana");
    expect((await ask("farmacia cerca", deps({ installed: async () => false }))).text).toContain("Descarga «Mapa de Tucson»");
  });
  it("«abre el mapa» no pide la ubicación y lo abre", async () => {
    const locate = vi.fn();
    const a = await ask("abre el mapa", deps({ locate: locate as never }));
    expect(a.open).toBe(true);
    expect(locate).not.toHaveBeenCalled();
  });
  it("cierra el mapa siempre, también si algo falla", async () => {
    const d = deps();
    await ask("farmacia cerca", d);
    expect(d.closed).toHaveBeenCalledOnce();
    const bad = deps({ label: () => { throw new Error("x"); } });
    await expect(ask("farmacia cerca", bad)).rejects.toThrow();
    expect(bad.closed).toHaveBeenCalledOnce();
  });
});

describe("un mapa de una versión anterior que no llega hasta aquí", () => {
  // El catálogo dice que el mapa cubre el lugar, pero el fichero del teléfono
  // es de antes y su zona se queda corta: no se busca en él y se pide actualizar.
  const SHORT = { west: -111.2, south: 31.9, east: -111.1, north: 32.0 };
  const viejo = () => {
    const d = deps();
    const open = d.openPack;
    return { ...d, openPack: async (a: never) => ({ ...(await open(a)), meta: { bounds: SHORT } }) as never } as MapDeps & { closed: ReturnType<typeof vi.fn> };
  };
  it("«hospital más cercano» pide actualizar el mapa y no da sitios de fuera de su zona", async () => {
    const d = viejo();
    const a = await ask("hospital más cercano", d);
    expect(a.text).toContain("es de una versión anterior que no llega hasta aquí");
    expect(a.text).not.toContain("Saint Mary's");
  });
  it("«¿dónde estoy?» da las coordenadas y dice que hay que actualizar, sin calle", async () => {
    const a = await ask("¿dónde estoy?", viejo());
    expect(a.text).toContain("Tus coordenadas");
    expect(a.text).toContain("Actualízalo en Mapas");
    expect(a.text).not.toContain("North Stone Avenue");
  });
  it("con la zona del fichero que sí llega, contesta como siempre", async () => {
    const d = deps();
    const open = d.openPack;
    const bien = { ...d, openPack: async (a: never) => ({ ...(await open(a)), meta: { bounds: { west: -111.5, south: 31.5, east: -110.5, north: 32.8 } } }) as never };
    expect((await ask("hospital más cercano", bien)).text).toContain("Saint Mary's Hospital");
  });
});


describe("la brújula desde el chat (idea de BOAR #160)", () => {
  const compass = (deg: number, shaky = false) => deps({ heading: async () => ({ ok: true, deg, shaky }) });

  it("entiende hacia dónde queda un rumbo, en los tres idiomas", () => {
    expect(readMapQuestion("¿Hacia dónde queda el norte?", "es")).toEqual({ kind: "heading", want: "n", lang: "es" });
    expect(readMapQuestion("de qué lado está el sur", "es")).toEqual({ kind: "heading", want: "s", lang: "es" });
    expect(readMapQuestion("Which way is north?", "es")).toEqual({ kind: "heading", want: "n", lang: "en" });
    expect(readMapQuestion("where's west", "en")).toEqual({ kind: "heading", want: "w", lang: "en" });
    expect(readMapQuestion("pra qual lado fica o norte?", "pt")).toEqual({ kind: "heading", want: "n", lang: "pt" });
    expect(readMapQuestion("Qual é o lado do leste?", "pt")).toEqual({ kind: "heading", want: "e", lang: "pt" });
  });

  it("entiende «hacia dónde estoy mirando», también en femenino en portugués", () => {
    expect(readMapQuestion("¿hacia dónde estoy mirando?", "es")).toEqual({ kind: "heading", want: null, lang: "es" });
    expect(readMapQuestion("which way am I facing", "en")).toEqual({ kind: "heading", want: null, lang: "en" });
    expect(readMapQuestion("pra onde estou virada?", "pt")).toEqual({ kind: "heading", want: null, lang: "pt" });
    expect(readMapQuestion("pra onde eu estou virado", "pt")).toEqual({ kind: "heading", want: null, lang: "pt" });
  });

  it("«el norte de México» o «o Norte Shopping» no son la brújula", () => {
    expect(readMapQuestion("¿dónde está el norte de México?", "es")?.kind).not.toBe("heading");
    expect(readMapQuestion("onde fica o Norte Shopping", "pt")?.kind).not.toBe("heading");
    expect(readMapQuestion("where is north carolina", "en")?.kind).not.toBe("heading");
  });

  it("mirando al oeste, el norte queda a la derecha y el sur a la izquierda", async () => {
    const n = await answerMapQuestion(readMapQuestion("¿hacia dónde queda el norte?", "es")!, compass(270));
    expect(n.text).toContain("El norte queda **a tu derecha** (estás mirando al oeste).");
    const s = await answerMapQuestion(readMapQuestion("¿hacia dónde queda el sur?", "es")!, compass(270));
    expect(s.text).toContain("El sur queda **a tu izquierda**");
    const e = await answerMapQuestion(readMapQuestion("which way is east", "en")!, compass(270));
    expect(e.text).toContain("East is **behind you** (you're facing west).");
  });

  it("dice hacia dónde se mira, y pide el ocho si la brújula está poco segura", async () => {
    const a = await answerMapQuestion(readMapQuestion("¿hacia dónde estoy mirando?", "es")!, compass(40, true));
    expect(a.text).toContain("Estás mirando **al noreste**.");
    expect(a.text).toContain("dibujando un ocho");
    const pt = await answerMapQuestion(readMapQuestion("pra onde estou virada", "pt")!, compass(180));
    expect(pt.text).toContain("Você está olhando para **o sul**.");
    expect(pt.text).not.toContain("oito");
  });

  it("sin brújula lo dice, sin pedir la ubicación", async () => {
    const locate = vi.fn(async () => ({ ok: true as const, ...HERE, accuracyM: 5 }));
    const a = await answerMapQuestion(readMapQuestion("¿dónde está el norte?", "es")!, deps({ locate, heading: async () => ({ ok: false, why: "no-compass" }) }));
    expect(a.text).toContain("no tiene brújula");
    expect(locate).not.toHaveBeenCalled();
  });
});
