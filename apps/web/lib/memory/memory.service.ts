/**
 * =====================================================
 * FILE: memory.service.ts
 * PURPOSE: Memory CRUD + semantic search service
 * MODULE: Memory
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Retrieval strategy (two-phase):
 *   1. Try semantic similarity via Ollama embeddings + cosine ranking
 *   2. Fall back to keyword SQL LIKE search if embeddings are unavailable
 *
 * Writes generate an embedding at creation/update time and store it
 * in Memory.embedding (JSON-serialised float array).
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { prisma } from "@/lib/db";
import {
  generateEmbedding,
  serializeEmbedding,
  deserializeEmbedding,
  cosineSimilarity,
} from "./embeddings";

// =====================================================
// Types
// =====================================================

export interface CreateMemoryInput {
  type?: string;
  title: string;
  content: string;
  tags?: string[];
  importance?: number;
  source?: string;
}

export interface MemoryRecord {
  id: string;
  type: string;
  title: string;
  content: string;
  tags: string[];
  importance: number;
  source: string | null;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date | null;
}

// =====================================================
// Serialization helpers
// =====================================================

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function deserialize(row: Omit<MemoryRecord, "tags"> & { tags: string }): MemoryRecord {
  return { ...row, tags: parseTags(row.tags) };
}

// =====================================================
// Writes
// =====================================================

export async function createMemory(input: CreateMemoryInput): Promise<MemoryRecord> {
  const embedding = await generateEmbedding(`${input.title} ${input.content}`);
  const row = await prisma.memory.create({
    data: {
      type: input.type ?? "fact",
      title: input.title,
      content: input.content,
      tags: JSON.stringify(input.tags ?? []),
      importance: input.importance ?? 5,
      source: input.source ?? null,
      embedding: embedding ? serializeEmbedding(embedding) : null,
    },
  });
  return deserialize(row);
}

export async function updateMemory(
  id: string,
  input: Partial<CreateMemoryInput>,
): Promise<MemoryRecord> {
  const updateData: Record<string, unknown> = { updatedAt: new Date() };

  if (input.type !== undefined) updateData.type = input.type;
  if (input.title !== undefined) updateData.title = input.title;
  if (input.content !== undefined) updateData.content = input.content;
  if (input.importance !== undefined) updateData.importance = input.importance;
  if (input.tags !== undefined) updateData.tags = JSON.stringify(input.tags);
  if (input.source !== undefined) updateData.source = input.source;

  // Regenerate embedding if title or content changed
  if (input.title !== undefined || input.content !== undefined) {
    const current = await prisma.memory.findUnique({ where: { id } });
    if (current) {
      const title = input.title ?? current.title;
      const content = input.content ?? current.content;
      const embedding = await generateEmbedding(`${title} ${content}`);
      if (embedding) updateData.embedding = serializeEmbedding(embedding);
    }
  }

  const row = await prisma.memory.update({ where: { id }, data: updateData });
  return deserialize(row);
}

export async function deleteMemory(id: string): Promise<void> {
  await prisma.memory.delete({ where: { id } });
}

// =====================================================
// Reads
// =====================================================

export async function getMemory(id: string): Promise<MemoryRecord | null> {
  const row = await prisma.memory.findUnique({ where: { id } });
  return row ? deserialize(row) : null;
}

export async function listMemories(opts?: {
  type?: string;
  search?: string;
  limit?: number;
}): Promise<MemoryRecord[]> {
  const { type, search, limit = 50 } = opts ?? {};

  const rows = await prisma.memory.findMany({
    where: {
      AND: [
        ...(type ? [{ type }] : []),
        ...(search
          ? [{ OR: [{ title: { contains: search } }, { content: { contains: search } }] }]
          : []),
        { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      ],
    },
    orderBy: [{ importance: "desc" }, { updatedAt: "desc" }],
    take: Math.min(limit, 200),
  });

  return rows.map(deserialize);
}

// =====================================================
// Semantic retrieval
// =====================================================

/**
 * Two-phase retrieval:
 *   1. Generate query embedding → cosine rank all memories with embeddings
 *   2. If embedding unavailable or no matches, fall back to keyword search
 * Returns top-N most relevant memories, always respecting expiry.
 */
export async function getRelevantMemories(
  query: string,
  limit = 5,
): Promise<MemoryRecord[]> {
  if (!query.trim()) return [];

  // Phase 1 — semantic
  const queryEmbedding = await generateEmbedding(query);
  if (queryEmbedding) {
    const allMemories = await prisma.memory.findMany({
      where: {
        embedding: { not: null },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: { importance: "desc" },
      take: 200, // candidate pool
    });

    const scored = allMemories
      .map((m) => {
        const vec = deserializeEmbedding(m.embedding);
        const score = vec ? cosineSimilarity(queryEmbedding, vec) : 0;
        return { m, score };
      })
      .filter(({ score }) => score > 0.3) // relevance threshold
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ m }) => deserialize(m));

    if (scored.length > 0) return scored;
  }

  // Phase 2 — keyword fallback
  const keywordRows = await prisma.memory.findMany({
    where: {
      AND: [
        { OR: [{ title: { contains: query } }, { content: { contains: query } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      ],
    },
    orderBy: [{ importance: "desc" }, { updatedAt: "desc" }],
    take: limit,
  });

  if (keywordRows.length > 0) return keywordRows.map(deserialize);

  // Phase 3 — importance fallback (always have something)
  const fallback = await prisma.memory.findMany({
    where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    orderBy: { importance: "desc" },
    take: limit,
  });
  return fallback.map(deserialize);
}

/**
 * Backfills embeddings for memories that don't have one yet.
 * Can be called from a maintenance endpoint or on startup.
 */
export async function backfillEmbeddings(batchSize = 20): Promise<number> {
  const rows = await prisma.memory.findMany({
    where: { embedding: null },
    take: batchSize,
  });

  let count = 0;
  for (const row of rows) {
    const vec = await generateEmbedding(`${row.title} ${row.content}`);
    if (vec) {
      await prisma.memory.update({
        where: { id: row.id },
        data: { embedding: serializeEmbedding(vec) },
      });
      count++;
    }
  }
  return count;
}
