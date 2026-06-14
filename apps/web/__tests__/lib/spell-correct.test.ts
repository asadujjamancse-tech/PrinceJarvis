/**
 * =====================================================
 * FILE: spell-correct.test.ts
 * PURPOSE: Unit tests for the spell correction preprocessing module
 * =====================================================
 */

import { describe, it, expect } from "vitest";
import { correctSpelling } from "@/lib/preprocessing/spell-correct";

describe("correctSpelling", () => {
  // ── Basic corrections ──────────────────────────────────────────────────────

  it("corrects a single misspelled word", () => {
    const result = correctSpelling("lern");
    expect(result.corrected).toBe("learn");
    expect(result.wasModified).toBe(true);
    expect(result.corrections).toHaveLength(1);
    expect(result.corrections[0]).toEqual({ original: "lern", corrected: "learn" });
  });

  it("corrects known examples: scatch → scratch", () => {
    expect(correctSpelling("scatch").corrected).toBe("scratch");
  });

  it("corrects known examples: algoritm → algorithm", () => {
    expect(correctSpelling("algoritm").corrected).toBe("algorithm");
  });

  it("corrects known examples: teh → the", () => {
    expect(correctSpelling("teh").corrected).toBe("the");
  });

  it("corrects known examples: recieve → receive", () => {
    expect(correctSpelling("recieve").corrected).toBe("receive");
  });

  // ── Multi-word sentences ───────────────────────────────────────────────────

  it("corrects a misspelling in a sentence", () => {
    const result = correctSpelling("I want to lern programming");
    expect(result.corrected).toBe("I want to learn programming");
    expect(result.wasModified).toBe(true);
  });

  it("corrects multiple misspellings in one sentence", () => {
    const result = correctSpelling("the algoritm has a probelm");
    expect(result.corrected).toBe("the algorithm has a problem");
    expect(result.corrections).toHaveLength(2);
  });

  // ── Capitalisation preservation ────────────────────────────────────────────

  it("preserves title case on correction", () => {
    const result = correctSpelling("Recieve");
    expect(result.corrected).toBe("Receive");
  });

  it("preserves ALL CAPS on correction", () => {
    const result = correctSpelling("ALGORITM");
    expect(result.corrected).toBe("ALGORITHM");
  });

  it("preserves lowercase on correction", () => {
    const result = correctSpelling("recieve");
    expect(result.corrected).toBe("receive");
  });

  // ── No-op cases ────────────────────────────────────────────────────────────

  it("returns unchanged text when there are no misspellings", () => {
    const result = correctSpelling("Hello, how are you today?");
    expect(result.wasModified).toBe(false);
    expect(result.corrected).toBe("Hello, how are you today?");
    expect(result.corrections).toHaveLength(0);
  });

  it("passes through punctuation unchanged", () => {
    const result = correctSpelling("algoritm! recieve?");
    expect(result.corrected).toBe("algorithm! receive?");
  });

  it("handles empty string", () => {
    const result = correctSpelling("");
    expect(result.corrected).toBe("");
    expect(result.wasModified).toBe(false);
  });

  // ── Original is always preserved ──────────────────────────────────────────

  it("always preserves the original text in the result", () => {
    const input = "I want to lern";
    const result = correctSpelling(input);
    expect(result.original).toBe(input);
  });

  // ── Common programming terms ───────────────────────────────────────────────

  it("corrects common programming misspellings", () => {
    expect(correctSpelling("funtion").corrected).toBe("function");
    expect(correctSpelling("databse").corrected).toBe("database");
    expect(correctSpelling("interfce").corrected).toBe("interface");
    expect(correctSpelling("dependancy").corrected).toBe("dependency");
  });
});
