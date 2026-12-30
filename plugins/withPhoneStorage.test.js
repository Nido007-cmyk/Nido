// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const { showPhoneStorage } = createRequire(import.meta.url)("./withPhoneStorage.js");

const ACTIVITY = `package team.nido.app

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}
`;

describe("la lista de carpetas en Android 7", () => {
  it("pide el almacenamiento del teléfono, dentro de la clase y una sola vez", () => {
    const out = showPhoneStorage(ACTIVITY);
    expect(out).toContain('intent.putExtra("android.content.extra.SHOW_ADVANCED", true)');
    expect(out).toContain("super.startActivityForResult(intent, requestCode, options)");
    expect(out.trimEnd().endsWith("}\n}")).toBe(true);
    expect(out.split("{").length).toBe(out.split("}").length);
    expect(showPhoneStorage(out)).toBe(out);
  });

  it("si la plantilla no es la conocida, para la compilación", () => {
    expect(() => showPhoneStorage("nada")).toThrow();
  });
});
