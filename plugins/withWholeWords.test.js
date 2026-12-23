// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { pointThemeAtStyle, writeStyles } = require("./withWholeWords.js");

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
