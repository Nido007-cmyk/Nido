/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Mapas sin red, «Lugares cerca» (0.1.151, pasada del dueño en la Tab A9+:
 * «dónde están las leyendas o cómo se navega a los lugares»).
 */
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k),
  }),
}));
jest.mock("../theme", () => ({
  useTheme: () => ({
    colors: {
      id: "daylight",
      bg: { cardElevated: "#fff" },
      text: { heading: "#000", primary: "#111", secondary: "#555" },
      border: { default: "#ccc" },
    },
    typography: { ui: { title: { fontSize: 18 }, body: { fontSize: 16 }, caption: { fontSize: 13 } } },
  }),
}));
jest.mock("../kit/colors", () => ({ kitColors: () => ({ accentSoft: "#eee", accentText: "#063" }) }));

const { LegendCard, formatDistance } = require("./PlacesPanel");
const { NavigationView } = require("./NavigationView");
const { createSource } = require("../../maps/source");

const north = createSource(0);

const places = [
  { kind: "hospital", name: "Banner", lat: 32.2405, lon: -110.9459 },
  { kind: "drinking_water", name: "", lat: 32.2218, lon: -110.9742 },
  { kind: "police", name: "Central", lat: 32.2219, lon: -110.97 },
];
const fix = { latitude: 32.2217, longitude: -110.9742, accuracyM: 8 };

describe("formatDistance", () => {
  it("metros redondeados a 5 y km con un decimal", () => {
    expect(formatDistance(23, "es")).toBe("25 m");
    expect(formatDistance(1, "es")).toBe("1 m");
    expect(formatDistance(1530, "es")).toBe("1,5 km");
    expect(formatDistance(1530, "en")).toBe("1.5 km");
    expect(formatDistance(23456, "en")).toBe("23 km");
  });
});

describe("NavigationView", () => {
  it("dice la distancia y la dirección, y avisa al llegar", async () => {
    const target = places[0];
    const r = await render(
      <NavigationView target={target} fix={fix} heading={north} lang="es" onStop={() => {}} />
    );
    expect(screen.getByLabelText(/mapScreen\.guide\.a11y.*Banner.*km/)).toBeTruthy();
    await r.rerender(
      <NavigationView
        target={target}
        fix={{ latitude: target.lat, longitude: target.lon, accuracyM: 5 }}
        heading={north}
        lang="es"
        onStop={() => {}}
       
      />
    );
    expect(screen.getByText("mapScreen.guide.arrivedShort")).toBeTruthy();
  });
});

describe("LegendCard", () => {
  it("constructor 3: los cuatro grupos, la fila combinada y las calles y zonas", async () => {
    await render(<LegendCard builderVersion={3} />);
    for (const g of ["groupYou", "groupHelp", "groupRoads", "groupAreas"]) {
      expect(screen.getByText(`mapScreen.legend.${g}`)).toBeTruthy();
    }
    // Hospital y clínica van en una sola fila (en el mapa son el mismo
    // cuadrado con cruz); bomberos, refugio y punto de encuentro llevan
    // su rótulo preciso de leyenda. Quedan 7 clases con el rótulo de su
    // clave poi.
    expect(screen.getByText("mapScreen.legend.hospitalClinic")).toBeTruthy();
    expect(screen.getAllByText(/^mapScreen\.poi\./)).toHaveLength(7);
    expect(screen.getByText("mapScreen.legend.fireStation")).toBeTruthy();
    expect(screen.getByText("mapScreen.legend.shelter")).toBeTruthy();
    expect(screen.getByText("mapScreen.legend.assemblyPoint")).toBeTruthy();
    // Las calles y las zonas también se explican.
    expect(screen.getByText("mapScreen.legend.motorway")).toBeTruthy();
    expect(screen.getByText("mapScreen.legend.oneWay")).toBeTruthy();
    expect(screen.getByText("mapScreen.legend.highwayNumber")).toBeTruthy();
    expect(screen.getByText("mapScreen.legend.buildings")).toBeTruthy();
    expect(screen.queryByText("mapScreen.legend.oldPack")).toBeNull();
  });

  it("con lugares, solo salen las clases que el pack trae", async () => {
    await render(<LegendCard builderVersion={3} places={places} />);
    // El fixture trae hospital, drinking_water y police.
    expect(screen.getByText("mapScreen.legend.hospitalClinic")).toBeTruthy();
    expect(screen.getByText("mapScreen.poi.police")).toBeTruthy();
    expect(screen.getByText("mapScreen.poi.drinking_water")).toBeTruthy();
    expect(screen.queryByText("mapScreen.poi.pharmacy")).toBeNull();
    expect(screen.queryByText("mapScreen.legend.fireStation")).toBeNull();
    expect(screen.queryByText("mapScreen.poi.supermarket")).toBeNull();
  });

  it("la fila combinada sale con clínica aunque no haya hospital", async () => {
    await render(<LegendCard builderVersion={3} places={[{ kind: "clinic", name: "", lat: 32.2, lon: -110.9 }]} />);
    expect(screen.getByText("mapScreen.legend.hospitalClinic")).toBeTruthy();
    expect(screen.queryByText("mapScreen.poi.police")).toBeNull();
  });

  it("un grupo se pliega y se despliega desde su cabecera", async () => {
    await render(<LegendCard builderVersion={3} />);
    expect(screen.getByText("mapScreen.legend.motorway")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.legend.groupRoads"));
    });
    expect(screen.queryByText("mapScreen.legend.motorway")).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.legend.groupRoads"));
    });
    expect(screen.getByText("mapScreen.legend.motorway")).toBeTruthy();
  });

  it("constructor 2: las siete de antes y el aviso", async () => {
    await render(<LegendCard builderVersion={2} />);
    expect(screen.getAllByText(/^mapScreen\.poi\./)).toHaveLength(7);
    expect(screen.getByText("mapScreen.legend.oldPack")).toBeTruthy();
  });
});

describe("NavigationView · M-115 (el fijo viejo)", () => {
  const target = places[0];
  it("con el fijo no vivo enseña el aviso de posición no actual, también en línea recta", async () => {
    await render(
      <NavigationView target={target} fix={{ ...fix, live: false }} heading={north} lang="es" onStop={() => {}} />
    );
    expect(screen.getByText("mapScreen.guide.stale")).toBeTruthy();
  });
  it("con el fijo vivo y reciente, sin aviso", async () => {
    await render(
      <NavigationView target={target} fix={{ ...fix, live: true, ageMs: 500 }} heading={north} lang="es" onStop={() => {}} />
    );
    expect(screen.queryByText("mapScreen.guide.stale")).toBeNull();
  });
  it("con el estado de navegación marcado no actual, enseña el aviso", async () => {
    await render(
      <NavigationView
        target={target}
        fix={{ ...fix, live: true, ageMs: 500 }}
        heading={north}
        lang="es"
        nav={{ status: "no-graph", route: null, progress: null, stale: true }}
        onStop={() => {}}
       
      />
    );
    expect(screen.getByText("mapScreen.guide.stale")).toBeTruthy();
  });
});

describe("NavigationView con ruta por calles (constructor 4)", () => {
  const target = { kind: "hospital", name: "Banner", lat: 32.2245, lon: -110.97 };
  const route = {
    mode: "foot" as const,
    legs: [],
    points: [
      { lat: 32.2217, lon: -110.9742, at: 0 },
      { lat: 32.2217, lon: -110.97, at: 395 },
      { lat: 32.2245, lon: -110.97, at: 706 },
    ],
    meters: 706,
    seconds: 523,
    steps: [
      { kind: "depart" as const, street: "Calle 0", at: 0, lat: 32.2217, lon: -110.9742 },
      { kind: "left" as const, street: "Avenida 2", at: 395, lat: 32.2217, lon: -110.97 },
      { kind: "arrive" as const, street: "", at: 706, lat: 32.2245, lon: -110.97 },
    ],
  };
  const nav = {
    status: "ready" as const,
    route,
    progress: { along: 0, offM: 0, remaining: 706, next: route.steps[1], toNext: 395 },
  };

  it("dice el próximo giro con su calle, cuánto falta y lo que viene después", async () => {
    await render(
      <NavigationView target={target} fix={fix} heading={north} lang="es" nav={nav} mode="foot" onMode={() => {}} onStop={() => {}} />
    );
    expect(screen.getByText('mapScreen.route.step.leftNamed:{"street":"Avenida 2"}')).toBeTruthy();
    expect(screen.getByText('mapScreen.route.in:{"distance":"395 m"}')).toBeTruthy();
    expect(screen.getByText('mapScreen.route.summary:{"time":"9 min","distance":"705 m"}')).toBeTruthy();
    expect(screen.getByText(/mapScreen\.route\.then.*arriveNamed.*Banner/)).toBeTruthy();
  });

  it("M-109: una ruta inyectada con points vacío no lanza y guía en línea recta", async () => {
    const emptyRoute = { ...route, points: [], steps: [] };
    const emptyNav = {
      status: "ready" as const,
      route: emptyRoute,
      progress: { along: 0, offM: 0, remaining: 0, next: null, toNext: 0 },
    };
    await render(
      <NavigationView target={target} fix={fix} heading={north} lang="es" nav={emptyNav} mode="foot" onMode={() => {}} onStop={() => {}} />
    );
    // Sin lanzar: la tarjeta se pinta y la distancia es la de línea recta.
    expect(screen.getByLabelText(/mapScreen\.guide\.a11y.*Banner/)).toBeTruthy();
  });

  it("cambia de modo y avisa si no hay red de calles", async () => {
    const onMode = jest.fn();
    await render(
      <NavigationView
        target={target}
        fix={fix}
        heading={north}
        lang="es"
        nav={{ status: "no-graph", route: null, progress: null }}
        mode="foot"
        onMode={onMode}
        onStop={() => {}}
       
      />
    );
    expect(screen.getByText("mapScreen.route.noGraph")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.route.mode.car"));
    });
    expect(onMode).toHaveBeenCalledWith("car");
  });
});

describe("NavigationView · auditoría 2026-12-23 (MN)", () => {
  const target = { kind: "hospital", name: "Banner", lat: 32.2245, lon: -110.97 };

  it("MN-1: en el punto exacto dice «Ya llegaste» y no «No hay ruta»", async () => {
    const here = { latitude: target.lat, longitude: target.lon, accuracyM: 5 };
    await render(
      <NavigationView target={target} fix={here} heading={north} lang="es" nav={{ status: "no-route", route: null, progress: null }} mode="foot" onMode={() => {}} onStop={() => {}} />
    );
    expect(screen.getByText("mapScreen.guide.arrivedShort")).toBeTruthy();
    expect(screen.queryByText("mapScreen.route.noRoute.foot")).toBeNull();
  });

  it("MN-2: una red que trae el mapa y no se pudo leer se dice así, no «este mapa no la trae»", async () => {
    await render(
      <NavigationView target={target} fix={fix} heading={north} lang="es" nav={{ status: "graph-failed", route: null, progress: null }} mode="foot" onMode={() => {}} onStop={() => {}} />
    );
    expect(screen.getByText("mapScreen.route.graphFailed")).toBeTruthy();
    expect(screen.queryByText("mapScreen.route.noGraph")).toBeNull();
  });

  it("MN-7: la calle acaba lejos del destino: el paso lo dice con lo que falta en recto, y no «Llegas a…»", async () => {
    // La calle acaba a 300 m del destino: el resto, en recto (withTail).
    const route = {
      mode: "foot" as const,
      legs: [],
      points: [
        { lat: 32.2217, lon: -110.9742, at: 0 },
        { lat: 32.2217, lon: -110.97, at: 395 },
      ],
      meters: 395 + 311,
      seconds: 293 + 230,
      steps: [
        { kind: "depart" as const, street: "Calle 0", at: 0, lat: 32.2217, lon: -110.9742 },
        { kind: "straight" as const, street: "", at: 395, lat: 32.2217, lon: -110.97, offRoadM: 311 },
        { kind: "arrive" as const, street: "", at: 706, lat: target.lat, lon: target.lon },
      ],
      tail: { lat: target.lat, lon: target.lon, meters: 311, seconds: 230 },
    };
    const nav = { status: "ready" as const, route, progress: { along: 380, offM: 0, remaining: 326, next: route.steps[1], toNext: 15 } };
    await render(<NavigationView target={target} fix={fix} heading={north} lang="es" nav={nav} mode="foot" onMode={() => {}} onStop={() => {}} />);
    expect(screen.getByText('mapScreen.route.step.offRoad:{"street":"Banner","distance":"310 m"}')).toBeTruthy();
    expect(screen.queryByText(/^mapScreen\.route\.step\.arriveNamed/)).toBeNull();
    // Lo que falta cuenta el trozo en recto.
    expect(screen.getByText('mapScreen.route.summary:{"time":"4 min","distance":"325 m"}')).toBeTruthy();
  });
});

describe("textos de pasos", () => {
  const { stepText, spokenDistance } = require("./PlacesPanel");
  const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k);
  it("con y sin nombre de calle, y la llegada con el destino", () => {
    expect(stepText({ kind: "right", street: "Speedway", at: 0, lat: 0, lon: 0 }, t, "X")).toBe('mapScreen.route.step.rightNamed:{"street":"Speedway"}');
    expect(stepText({ kind: "right", street: "", at: 0, lat: 0, lon: 0 }, t, "X")).toBe("mapScreen.route.step.right");
    expect(stepText({ kind: "arrive", street: "", at: 0, lat: 0, lon: 0 }, t, "Banner")).toBe('mapScreen.route.step.arriveNamed:{"street":"Banner"}');
    // MN-7: dejar la calle dice el destino y lo que falta en recto, con la medida que se le pase.
    expect(stepText({ kind: "straight", street: "", at: 0, lat: 0, lon: 0, offRoadM: 190 }, t, "Banner", (m: number) => `${m} metros`)).toBe(
      'mapScreen.route.step.offRoad:{"street":"Banner","distance":"190 metros"}'
    );
  });
  it("distancias para la voz", () => {
    expect(spokenDistance(37, "es", t)).toBe('mapScreen.route.meters:{"n":35}');
    expect(spokenDistance(143, "es", t)).toBe('mapScreen.route.meters:{"n":140}');
    expect(spokenDistance(1530, "es", t)).toBe('mapScreen.route.km:{"n":"1,5"}');
  });
});

describe("NavigationView: las tres bandas", () => {
  const target = { kind: "hospital", name: "Banner", lat: 32.2245, lon: -110.97 };
  const steps = [
    { kind: "depart" as const, street: "Calle 0", at: 0, lat: 32.2217, lon: -110.9742 },
    { kind: "left" as const, street: "Avenida 2", at: 395, lat: 32.2217, lon: -110.97 },
    { kind: "arrive" as const, street: "", at: 706, lat: 32.2245, lon: -110.97 },
  ];
  const points = [
    { lat: 32.2217, lon: -110.9742, at: 0 },
    { lat: 32.2217, lon: -110.97, at: 395 },
    { lat: 32.2245, lon: -110.97, at: 706 },
  ];
  const nav = {
    status: "ready" as const,
    route: { mode: "foot" as const, legs: [], points, meters: 706, seconds: 600, steps },
    progress: { along: 353, offM: 0, remaining: 353, next: steps[1], toNext: 42 },
  };
  const base = { target, fix, heading: north, lang: "es" as const, nav, mode: "foot" as const, onStop: () => {} };

  it("el giro, el mapa y el resumen van uno debajo de otro, sin nada flotando", async () => {
    await render(<NavigationView {...base} now={() => new Date(2026, 0, 1, 9, 30)} />);
    expect(screen.getByTestId("maneuver-left")).toBeTruthy();
    expect(screen.getByText('mapScreen.nav.eta:{"time":"9:35"}')).toBeTruthy();
    const { StyleSheet } = require("react-native");
    for (const id of ["nav-top", "nav-bottom"]) {
      const style = StyleSheet.flatten(screen.getByTestId(id).props.style);
      expect(style.position).not.toBe("absolute");
      expect(style.opacity ?? 1).toBe(1);
      expect(style.backgroundColor).toMatch(/^#(?:[0-9a-f]{3}){1,2}$/i);
      // Con letra enorme, las bandas se desplazan por dentro y el mapa conserva su sitio.
      expect(style.maxHeight).toBeGreaterThan(0);
    }
    const bar = screen.getByTestId("nav-progress");
    expect(StyleSheet.flatten((bar.children[0] as unknown as { props: { style: unknown } }).props.style).width).toBe("50%");
  });

  it("«Seguirme» solo sale si el mapa se soltó, y girar es una elección con su aviso", async () => {
    const onResume = jest.fn();
    const onHeadingUp = jest.fn();
    const r = await render(<NavigationView {...base} following onResume={onResume} onHeadingUp={onHeadingUp} />);
    expect(screen.queryByLabelText("mapScreen.nav.resume")).toBeNull();
    expect(screen.queryByText("mapScreen.nav.headingUpNote")).toBeNull();
    expect(screen.queryByTestId("nav-north")).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.nav.headingUp"));
    });
    expect(onHeadingUp).toHaveBeenCalledWith(true);
    await r.rerender(<NavigationView {...base} following={false} onResume={onResume} headingUp onHeadingUp={onHeadingUp} turned={createSource(90)} />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.nav.resume"));
    });
    expect(onResume).toHaveBeenCalled();
    expect(screen.getByText("mapScreen.nav.headingUpNote")).toBeTruthy();
    expect(screen.getByTestId("nav-north")).toBeTruthy();
  });

  it("«Ver los pasos» enseña la ruta entera, con lo que hay de un paso al siguiente", async () => {
    await render(<NavigationView {...base} />);
    expect(screen.queryByTestId("nav-steps")).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.nav.steps"));
    });
    const list = screen.getByTestId("nav-steps");
    expect(list.children).toHaveLength(steps.length);
    expect(screen.getByText('mapScreen.route.step.departNamed:{"street":"Calle 0"}')).toBeTruthy();
    // 395 m hasta el giro y 311 (redondeados a 310) hasta el final.
    expect(screen.getByText("395 m")).toBeTruthy();
    expect(screen.getByText("310 m")).toBeTruthy();
  });

  it("viendo la ruta de antemano no hay hora de llegada, ni «ya llegaste», y se puede volver a la posición", async () => {
    const onUseGps = jest.fn();
    const r = await render(<NavigationView {...base} from="chosen" onUseGps={onUseGps} />);
    expect(screen.getByText("mapScreen.nav.preview")).toBeTruthy();
    expect(screen.queryByText(/mapScreen\.nav\.eta/)).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.nav.useGps"));
    });
    expect(onUseGps).toHaveBeenCalled();
    await r.rerender(<NavigationView {...base} from="chosen" fix={{ latitude: target.lat, longitude: target.lon }} />);
    expect(screen.queryByText("mapScreen.guide.arrivedShort")).toBeNull();
  });

  it("fuera del mapa, o sin posición, dice cómo ver la ruta igualmente", async () => {
    const r = await render(<NavigationView {...base} nav={undefined} from="outside" />);
    expect(screen.getByText("mapScreen.nav.outside")).toBeTruthy();
    await r.rerender(<NavigationView {...base} nav={undefined} fix={null} from="waiting" />);
    expect(screen.getByText("mapScreen.nav.waiting")).toBeTruthy();
  });

  it("girar el teléfono solo repinta la flecha", async () => {
    let paints = 0;
    const Probe = () => {
      paints++;
      return null;
    };
    const heading = createSource(0);
    await render(
      <NavigationView {...base} nav={undefined} heading={heading}>
        <Probe />
      </NavigationView>,
    );
    const settled = paints;
    const { StyleSheet } = require("react-native");
    const turns = () =>
      JSON.stringify(screen.getByTestId("map-navigation").queryAll((n: { props: { style?: unknown } }) => !!StyleSheet.flatten(n.props.style)?.transform).map((n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style).transform));
    const before = turns();
    await act(async () => heading.set(90));
    expect(turns()).not.toBe(before);
    expect(paints).toBe(settled);
  });

  it("cada maniobra tiene su propio dibujo", async () => {
    const { ManeuverIcon, MANEUVER_PATHS } = require("./ManeuverIcon");
    const shapes = Object.values(MANEUVER_PATHS).map((p) => JSON.stringify(p));
    expect(new Set(shapes).size).toBe(shapes.length);
    for (const kind of [...Object.keys(MANEUVER_PATHS), "arrive"]) {
      const r = await render(<ManeuverIcon kind={kind} size={56} color="#000000" />);
      expect(r.getByTestId(`maneuver-${kind}`)).toBeTruthy();
      await r.unmount();
    }
  });
});
