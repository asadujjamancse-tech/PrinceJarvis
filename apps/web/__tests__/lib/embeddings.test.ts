/**
 * =====================================================
 * FILE: embeddings.test.ts
 * PURPOSE: Unit tests for cosine similarity and serialization
 * =====================================================
 */

import { describe, it, expect } from "vitest";
import {
  cosineSimilarity,
  serializeEmbedding,
  deserializeEmbedding,
} from "@/lib/memory/embeddings";

describe("cosineSimilarity", () => {
  it("returns 1 for identical vectors", () => {
    const v = [1, 0, 0];
    expect(cosineSimilarity(v, v)).toBeCloseTo(1, 5);
  });

  it("returns 0 for orthogonal vectors", () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
  });

  it("returns -1 for opposite vectors", () => {
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 5);
  });

  it("returns 0 for mismatched length vectors", () => {
    expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(0);
  });

  it("returns 0 for zero-magnitude vectors", () => {
    expect(cosineSimilarity([0, 0], [1, 0])).toBe(0);
  });
});

describe("embedding serialization", () => {
  it("round-trips a float array", () => {
    const vec = [0.1, -0.5, 0.9, 1.0];
    const serialized = serializeEmbedding(vec);
    const deserialized = deserializeEmbedding(serialized);
    expect(deserialized).toEqual(vec);
  });

  it("returns null for null input", () => {
    expect(deserializeEmbedding(null)).toBeNull();
  });

  it("returns null for invalid JSON", () => {
    expect(deserializeEmbedding("not-json")).toBeNull();
  });

  it("returns null for non-array JSON", () => {
    expect(deserializeEmbedding('{"key":"value"}')).toBeNull();
  });
});
