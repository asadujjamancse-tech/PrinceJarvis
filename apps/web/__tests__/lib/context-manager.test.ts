/**
 * =====================================================
 * FILE: context-manager.test.ts
 * PURPOSE: Unit tests for the context window manager
 * =====================================================
 */

import { describe, it, expect } from "vitest";
import { estimateTokens } from "@/lib/conversation/context-manager";

describe("estimateTokens", () => {
  it("returns 0 for empty string", () => {
    expect(estimateTokens("")).toBe(0);
  });

  it("estimates tokens proportional to character count", () => {
    const text = "Hello world"; // 11 chars → ceil(11 / 3.5) = 4
    expect(estimateTokens(text)).toBe(4);
  });

  it("handles long text consistently", () => {
    const text = "a".repeat(350); // 350 chars → ceil(350/3.5) = 100
    expect(estimateTokens(text)).toBe(100);
  });
});
