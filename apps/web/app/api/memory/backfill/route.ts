/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Backfill embeddings for memories that were created before
 *          semantic search was enabled
 * MODULE: Memory API / Backfill
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * POST /api/memory/backfill
 * Generates Ollama embeddings for any Memory rows missing an embedding.
 * Safe to call multiple times — skips rows that already have embeddings.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { backfillEmbeddings } from "@/lib/memory/memory.service";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let batchSize = 20;
  try {
    const body = await req.json();
    if (body.batchSize) batchSize = Math.min(100, Math.max(1, Number(body.batchSize)));
  } catch {}

  const count = await backfillEmbeddings(batchSize);
  return Response.json({ updated: count, message: `${count} memories updated with embeddings.` });
}
