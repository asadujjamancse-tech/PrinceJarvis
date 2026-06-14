/**
 * =====================================================
 * FILE: planner.ts
 * PURPOSE: Multi-step task decomposition for the Jarvis agent
 * MODULE: Agent / Planner
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * When a user goal requires multiple sequential tool calls or reasoning
 * steps, the planner decomposes it into an ordered step list before
 * execution begins. This prevents the model from attempting everything
 * in one context and losing track of intermediate results.
 *
 * Usage:
 *   const plan = await createPlan(userGoal);
 *   // plan.steps is an ordered list of actions
 *   // Execute each step via the normal agentic tool loop
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { logger } from "@/lib/logger";

// =====================================================
// Types
// =====================================================

export interface PlanStep {
  step: number;
  action: string;
  tool?: string;
  rationale: string;
}

export interface Plan {
  goal: string;
  steps: PlanStep[];
  complexity: "simple" | "moderate" | "complex";
}

// =====================================================
// Complexity detection — regex only, zero latency
// =====================================================

const MULTI_STEP_SIGNALS: Array<{ pattern: RegExp; action: string; tool?: string }> = [
  { pattern: /web.?search|look\s+up|search\s+(?:for|the|online)/i, action: "Search the web", tool: "web_search" },
  { pattern: /read\s+(?:the\s+)?file|open\s+(?:the\s+)?file|parse\s+(?:the\s+)?(?:pdf|csv|doc)/i, action: "Read the file", tool: "read_file" },
  { pattern: /writ(?:e|ing)\s+(?:a\s+)?(?:file|report|essay|letter|cover)/i, action: "Write content to file", tool: "write_file" },
  { pattern: /save\s+(?:to\s+)?memory|remember\s+this/i, action: "Save to memory", tool: "save_memory" },
  { pattern: /creat(?:e|ing)\s+(?:a\s+)?(?:task|todo|reminder)/i, action: "Create a task", tool: "create_task" },
  { pattern: /creat(?:e|ing)\s+(?:a\s+)?(?:flashcard|quiz|study)/i, action: "Create flashcard", tool: "create_flashcard" },
];

const COMPLEX_CONJUNCTIONS = /\b(?:then|and\s+then|after\s+that|finally|next)\b/i;
const MULTI_CLAUSE = /[,;]\s*(?:and|then|also)\b/i;

function buildPlanFromGoal(goal: string): PlanStep[] {
  const matched: PlanStep[] = [];

  for (const sig of MULTI_STEP_SIGNALS) {
    if (sig.pattern.test(goal)) {
      matched.push({
        step: matched.length + 1,
        action: sig.action,
        tool: sig.tool,
        rationale: "Detected from goal",
      });
    }
  }

  // Always end with a synthesis/response step for multi-step plans
  if (matched.length > 0) {
    matched.push({ step: matched.length + 1, action: "Synthesise and respond", rationale: "Final answer" });
    return matched;
  }

  return [{ step: 1, action: goal, rationale: "Direct execution" }];
}

function classifyComplexity(goal: string, steps: PlanStep[]): Plan["complexity"] {
  if (steps.length >= 4) return "complex";
  if (steps.length >= 2 || COMPLEX_CONJUNCTIONS.test(goal) || MULTI_CLAUSE.test(goal)) return "moderate";
  return "simple";
}

// =====================================================
// Planner — pure regex, O(1) latency
// =====================================================

/**
 * Decomposes a user goal into steps using regex signal detection.
 * No Ollama calls — zero added latency before the first token.
 */
export function createPlan(goal: string): Plan {
  const steps = buildPlanFromGoal(goal);
  const complexity = classifyComplexity(goal, steps);

  logger.info("planner", "Plan created", { goal: goal.slice(0, 60), steps: steps.length, complexity });

  return { goal, steps, complexity };
}

/**
 * Formats a plan as a readable string for injecting into the system prompt
 * or displaying in the UI before execution begins.
 */
export function formatPlan(plan: Plan): string {
  if (plan.steps.length <= 1) return "";
  const lines = plan.steps.map(
    (s) => `${s.step}. ${s.action}${s.tool ? ` (using ${s.tool})` : ""}`,
  );
  return `My plan for this goal:\n${lines.join("\n")}`;
}
