/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { cosineSimilarity, embeddingCompatibility, EMBEDDING_COMPAT_FLOOR } from "./embeddingCompat";

/** A unit vector at `angle` radians from [1, 0]: its cosine against [1, 0] is cos(angle). */
const atAngle = (angle: number): [number, number] => [Math.cos(angle), Math.sin(angle)];

describe("cosineSimilarity", () => {
  it("is 1 for identical vectors, 0 for orthogonal, -1 for opposite", () => {
    expect(cosineSimilarity([3, 4], [3, 4])).toBeCloseTo(1, 12);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBe(-1);
  });

  it("is scale-invariant and exact on integer vectors", () => {
    // cos between [1,0] and [24,7] is exactly 24/25.
    expect(cosineSimilarity([1, 0], [24, 7])).toBe(0.96);
    expect(cosineSimilarity([2, 0], [48, 14])).toBe(0.96);
  });

  it("is NaN on mismatched, empty, zero or non-finite vectors", () => {
    expect(cosineSimilarity([1, 0], [1, 0, 0])).toBeNaN();
    expect(cosineSimilarity([], [])).toBeNaN();
    expect(cosineSimilarity([0, 0], [1, 0])).toBeNaN();
    expect(cosineSimilarity([1, NaN], [1, 0])).toBeNaN();
  });
});

describe("embeddingCompatibility — the engine-upgrade gate", () => {
  it("the floor is the recorded 0.99988", () => {
    expect(EMBEDDING_COMPAT_FLOOR).toBe(0.99988);
  });

  it("identical embeddings pass, with min and mean at 1", () => {
    const probes = [[1, 0], [0.3, 0.9, -0.2], [5, 5]];
    const r = embeddingCompatibility(probes, probes);
    expect(r.ok).toBe(true);
    expect(r.probes).toBe(3);
    expect(r.minCosine).toBeCloseTo(1, 12);
    expect(r.meanCosine).toBeCloseTo(1, 12);
  });

  it("a small rotation still passes; a bigger one fails, and the worst probe is named", () => {
    // cos(0.01) ≈ 0.99995 clears the floor; cos(0.02) ≈ 0.99980 does not.
    const baseline = [[1, 0], [1, 0], [1, 0]];
    const candidate = [atAngle(0.005), atAngle(0.01), atAngle(0.02)];
    const r = embeddingCompatibility(baseline, candidate);
    expect(r.ok).toBe(false);
    expect(r.worstProbe).toBe(2);
    expect(r.minCosine).toBeCloseTo(Math.cos(0.02), 10);
    expect(r.meanCosine).toBeGreaterThan(r.minCosine);
    expect(embeddingCompatibility(baseline.slice(0, 2), candidate.slice(0, 2)).ok).toBe(true);
  });

  it("the floor is a per-probe minimum, not a mean: one bad probe fails the gate", () => {
    const r = embeddingCompatibility([[1, 0], [1, 0]], [atAngle(0.001), [0, 1]], 0.9);
    expect(r.meanCosine).toBeGreaterThan(0.49);
    expect(r.ok).toBe(false);
    expect(r.worstProbe).toBe(1);
  });

  it("a custom floor is honoured exactly at the boundary", () => {
    // cos = 0.96 exactly: passes a 0.96 floor, fails a 0.97 one.
    expect(embeddingCompatibility([[1, 0]], [[24, 7]], 0.96).ok).toBe(true);
    expect(embeddingCompatibility([[1, 0]], [[24, 7]], 0.97).ok).toBe(false);
  });

  it("fails closed on empty, mismatched or non-finite input", () => {
    expect(embeddingCompatibility([], []).ok).toBe(false);
    expect(embeddingCompatibility([[1, 0]], []).ok).toBe(false);
    expect(embeddingCompatibility([[1, 0]], [[1, 0, 0]]).ok).toBe(false);
    expect(embeddingCompatibility([[1, 0]], [[NaN, 0]]).ok).toBe(false);
    expect(embeddingCompatibility([[0, 0]], [[1, 0]]).ok).toBe(false);
  });
});
