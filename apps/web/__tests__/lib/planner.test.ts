/**
 * =====================================================
 * FILE: planner.test.ts
 * PURPOSE: Unit tests for multi-step planner utilities
 * =====================================================
 */

import { describe, it, expect } from "vitest";
import { formatPlan } from "@/lib/agents/planner";
import type { Plan } from "@/lib/agents/planner";

describe("formatPlan", () => {
  it("returns empty string for single-step plans", () => {
    const plan: Plan = {
      goal: "say hello",
      complexity: "simple",
      steps: [{ step: 1, action: "Say hello", rationale: "trivial" }],
    };
    expect(formatPlan(plan)).toBe("");
  });

  it("formats multi-step plan with step numbers", () => {
    const plan: Plan = {
      goal: "research and write",
      complexity: "moderate",
      steps: [
        { step: 1, action: "Search the web", tool: "web_search", rationale: "gather info" },
        { step: 2, action: "Write report", rationale: "synthesise" },
      ],
    };
    const text = formatPlan(plan);
    expect(text).toContain("1.");
    expect(text).toContain("2.");
    expect(text).toContain("web_search");
    expect(text).toContain("Write report");
  });

  it("includes tool name in parentheses when present", () => {
    const plan: Plan = {
      goal: "read a file",
      complexity: "simple",
      steps: [
        { step: 1, action: "Read file", tool: "read_file", rationale: "needed" },
        { step: 2, action: "Summarise", rationale: "needed" },
      ],
    };
    const text = formatPlan(plan);
    expect(text).toMatch(/read_file/);
    expect(text).not.toMatch(/\(undefined\)/);
  });
});
