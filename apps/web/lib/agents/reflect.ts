/**
 * =====================================================
 * FILE: reflect.ts
 * PURPOSE: Agent self-reflection and self-correction loop
 * MODULE: Agent / Reflection
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * After the primary tool-use loop completes, the reflector reviews
 * the assistant's output against the original goal and decides whether:
 *   a) The goal was achieved → return the answer
 *   b) Something is missing  → produce a corrective follow-up prompt
 *
 * The corrective prompt is injected back into the agentic loop with a
 * reduced iteration budget (MAX_REFLECT_ITERATIONS = 3).
 *
 * This prevents infinite loops while giving the model a chance to self-
 * correct errors like "file not found", "search returned no results", etc.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { ollamaComplete, getOllamaModel } from "@/lib/ollama";
import { logger } from "@/lib/logger";

// =====================================================
// Constants
// =====================================================

export const MAX_REFLECT_ITERATIONS = 3;

// =====================================================
// Types
// =====================================================

export interface ReflectionResult {
  satisfied: boolean;
  correction: string | null;
  confidence: number; // 0–1
}

// =====================================================
// Reflection
// =====================================================

const REFLECT_SYSTEM = `You are a quality-control agent reviewing an AI assistant's response.

Given:
- The original user goal
- The assistant's response / tool results

Assess whether the goal was fully achieved. Return ONLY this JSON:
{
  "satisfied": true|false,
  "confidence": 0.0–1.0,
  "correction": "null OR a specific corrective instruction to fix what's missing"
}

Rules:
- "satisfied" = true if the goal is substantively answered, even if imperfect
- "correction" must be a specific actionable instruction, not a vague complaint
- If satisfied, "correction" must be null
- Be lenient — only flag genuine failures, not style preferences`;

/**
 * Evaluates whether the assistant's reply satisfies the user's goal.
 * Returns a structured assessment with an optional corrective instruction.
 */
export async function reflect(
  userGoal: string,
  assistantReply: string,
  toolResults: string[],
): Promise<ReflectionResult> {
  const model = getOllamaModel();

  const context = [
    `ORIGINAL GOAL: ${userGoal.slice(0, 400)}`,
    `ASSISTANT REPLY: ${assistantReply.slice(0, 600)}`,
    toolResults.length > 0
      ? `TOOL RESULTS SUMMARY:\n${toolResults.map((r) => r.slice(0, 200)).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const raw = await ollamaComplete(model, [
      { role: "system", content: REFLECT_SYSTEM },
      { role: "user", content: context },
    ]);

    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return { satisfied: true, correction: null, confidence: 0.8 };

    const parsed = JSON.parse(match[0]) as {
      satisfied?: boolean;
      confidence?: number;
      correction?: string | null;
    };

    const satisfied = parsed.satisfied !== false;
    const confidence = Math.min(1, Math.max(0, Number(parsed.confidence ?? 0.8)));
    const correction =
      !satisfied && typeof parsed.correction === "string" && parsed.correction !== "null"
        ? parsed.correction
        : null;

    logger.info("reflect", "Reflection complete", { satisfied, confidence });

    return { satisfied, correction, confidence };
  } catch (err) {
    logger.warn("reflect", "Reflection failed, assuming satisfied", { error: String(err) });
    return { satisfied: true, correction: null, confidence: 0.5 };
  }
}

/**
 * Returns true if the reply warrants a reflection check.
 * Skips reflection for very short replies and conversational exchanges.
 */
export function shouldReflect(
  userGoal: string,
  assistantReply: string,
  toolResultCount: number,
): boolean {
  // Only reflect when tools were actually used (non-trivial tasks)
  if (toolResultCount === 0) return false;
  // Skip for very short goals (conversational)
  if (userGoal.trim().split(/\s+/).length < 5) return false;
  // Skip for very short replies (likely error messages)
  if (assistantReply.trim().length < 50) return false;
  return true;
}
