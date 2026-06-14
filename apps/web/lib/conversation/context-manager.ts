/**
 * =====================================================
 * FILE: context-manager.ts
 * PURPOSE: Context window management — sliding window + Ollama summarization
 * MODULE: Conversation
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Problem: Ollama models have finite context windows (typically 4k–32k tokens).
 * Long conversations exceed this limit and cause truncation or errors.
 *
 * Solution:
 *   1. Estimate token usage (chars / 3.5 ≈ tokens for English prose)
 *   2. When total exceeds SUMMARY_THRESHOLD, summarize the oldest
 *      SUMMARIZE_BATCH messages via Ollama into one compact block
 *   3. Store the rolling summary in Conversation.summary
 *   4. Inject the summary as a pseudo-system message so the model
 *      retains full conversational context without overflowing
 *
 * The summarization itself uses a non-streaming ollamaComplete() call
 * so it runs in the background before the user's next reply begins.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { prisma } from "@/lib/db";
import { ollamaComplete, getOllamaModel, type OllamaMessage } from "@/lib/ollama";
import { logger } from "@/lib/logger";

// =====================================================
// Constants
// =====================================================

/** Estimated tokens at which we compress the oldest messages */
const SUMMARY_THRESHOLD = 6_000;

/** Number of old messages to compress into the rolling summary each cycle */
const SUMMARIZE_BATCH = 20;

/** Recent messages always kept verbatim (never summarised) */
const KEEP_RECENT = 15;

/** Chars per token estimate — conservative */
const CHARS_PER_TOKEN = 3.5;

// =====================================================
// Token estimation
// =====================================================

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

function totalTokensForMessages(messages: OllamaMessage[]): number {
  return messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
}

// =====================================================
// Summarization
// =====================================================

/**
 * Calls Ollama to compress a batch of messages into a dense summary paragraph.
 * Falls back gracefully — if Ollama fails the original messages are kept.
 */
async function summariseMessages(
  messages: OllamaMessage[],
  existingSummary: string | null,
  model: string,
): Promise<string> {
  const transcript = messages
    .map((m) => `${m.role.toUpperCase()}: ${m.content.slice(0, 500)}`)
    .join("\n");

  const prior = existingSummary
    ? `\nExisting summary to extend:\n${existingSummary}\n`
    : "";

  const prompt = `You are compressing a conversation into a dense factual summary that preserves ALL important context.${prior}
New conversation segment to add to the summary:
${transcript}

Instructions:
- Write a compact 3–8 sentence factual summary covering key topics, decisions, facts shared, tasks mentioned, and any data the user gave
- Include names, numbers, dates, preferences, and specific details — do NOT generalise away facts
- Omit pleasantries and filler
- Write in third person ("Prince asked...", "Jarvis explained...")
- Return only the summary, no preamble`;

  try {
    const result = await ollamaComplete(model, [
      { role: "system", content: "You are a conversation summariser. Return only the dense factual summary." },
      { role: "user", content: prompt },
    ]);
    return result.trim() || existingSummary || "";
  } catch (err) {
    logger.warn("context-manager", "Summarisation failed, keeping originals", { error: String(err) });
    return existingSummary || "";
  }
}

// =====================================================
// Public API
// =====================================================

export interface ManagedContext {
  /** Messages ready to pass to Ollama (system not included) */
  messages: OllamaMessage[];
  /** If a summary exists, prepend this to the system prompt */
  summaryBlock: string;
  /** Whether summarisation was triggered this call */
  didSummarise: boolean;
}

/**
 * Takes all DB messages for a conversation and returns a token-safe
 * OllamaMessage array, compressing old messages into the conversation
 * summary if the total would exceed SUMMARY_THRESHOLD.
 *
 * Side-effect: updates Conversation.summary in the DB when compression occurs.
 */
export async function manageContext(
  conversationId: string,
  dbMessages: Array<{ role: string; content: string; createdAt: Date }>,
): Promise<ManagedContext> {
  // Load current summary
  const convo = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { summary: true },
  });
  const existingSummary = convo?.summary ?? null;

  // Convert to OllamaMessage (exclude tool roles — they inflate token count)
  const eligible = dbMessages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const totalTokens = totalTokensForMessages(eligible) + estimateTokens(existingSummary ?? "");

  // Under threshold — no summarisation needed
  if (totalTokens <= SUMMARY_THRESHOLD || eligible.length <= KEEP_RECENT) {
    return {
      messages: eligible,
      summaryBlock: existingSummary ? buildSummaryBlock(existingSummary) : "",
      didSummarise: false,
    };
  }

  // Split: oldest batch to compress, recent to keep verbatim
  const toCompress = eligible.slice(0, eligible.length - KEEP_RECENT).slice(0, SUMMARIZE_BATCH);
  const toKeep = eligible.slice(eligible.length - KEEP_RECENT);

  // Fire-and-forget: don't block the streaming response waiting for summarisation.
  // The existing summary is used for this request; the new one is saved for next time.
  const model = getOllamaModel();
  summariseMessages(toCompress, existingSummary, model)
    .then(async (newSummary) => {
      if (!newSummary) return;
      try {
        await prisma.conversation.update({ where: { id: conversationId }, data: { summary: newSummary } });
        logger.info("context-manager", "Conversation summary updated async", {
          conversationId,
          compressedMessages: toCompress.length,
          summaryLength: newSummary.length,
        });
      } catch (err) {
        logger.warn("context-manager", "Failed to persist summary", { error: String(err) });
      }
    })
    .catch((err) => {
      logger.warn("context-manager", "Background summarisation failed", { conversationId, error: String(err) });
    });

  return {
    messages: toKeep,
    summaryBlock: existingSummary ? buildSummaryBlock(existingSummary) : "",
    didSummarise: true,
  };
}

function buildSummaryBlock(summary: string): string {
  return `\n\n--- Conversation Summary (earlier context) ---\n${summary}\n--- End Summary ---`;
}

/**
 * Returns the stored summary for a conversation, or null.
 * Useful for displaying summary in the UI.
 */
export async function getConversationSummary(conversationId: string): Promise<string | null> {
  const convo = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { summary: true },
  });
  return convo?.summary ?? null;
}
