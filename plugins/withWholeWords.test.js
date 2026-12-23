// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { measureAgainOnNewScreen, pointThemeAtStyle, writeStyles } = require("./withWholeWords.js");

describe("withWholeWords: la última palabra se ve en Android 15", () => {
  it("apaga useBoundsForWidth solo donde existe (API 35), con el mismo estilo de base", () => {
    const dir = mkdtempSync(join(tmpdir(), "whole-words-"));
    writeStyles(dir);
    const old = readFileSync(join(dir, "values/nido_text.xml"), "utf8");
    const v35 = readFileSync(join(dir, "values-v35/nido_text.xml"), "utf8");
    rmSync(dir, { recursive: true });
    expect(old).not.toContain("useBoundsForWidth\"");
    expect(v35).toContain('<item name="android:useBoundsForWidth">false</item>');
    for (const x of [old, v35]) expect(x).toContain('<style name="NidoTextView" parent="android:Widget.Material.TextView">');
  });

  it("el tema de la app lo usa, una sola vez aunque se aplique dos", () => {
    const styles = { resources: { style: [{ $: { name: "AppTheme", parent: "Theme.EdgeToEdge" }, item: [{ $: { name: "colorPrimary" }, _: "#fff" }] }] } };
    pointThemeAtStyle(pointThemeAtStyle(styles));
    const items = styles.resources.style[0].item;
    expect(items.filter((i) => i.$.name === "android:textViewStyle").map((i) => i._)).toEqual(["@style/NidoTextView"]);
    expect(items).toHaveLength(2);
  });

  it("si la plantilla ya no trae AppTheme, la compilación se para", () => {
    expect(() => pointThemeAtStyle({ resources: { style: [] } })).toThrow("AppTheme");
  });
});

describe("withWholeWords: con otra pantalla los textos se miden de nuevo", () => {
  const ACTIVITY = `package team.nido.app

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}
`;

  it("entra en MainActivity una sola vez, sin tocar lo demás", () => {
    const out = measureAgainOnNewScreen(ACTIVITY);
    expect(measureAgainOnNewScreen(out)).toBe(out);
    expect(out.match(/override fun attachBaseContext/g)).toHaveLength(1);
    // La primera pantalla que ve el proceso sale tal cual: ni una letra cambia.
    expect(out).toMatch(/if \(turn == 0\) \{\s+super\.attachBaseContext\(newBase\)\s+return/);
    const lines = ACTIVITY.split("\n");
    let at = 0;
    for (const line of out.split("\n")) if (line === lines[at]) at++;
    expect(at).toBe(lines.length);
  });

  it("la pizca se nota en la clave de React Native, que no distingue menos de 0,005, y no a la vista", () => {
    const { step, turns } = /\+ (?<step>0\.\d+)f \* \(1 \+ \(turn - 1\) % (?<turns>\d)\)/.exec(measureAgainOnNewScreen(ACTIVITY)).groups;
    expect(Number(step)).toBeGreaterThan(0.005);
    expect(Number(step) * Number(turns)).toBeLessThan(0.03);
    const eps = readFileSync("node_modules/react-native/ReactCommon/react/utils/FloatComparison.h", "utf8");
    expect(Number(/kDefaultEpsilon = ([\d.]+)/.exec(eps)[1])).toBe(0.005);
  });

  it("React Native sigue guardando esas medidas sin los píxeles por punto: si un día los apunta, esto sobra", () => {
    const key = /class TextMeasureCacheKey final \{([\s\S]*?)\};/.exec(readFileSync("node_modules/react-native/ReactCommon/react/renderer/textlayoutmanager/TextMeasureCache.h", "utf8"))[1];
    expect(key).toContain("attributedString");
    expect(key).not.toMatch(/pointScaleFactor|density/i);
  });

  it("si la plantilla cambia, la compilación se para", () => {
    expect(() => measureAgainOnNewScreen("class Otra {\n}")).toThrow("MainActivity");
    expect(() => measureAgainOnNewScreen(ACTIVITY.replace("override fun onCreate", "override fun attachBaseContext(b: Context) {}\n  override fun onCreate"))).toThrow("attachBaseContext");
  });
});
