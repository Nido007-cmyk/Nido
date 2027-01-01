/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { existsSync, readFileSync } from "node:fs";
import nacl from "tweetnacl";
import { describe, expect, it } from "vitest";
import { isNewer, latestVersionMessage, readLatestVersion, releaseUrl } from "./latestVersion";

const keys = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
const PUB = Buffer.from(keys.publicKey).toString("base64");
const file = (v: { latestAppVersion: string; tag: string }, over: object = {}) =>
  JSON.stringify({ ...v, signature: Buffer.from(nacl.sign.detached(new TextEncoder().encode(latestVersionMessage(v)), keys.secretKey)).toString("base64"), ...over });
const V = { latestAppVersion: "0.1.165", tag: "v0.1.165-alpha" };

describe("latest-version.json", () => {
  it("compara por números, no por letras", () => {
    expect(isNewer("0.1.165", "0.1.164")).toBe(true);
    expect(isNewer("0.1.100", "0.1.99")).toBe(true);
    expect(isNewer("0.2.0", "0.1.999")).toBe(true);
    for (const [a, b] of [["0.1.164", "0.1.164"], ["0.1.163", "0.1.164"], ["", "0.1.1"], ["0.1", "0.0.1"], ["nueva", "0.1.1"], ["0.1.165", ""]]) expect(isNewer(a, b), `${a} ${b}`).toBe(false);
  });
  it("con su firma, se lee y lleva a la página de esa release", () => {
    expect(readLatestVersion(file(V), PUB)).toEqual(V);
    expect(releaseUrl(V.tag)).toBe("https://github.com/Nido007-cmyk/Nido/releases/tag/v0.1.165-alpha");
  });
  it("sin el campo, cambiado, con otra clave o mal hecho, no vale", () => {
    const bad = [
      JSON.stringify({ tag: V.tag }), "{}", "null", "", "<html>404</html>",
      file(V, { latestAppVersion: undefined }), file(V, { latestAppVersion: "9.9.9", tag: "v9.9.9" }), file(V, { signature: "" }), file(V, { signature: "AAAA" }),
      file({ latestAppVersion: "0.1.165", tag: "v0.1.166-alpha" }), file({ latestAppVersion: "0.1.165", tag: "v0.1.165-../../otro" }), file(V) + " ".repeat(3000),
    ];
    for (const t of bad) expect(readLatestVersion(t, PUB), t.slice(0, 60)).toBeNull();
    expect(readLatestVersion(file(V))).toBeNull(); // firmado, pero no por la casa
  });
  it("el firmador y la app firman y leen la misma frase", () => {
    const script = readFileSync(new URL("../../scripts/sign-latest-version.mjs", import.meta.url), "utf8");
    expect(script).toContain("`nido-latest-app-version:1\\n${v.latestAppVersion}\\n${v.tag}`");
  });
  it("si el repositorio ya lo trae, está firmado por la casa", () => {
    const p = new URL("../../latest-version.json", import.meta.url);
    if (existsSync(p)) expect(readLatestVersion(readFileSync(p, "utf8"))).not.toBeNull();
  });
});
