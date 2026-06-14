/**
 * =====================================================
 * FILE: auto-extract.ts
 * PURPOSE: Automatic memory extraction from conversation turns
 * MODULE: Memory / Auto-Extract
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * After each assistant reply Jarvis analyses the exchange and extracts
 * any facts worth persisting to long-term memory:
 *   - User preferences ("I prefer...", "I hate...", "I always...")
 *   - Personal details (name, location, job, family, hobbies)
 *   - Project or work context (company, role, stack, goals)
 *   - Explicit stated facts ("I have a meeting on...", "My salary is...")
 *   - Study goals / career goals
 *
 * The extractor uses Ollama to produce a JSON list of candidate memories,
 * deduplicates against the DB by title similarity, and persists unique ones.
 * It runs in the background (fire-and-forget) so it never blocks streaming.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { ollamaComplete, getOllamaModel } from "@/lib/ollama";
import { prisma } from "@/lib/db";
import { generateEmbedding, serializeEmbedding } from "./embeddings";
import { logger } from "@/lib/logger";

// =====================================================
// Types
// =====================================================

interface ExtractedFact {
  title: string;
  content: string;
  type: "preference" | "person" | "project" | "goal" | "fact" | "career" | "work" | "study";
  importance: number;
  tags: string[];
}

// =====================================================
// Extraction prompt
// =====================================================

const EXTRACT_SYSTEM = `You extract long-term memory facts from a conversation snippet.
Rules:
- Only extract explicit, stated facts — never infer or assume
- Focus on: preferences, personal details, goals, project context, career info, study topics
- Ignore small talk, greetings, clarification exchanges, and temporary context
- Each fact must have clear long-term value (would still matter in 3 months)
- Return a JSON array. If nothing worth saving, return []
- Maximum 4 facts per extraction

JSON schema for each item:
{
  "title": "short label (max 50 chars)",
  "content": "full factual statement (max 200 chars)",
  "type": "preference|person|project|goal|fact|career|work|study",
  "importance": 1-10,
  "tags": ["tag1", "tag2"]
}`;

// =====================================================
// Deduplication
// =====================================================

async function isDuplicate(title: string): Promise<boolean> {
  const existing = await prisma.memory.findFirst({
    where: { title: { contains: title.slice(0, 20) } },
  });
  return existing !== null;
}

// =====================================================
// Core extractor
// =====================================================

/**
 * Extracts and saves memories from a user↔assistant exchange.
 * Safe to call without await — all errors are swallowed internally.
 */
export async function extractAndSaveMemories(
  userMessage: string,
  assistantReply: string,
): Promise<void> {
  const model = getOllamaModel();

  const snippet = [
    `USER: ${userMessage.slice(0, 600)}`,
    `ASSISTANT: ${assistantReply.slice(0, 600)}`,
  ].join("\n");

  let candidates: ExtractedFact[] = [];

  try {
    const raw = await ollamaComplete(model, [
      { role: "system", content: EXTRACT_SYSTEM },
      {
        role: "user",
        content: `Extract memorable facts from this exchange:\n${snippet}\n\nReturn only a JSON array, no explanation.`,
      },
    ]);

    // Parse JSON — find the first [...] block in the response
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return;
    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed)) return;

    candidates = parsed.filter(
      (f): f is ExtractedFact =>
        typeof f?.title === "string" &&
        typeof f?.content === "string" &&
        f.title.length > 0 &&
        f.content.length > 0,
    );
  } catch (err) {
    logger.warn("auto-extract", "Extraction failed", { error: String(err) });
    return;
  }

  // Save unique facts
  for (const fact of candidates.slice(0, 4)) {
    try {
      const dup = await isDuplicate(fact.title);
      if (dup) continue;

      const validTypes = ["preference", "person", "project", "goal", "fact", "career", "work", "study"];
      const type = validTypes.includes(fact.type) ? fact.type : "fact";
      const importance = Math.min(10, Math.max(1, Number(fact.importance) || 5));
      const tags = Array.isArray(fact.tags) ? fact.tags.filter((t) => typeof t === "string") : [];

      const embedding = await generateEmbedding(`${fact.title} ${fact.content}`);

      await prisma.memory.create({
        data: {
          title: fact.title.slice(0, 100),
          content: fact.content.slice(0, 500),
          type,
          importance,
          tags: JSON.stringify(tags),
          source: "auto-extract",
          embedding: embedding ? serializeEmbedding(embedding) : null,
        },
      });

      logger.info("auto-extract", "Memory saved", { title: fact.title, type });
    } catch (err) {
      logger.warn("auto-extract", "Failed to save fact", { title: fact.title, error: String(err) });
    }
  }
}
