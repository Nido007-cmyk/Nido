/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * M-08 y P-07 (2026-12-21): cada README nombraba la versión «actual» de la
 * otra app, y a la siguiente publicación quedaba en falso. El enlace va a la
 * página de versiones; la versión concreta la dice cada repositorio de lo suyo.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SIBLING = "Nido008";

describe("los README no fijan la versión de la app hermana", () => {
  it.each(["README.md", "README.es.md"])("%s", (name) => {
    const text = readFileSync(name, "utf8");
    expect(text).toContain(`https://github.com/Nido007-cmyk/${SIBLING}/releases`);
    expect(text).not.toMatch(new RegExp(`${SIBLING}/releases/tag/`));
  });
});
