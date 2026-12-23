/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import PROBES from "../rag/embeddingProbes.json";
import {
  DEVICE_PROBE_ENGINE,
  embedProbeOutput,
  embedProbeResultName,
  parseEmbedProbeRequest,
  validProbes,
} from "./embedProbeRequest.pure";

describe("captura de sondas en el teléfono (auditoría de la 0.1.143)", () => {
  it("lee una petición válida, con prefijo por defecto vacío", () => {
    expect(parseEmbedProbeRequest('{"requestId":"req-1"}')).toEqual({ requestId: "req-1", prefix: "" });
    expect(parseEmbedProbeRequest('{"requestId":"req-1","prefix":"passage: "}')).toEqual({
      requestId: "req-1",
      prefix: "passage: ",
    });
  });

  it("rechaza peticiones malformadas", () => {
    expect(() => parseEmbedProbeRequest("[]")).toThrow();
    expect(() => parseEmbedProbeRequest('{"requestId":"../x"}')).toThrow();
    expect(() => parseEmbedProbeRequest('{"requestId":"ok","prefix":5}')).toThrow();
    expect(() => parseEmbedProbeRequest('{"requestId":"ok","prefix":"a\\nb"}')).toThrow();
    expect(() => parseEmbedProbeRequest(`{"requestId":"ok","prefix":"${"x".repeat(33)}"}`)).toThrow();
  });

  it("el nombre del resultado no puede salirse de files/eval/", () => {
    expect(embedProbeResultName("req-1")).toBe("embed-probes-req-1.json");
    expect(() => embedProbeResultName("../../x")).toThrow();
  });

  it("el conjunto sonda fijo es válido", () => {
    expect(validProbes(PROBES)).toBe(true);
    expect(validProbes([])).toBe(false);
    expect(validProbes(["a", ""])).toBe(false);
  });

  it("la salida declara modelo por SHA-256, prefijo y motor llama.rn", () => {
    const out = embedProbeOutput("ab12", "passage: ", [Float32Array.from([1, 0]), [0.5, 0.5]]);
    expect(out).toEqual({ model: "sha256:ab12", prefix: "passage: ", engine: DEVICE_PROBE_ENGINE, vectors: [[1, 0], [0.5, 0.5]] });
    expect(DEVICE_PROBE_ENGINE).toBe("llama.rn");
  });

  it("sin modelo cargado no hay captura (fail-closed)", () => {
    expect(() => embedProbeOutput(null, "", [[1]])).toThrow();
  });
});
