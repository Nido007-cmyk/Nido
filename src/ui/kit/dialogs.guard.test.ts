/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({ Platform: { OS: "android", select: (o: { android?: unknown; default?: unknown }) => o.android ?? o.default }, StyleSheet: { hairlineWidth: 1 }, useColorScheme: () => "light" }));
vi.mock("nido-secure-dialog", () => ({ setDialogStyle: () => {} }));
vi.mock("../theme/ThemeContext", () => ({ useTheme: () => ({ themeId: "daylight", fontScale: "standard" }) }));

import { dialogStyle } from "./dialogStyle";
import { kitColors, kitText } from "./theme";

const ROOT = join(__dirname, "..", "..", "..");

describe("un solo aspecto para diálogos e interruptores", () => {
  it("nadie usa el Alert ni el interruptor de Android: los de la app están en el kit", () => {
    const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "src/*.ts", "src/*.tsx", "App.tsx"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n");
    const bad = files.filter((f) => !/\.test\.tsx?$/.test(f) && f !== "src/ui/kit/alert.tsx" && existsSync(join(ROOT, f)) && /import \{[^}]*\b(Alert|Switch)\b[^}]*\} from "react-native"/.test(readFileSync(join(ROOT, f), "utf8")));
    expect(bad).toEqual([]);
  });

  it("el diálogo nativo recibe el tema entero, y sus letras están en el APK", () => {
    const kotlin = readFileSync(join(ROOT, "modules/nido-secure-dialog/android/src/main/java/expo/modules/nidosecuredialog/NidoDialogView.kt"), "utf8");
    const wanted = [...kotlin.matchAll(/(?:color|number)\(values, "(\w+)"\)|values\["(\w+)"\]/g)].map((m) => m[1] ?? m[2]).sort();
    for (const id of ["daylight", "nightgarden"] as const) {
      const style = dialogStyle({ c: kitColors(id), dark: id === "nightgarden", text: (r) => kitText(r, "large"), shadow: () => ({}) });
      expect(Object.keys(style).sort()).toEqual(wanted);
      for (const v of Object.values(style) as Array<string | number>) expect(typeof v === "number" ? v > 0 : /^#[0-9A-F]{6}$/i.test(v) || existsSync(join(ROOT, "assets/fonts", `${v}.ttf`)), String(v)).toBe(true);
    }
  });
});
