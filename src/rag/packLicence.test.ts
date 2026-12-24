/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { packLicenceFromMeta } from "./packLicence";

describe("packLicenceFromMeta", () => {
  it("lee la licencia, el enlace, a quién acreditar, la fuente y el día", () => {
    expect(
      packLicenceFromMeta([
        { key: "license", value: "CC BY-SA 4.0 (Wikipedia)" },
        { key: "licenseUrl", value: "https://creativecommons.org/licenses/by-sa/4.0/" },
        { key: "attribution", value: "Compiled by NIDO  from\nWikipedia." },
        { key: "source", value: "Wikipedia introductions" },
        { key: "builtAt", value: "2026-12-05T10:00:00.000Z" },
        { key: "chunks", value: "900" },
      ]),
    ).toEqual({
      license: "CC BY-SA 4.0 (Wikipedia)",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      attribution: "Compiled by NIDO from Wikipedia.",
      source: "Wikipedia introductions",
      builtDay: "2026-12-05",
    });
  });

  it("un enlace que no es https no se enseña", () => {
    expect(packLicenceFromMeta([{ key: "license", value: "MIT" }, { key: "licenseUrl", value: "javascript:alert(1)" }])).toEqual({ license: "MIT" });
    expect(packLicenceFromMeta([{ key: "licenseUrl", value: "http://example.com/x" }])).toBeNull();
  });

  it("sin nada que decir, nada", () => {
    expect(packLicenceFromMeta([])).toBeNull();
    expect(packLicenceFromMeta([{ key: "license", value: "   " }, { key: "builtAt", value: "ayer" }])).toBeNull();
  });

  it("un texto desmesurado no se enseña", () => {
    expect(packLicenceFromMeta([{ key: "attribution", value: "x".repeat(2001) }])).toBeNull();
  });
});
