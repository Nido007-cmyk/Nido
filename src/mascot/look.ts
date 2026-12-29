/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El guardarropa de NIDO: qué se puede poner, qué lleva puesto y con qué piezas
 * se pinta.
 *
 * El personaje es siempre el mismo (la silueta, los ojos, el brote y la luz del
 * pecho). Lo demás se cambia: ropa, sombrero, lo que lleva en la mano, la cara.
 */

/** La ropa, con sus colores. El primero de cada una es el suyo de fábrica. */
export const OUTFITS = {
  knit: ["sage", "mustard", "cherry", "sky"],
  hoodie: ["coral", "blue", "green", "lilac"],
  overalls: ["denim", "clay", "slate"],
  raincoat: ["yellow", "red", "blue"],
  ranger: ["khaki", "olive"],
  puffer: ["forest", "plum", "sand"],
  rescue: ["red", "orange"],
  pajamas: ["night", "lilac", "mint"],
  apron: ["linen", "sage"],
  scarf: ["sage", "coral", "honey", "night"],
} as const;

export const HATS = {
  felt: ["cream", "moss", "cocoa"],
  beanie: ["rust", "sage", "night"],
  mushroom: [],
  acorn: [],
  cap: ["forest", "coral"],
  straw: [],
  ranger: [],
  rain: [],
  helmet: [],
  chef: [],
  nightcap: [],
  santa: [],
  headphones: [],
  beret: [],
  tophat: [],
  flowercrown: [],
  none: [],
} as const;

export type OutfitKind = keyof typeof OUTFITS;
export type HatKind = keyof typeof HATS;
type Join<T, K extends keyof T & string> = T[K] extends readonly [] ? K : T[K] extends readonly (infer C extends string)[] ? `${K}-${C}` : never;
export type Outfit = { [K in OutfitKind]: Join<typeof OUTFITS, K> }[OutfitKind];
export type Hat = { [K in HatKind]: Join<typeof HATS, K> }[HatKind];

const join = (all: Readonly<Record<string, readonly string[]>>) => Object.entries(all).flatMap(([k, colors]) => (colors.length ? colors.map((c) => `${k}-${c}`) : [k]));

/** Todo lo que se puede elegir, en el orden en que se enseña. */
export const MASCOT_PARTS = {
  outfit: join(OUTFITS) as unknown as readonly Outfit[],
  hat: join(HATS) as unknown as readonly Hat[],
  object: ["none", "lantern", "mug", "map", "book", "notebook", "magnifier", "compass", "firstaid", "plant", "spoon", "gift", "sunflower", "icecream", "bottle", "radio", "ball", "umbrella"],
  face: ["smile", "cheerful", "joyful", "wink", "curious", "playful", "brave", "surprised", "starry", "loving", "sleepy"],
  sprout: ["leaves", "autumn", "daisy", "blossom", "clover", "star"],
  extra: ["none", "glasses", "neckwarmer"],
  light: ["amber", "mint", "sky", "rose", "violet"],
  eyes: ["amber", "green", "blue", "hazel", "violet"],
  wool: ["cream", "cinnamon", "rose", "gray", "cocoa"],
  // Dónde está: un fondo que va detrás, aparte del muñeco. Al final de la lista, para que las claves de antes no cambien.
  scene: ["none", "meadow", "beach", "snow", "night"],
} as const;

export type MascotPart = keyof typeof MASCOT_PARTS;
export type MascotLook = { [P in MascotPart]: (typeof MASCOT_PARTS)[P][number] };

export const PART_ORDER = Object.keys(MASCOT_PARTS) as MascotPart[];

/** NIDO tal como sale de fábrica. */
export const OFFICIAL_LOOK: MascotLook = Object.freeze({
  outfit: "knit-sage",
  hat: "felt-cream",
  object: "none",
  face: "smile",
  sprout: "leaves",
  extra: "none",
  light: "amber",
  eyes: "amber",
  wool: "cream",
  scene: "none",
});

/**
 * Los complementos: lo que no viene con la app y se descarga aparte, en un paquete
 * que se puede borrar (src/ui/mascot/extras.ts). Sin el paquete, NIDO se ve con lo
 * de fábrica en esas partes y todo lo demás como lo dejaste.
 */
export const ADDON_OPTIONS: Readonly<Partial<Record<MascotPart, readonly string[]>>> = {
  hat: ["beret", "tophat", "flowercrown"],
  object: ["sunflower", "icecream", "bottle", "radio", "ball", "umbrella"],
  scene: ["meadow", "beach", "snow", "night"],
};

/** ¿Esta opción viene en el paquete de complementos? */
export const isAddon = (part: MascotPart, option: string): boolean => (ADDON_OPTIONS[part] ?? []).includes(option);

/** El aspecto que se puede enseñar: sin el paquete, cada complemento cede su sitio a lo de fábrica. */
export function wearable(look: MascotLook, addons: boolean): MascotLook {
  if (addons || !PART_ORDER.some((p) => isAddon(p, look[p]))) return look;
  const out = { ...look } as Record<MascotPart, string>;
  for (const p of PART_ORDER) if (isAddon(p, look[p])) out[p] = OFFICIAL_LOOK[p];
  return out as MascotLook;
}

/** Conjuntos ya combinados: ropa, sombrero, lo que lleva y su cara. Lo demás se queda como esté. */
export const MASCOT_SETS = {
  home: { outfit: "knit-sage", hat: "felt-cream", object: "none", face: "smile", extra: "none" },
  explorer: { outfit: "ranger-khaki", hat: "ranger", object: "map", face: "cheerful", extra: "none" },
  winter: { outfit: "knit-sage", hat: "beanie-rust", object: "mug", face: "joyful", extra: "none" },
  garden: { outfit: "overalls-denim", hat: "straw", object: "plant", face: "smile", extra: "none" },
  rescue: { outfit: "rescue-red", hat: "helmet", object: "firstaid", face: "brave", extra: "none" },
  reader: { outfit: "knit-mustard", hat: "acorn", object: "book", face: "smile", extra: "glasses" },
  music: { outfit: "hoodie-blue", hat: "headphones", object: "none", face: "joyful", extra: "none" },
  detective: { outfit: "hoodie-green", hat: "cap-forest", object: "magnifier", face: "surprised", extra: "none" },
  notes: { outfit: "puffer-forest", hat: "mushroom", object: "notebook", face: "curious", extra: "none" },
  kitchen: { outfit: "apron-linen", hat: "chef", object: "spoon", face: "wink", extra: "none" },
  rain: { outfit: "raincoat-yellow", hat: "rain", object: "compass", face: "wink", extra: "none" },
  night: { outfit: "pajamas-night", hat: "nightcap", object: "lantern", face: "sleepy", extra: "none" },
  holidays: { outfit: "knit-cherry", hat: "santa", object: "gift", face: "cheerful", extra: "none" },
} as const satisfies Record<string, Pick<MascotLook, "outfit" | "hat" | "object" | "face" | "extra">>;

export type MascotSet = keyof typeof MASCOT_SETS;
export const SET_ORDER = Object.keys(MASCOT_SETS) as MascotSet[];

export const wearSet = (look: MascotLook, set: MascotSet): MascotLook => ({ ...look, ...MASCOT_SETS[set] });
export const wearsSet = (look: MascotLook, set: MascotSet): boolean => sameLook(look, wearSet(look, set));

/** «knit-sage» → la prenda y su color. */
export function splitOption(option: string): { kind: string; color: string | null } {
  const i = option.indexOf("-");
  return i < 0 ? { kind: option, color: null } : { kind: option.slice(0, i), color: option.slice(i + 1) };
}

/** Lo guardado puede venir de otra versión o estar dañado: lo que no exista vuelve a lo de fábrica. */
export function readLook(raw: unknown): MascotLook {
  const saved = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const part of PART_ORDER) {
    const options = MASCOT_PARTS[part] as readonly string[];
    out[part] = options.includes(saved[part] as string) ? (saved[part] as string) : OFFICIAL_LOOK[part];
  }
  return out as MascotLook;
}

export function sameLook(a: MascotLook, b: MascotLook): boolean {
  return PART_ORDER.every((p) => a[p] === b[p]);
}

export const isOfficial = (look: MascotLook): boolean => sameLook(look, OFFICIAL_LOOK);

/** Clave corta y estable del aspecto, para reutilizar lo ya pintado. */
export const lookKey = (look: MascotLook): string => PART_ORDER.map((p) => (MASCOT_PARTS[p] as readonly string[]).indexOf(look[p])).join(".");

/** «Sorpréndeme»: siempre sale uno distinto del que lleva puesto. */
/** `addons`: si están los complementos, también los elige. El lugar no lo cambia: es dónde está, no lo que lleva. */
export function surpriseLook(current: MascotLook, random: () => number = Math.random, addons = false): MascotLook {
  for (let tries = 0; tries < 8; tries++) {
    const next = {} as Record<MascotPart, string>;
    for (const part of PART_ORDER) {
      if (part === "scene") {
        next[part] = current.scene;
        continue;
      }
      const options = (MASCOT_PARTS[part] as readonly string[]).filter((o) => addons || !isAddon(part, o));
      next[part] = options[Math.min(options.length - 1, Math.floor(random() * options.length))];
    }
    if (!sameLook(next as MascotLook, current)) return next as MascotLook;
  }
  const order = MASCOT_PARTS.outfit;
  return { ...current, outfit: order[(order.indexOf(current.outfit) + 1) % order.length] };
}

// ---------- la cara ----------

/** Las caras que se eligen, y las que pone solo cuando toca (dormido, un problema). */
export type MascotFace = MascotLook["face"] | "sad";

interface Brow {
  /** Cuánto sube (en la cuadrícula de 720) y cuánto gira, en grados. */
  up: number;
  turn: number;
}
/** Un ojo abierto (vidrio, pupila y brillos) o dibujado de una pieza. */
export type EyeState = "open" | "happy" | "closed" | "star" | "heart";

export interface FaceSpec {
  left: EyeState;
  right: EyeState;
  mouth: "smile" | "open" | "small" | "side" | "tongue" | "sleep" | "sad";
  brows?: { left: Brow; right: Brow };
  /** Hacia dónde mira en reposo, de -1 a 1: las pupilas se corren dentro del ojo. */
  gaze?: { x: number; y: number };
  /** El tamaño de los ojos y el de la pupila: grandes con pupila chica, de asombro. */
  eyes?: number;
  pupils?: number;
}

export const FACES: Readonly<Record<MascotFace, FaceSpec>> = {
  smile: { left: "open", right: "open", mouth: "smile" },
  cheerful: { left: "open", right: "open", mouth: "open", pupils: 1.06 },
  joyful: { left: "happy", right: "happy", mouth: "open" },
  wink: { left: "open", right: "happy", mouth: "tongue" },
  curious: { left: "open", right: "open", mouth: "side", gaze: { x: 0.7, y: -0.75 }, brows: { left: { up: -1, turn: 0 }, right: { up: 6, turn: -6 } } },
  playful: { left: "open", right: "open", mouth: "side", gaze: { x: 0.95, y: 0.15 }, brows: { left: { up: -3, turn: 8 }, right: { up: 6, turn: -4 } } },
  brave: { left: "open", right: "open", mouth: "side", brows: { left: { up: -5, turn: 15 }, right: { up: -5, turn: -15 } } },
  surprised: { left: "open", right: "open", mouth: "small", eyes: 1.08, pupils: 0.8, brows: { left: { up: 6, turn: -3 }, right: { up: 6, turn: 3 } } },
  starry: { left: "star", right: "star", mouth: "open" },
  loving: { left: "heart", right: "heart", mouth: "smile" },
  sleepy: { left: "closed", right: "closed", mouth: "sleep" },
  sad: { left: "open", right: "open", mouth: "sad", gaze: { x: 0, y: 0.55 }, pupils: 1.08, brows: { left: { up: 3, turn: -17 }, right: { up: 3, turn: 17 } } },
};

/** Cuánto se corre cada cosa de la cara al mirar a un lado, en la cuadrícula de 720: la cabeza gira poco; las pupilas, más. */
export const REACH = { face: { x: 3, y: 2 }, mouth: { x: 4, y: 2 }, shines: { x: 4.5, y: 3.5 }, pupils: { x: 10, y: 9 } } as const;

// ---------- las capas ----------

/** Del brazo caído al brazo en alto: las posturas pintadas por las que pasa, en orden. */
export const RAISING = ["rest", "lift1", "lift2", "lift3", "up"] as const;
export type Raised = Exclude<(typeof RAISING)[number], "rest">;
/** Las posturas de cada brazo; delante, sujeta algo con las dos manos. */
export type ArmPose = (typeof RAISING)[number] | "front";
export type Side = "left" | "right";

/** Con qué se mueve cada pieza. */
export type LayerGroup = "sprout" | "body" | "face" | "eyes" | "pupils" | "shines" | "brow-left" | "brow-right" | "mouth" | "chest" | "hat" | "held" | `arm-${Side}` | `arm-${Side}-${Raised}` | `shade-${Side}`;

/** Objetos que se sujetan con las dos manos. */
export const TWO_HANDED: ReadonlySet<string> = new Set(["map", "book"]);
/** Prendas de manga corta: se ve más brazo. */
const SHORT_SLEEVES: ReadonlySet<string> = new Set(["overalls", "apron"]);
/** Sin nada que dé sombra en la frente. */
// La corona de flores va ceñida y deja la cabeza al aire: ni forro detrás ni sombra de ala en la frente.
const BARE_HEAD: ReadonlySet<string> = new Set(["none", "headphones", "flowercrown"]);

function arm(look: MascotLook, side: Side, pose: ArmPose): string[] {
  const { kind } = splitOption(look.outfit);
  const hand = `hand-${look.wool}`;
  if (kind === "scarf") return [`${hand}-bare-${pose}-${side}`];
  // La mano entera va por debajo de la manga, y la parte que asoma, por encima.
  return [`${hand}-under-${pose}-${side}`, `sleeve-${look.outfit}-${pose}-${side}`, `${hand}-${SHORT_SLEEVES.has(kind) ? "short" : "long"}-${pose}-${side}`];
}

/**
 * Las piezas de un aspecto, de atrás adelante, con el grupo que las mueve.
 * `raised`: qué brazos podrán levantarse; sus piezas van también, escondidas.
 */
export function layersOf(look: MascotLook, face: MascotFace = look.face, raised: readonly Side[] = []): Array<{ name: string; group: LayerGroup }> {
  const L: Array<{ name: string; group: LayerGroup }> = [];
  const add = (name: string, group: LayerGroup) => L.push({ name, group });
  const f = FACES[face];
  const eyes = (["left", "right"] as const).filter((side) => f[side] === "open");
  // El brazo que se levanta pasa por detrás del cuerpo: el hombro queda tapado y, gire lo que gire, no se despega.
  for (const side of raised) for (const pose of RAISING) if (pose !== "rest") for (const n of arm(look, side, pose)) add(n, `arm-${side}-${pose}`);
  add(`sprout-${look.sprout}`, "sprout");
  if (!BARE_HEAD.has(look.hat)) add(`back-${look.hat}`, "hat");
  add(`body-${look.wool}`, "body");
  if (!BARE_HEAD.has(look.hat)) add("shade-hat", "body");
  add("cheeks", "face");
  for (const side of ["left", "right"] as const) if (f[side] !== "open") add(`lids-${f[side]}-${side}`, "face");
  for (const side of eyes) add(`eyes-${look.eyes}-${side}`, "eyes");
  for (const side of eyes) add(`pupils-${side}`, "pupils");
  for (const side of eyes) add(`shines-${side}`, "shines");
  if (look.extra === "glasses") add("extra-glasses", "face");
  // Las cejas, por encima de los lentes: sin ellas la cara no dice lo mismo.
  if (f.brows) for (const side of ["left", "right"] as const) add(`brows-${side}`, `brow-${side}`);
  add(`mouth-${f.mouth}`, "mouth");
  add(`outfit-${look.outfit}`, "body");
  add(`light-${look.light}`, "chest");
  if (look.extra === "neckwarmer") add("extra-neckwarmer", "body");
  if (look.hat !== "none") add(`hat-${look.hat}`, "hat");
  const both = TWO_HANDED.has(look.object);
  const pose: ArmPose = both ? "front" : "rest";
  for (const side of ["left", "right"] as const) {
    add(`shade-arm-${pose}-${side}`, `shade-${side}`);
    for (const n of arm(look, side, pose)) add(n, `arm-${side}`);
  }
  if (look.object !== "none") add(`object-${look.object}`, both ? "held" : "arm-right");
  return L;
}

/** Los brazos que tiene libres para saludar o celebrar. */
export function freeArms(look: MascotLook): readonly Side[] {
  if (TWO_HANDED.has(look.object)) return [];
  return look.object === "none" ? ["left", "right"] : ["left"];
}

/** El color de cada luz: lo toma el resplandor del pecho. */
export const LIGHT_COLOR: Record<MascotLook["light"], string> = { amber: "#ffb45e", mint: "#6fe3bd", sky: "#74c0ff", rose: "#ff94b8", violet: "#b99bff" };

/** El color de muestra de cada tela en el editor. */
export const FABRIC_COLOR: Readonly<Record<string, string>> = {
  "knit-sage": "#8d9a6b", "knit-mustard": "#c7953f", "knit-cherry": "#b8423d", "knit-sky": "#7ba2c0",
  "hoodie-coral": "#cf7f69", "hoodie-blue": "#7d8fb3", "hoodie-green": "#6f9a7c", "hoodie-lilac": "#9c8dc0",
  "overalls-denim": "#5f86ab", "overalls-clay": "#b0714d", "overalls-slate": "#5c6670",
  "raincoat-yellow": "#e8ae35", "raincoat-red": "#cf5540", "raincoat-blue": "#4f7fa6",
  "ranger-khaki": "#ab8f60", "ranger-olive": "#76825a",
  "puffer-forest": "#3f6e5a", "puffer-plum": "#7a4f6a", "puffer-sand": "#c8ad87",
  "rescue-red": "#cf5538", "rescue-orange": "#e0862f",
  "pajamas-night": "#4f5c86", "pajamas-lilac": "#8d7fb5", "pajamas-mint": "#6fa593",
  "apron-linen": "#efe3cb", "apron-sage": "#a3b285",
  "scarf-sage": "#8d9a6b", "scarf-coral": "#d8806f", "scarf-honey": "#d8a340", "scarf-night": "#4b567a",
  "felt-cream": "#efe6d6", "felt-moss": "#7f8b5a", "felt-cocoa": "#9a7252",
  "beanie-rust": "#c9763f", "beanie-sage": "#8d9a6b", "beanie-night": "#4f5c86",
  "cap-forest": "#3f6e5a", "cap-coral": "#cf6f58",
};
export const WOOL_COLOR: Record<MascotLook["wool"], string> = { cream: "#efe6d6", cinnamon: "#deb88c", rose: "#f3cfc6", gray: "#bfc4c8", cocoa: "#a87d5c" };
