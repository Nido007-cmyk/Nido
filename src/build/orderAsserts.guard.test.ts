/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { at } from "../testing/at";

const ROOT = join(__dirname, "..", "..");

it("ninguna prueba de orden pasa en verde si lo que ordena desaparece (usa at, no indexOf)", () => {
  const bad: string[] = [];
  for (const dir of ["src", "plugins", "scripts"]) {
    for (const f of readdirSync(join(ROOT, dir), { recursive: true }) as string[]) {
      if (!/\.test\.(tsx?|m?js)$/.test(f)) continue;
      readFileSync(join(ROOT, dir, f), "utf8").split("\n").forEach((l, i) => {
        if (/expect\(.*\.indexOf\(.*\)\.toBeLessThan/.test(l)) bad.push(`${dir}/${f}:${i + 1}`);
      });
    }
  }
  expect(bad).toEqual([]);
});

it("at encuentra, y falla si no está", () => {
  expect(at("abc", "b")).toBe(1);
  expect(at(["x", "y"], "y")).toBe(1);
  expect(() => at("abc", "z")).toThrow("No aparece: z");
});

it("lo compartido no vuelve a entrar al reabrir NIDO desde Recientes", () => {
  const kt = readFileSync(join(ROOT, "modules/nido-launch/android/src/main/java/expo/modules/nidolaunch/NidoLaunchModule.kt"), "utf8");
  const capture = kt.slice(at(kt, "fun capture("), at(kt, "fun launchIntent("));
  expect(at(capture, "FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return false")).toBeLessThan(at(capture, "Intent.ACTION_SEND"));
});
