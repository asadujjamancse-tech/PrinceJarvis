/**
 * =====================================================
 * FILE: embeddings.ts
 * PURPOSE: Local semantic embeddings via Ollama /api/embed
 * MODULE: Memory / Embeddings
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Uses Ollama's /api/embed endpoint — fully local, no external API.
 * Embeddings are stored as JSON strings in the Memory.embedding column.
 * Semantic search runs cosine similarity in-process.
 *
 * Embedding model priority:
 *   1. OLLAMA_EMBED_MODEL env var
 *   2. "nomic-embed-text" (preferred — small, fast, good quality)
 *   3. Falls back to the chat model if the embedding call fails
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { getOllamaEndpoint, getOllamaModel } from "@/lib/ollama";
import { logger } from "@/lib/logger";

// =====================================================
// Configuration
// =====================================================

export function getEmbedModel(): string {
  return process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text";
}

// =====================================================
// Core embedding
// =====================================================

/**
 * Generates a vector embedding for the given text using Ollama.
 * Returns null if Ollama is unreachable or the model is not pulled.
 */
export async function generateEmbedding(text: string): Promise<number[] | null> {
  const input = text.slice(0, 4000).trim();
  if (!input) return null;

  const endpoint = getOllamaEndpoint();

  try {
    const res = await fetch(`${endpoint}/api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: getEmbedModel(), input }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      // If nomic-embed-text isn't pulled, Ollama returns 404. Fall back to chat model.
      if (res.status === 404) {
        return await generateEmbeddingWithChatModel(input);
      }
      logger.warn("embeddings", `Ollama embed failed (${res.status})`);
      return null;
    }

    const data = (await res.json()) as { embeddings?: number[][] };
    const vec = data.embeddings?.[0];
    return Array.isArray(vec) && vec.length > 0 ? vec : null;
  } catch (err) {
    logger.warn("embeddings", "Embedding generation failed", { error: String(err) });
    return null;
  }
}

/**
 * Falls back to the main chat model for embedding when nomic-embed-text is absent.
 * Ollama chat models support /api/embed too — quality is lower but functional.
 */
async function generateEmbeddingWithChatModel(input: string): Promise<number[] | null> {
  const endpoint = getOllamaEndpoint();
  try {
    const res = await fetch(`${endpoint}/api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: getOllamaModel(), input }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as { embeddings?: number[][] };
    const vec = data.embeddings?.[0];
    return Array.isArray(vec) && vec.length > 0 ? vec : null;
  } catch {
    return null;
  }
}

// =====================================================
// Similarity
// =====================================================

/**
 * Cosine similarity between two equal-length vectors.
 * Returns 0 if either vector has zero magnitude.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

// =====================================================
// Serialization
// =====================================================

export function serializeEmbedding(vec: number[]): string {
  return JSON.stringify(vec);
}

export function deserializeEmbedding(raw: string | null | undefined): number[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as number[]) : null;
  } catch {
    return null;
  }
}
