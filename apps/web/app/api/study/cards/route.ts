/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Flashcard CRUD API — SM-2 spaced repetition study system
 * MODULE: Study API / Cards
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * GET    /api/study/cards?deck=name&due_only=true&page=1&limit=20
 * POST   /api/study/cards          — create a new card
 * PUT    /api/study/cards          — review a card (SM-2 algorithm update)
 * DELETE /api/study/cards?id=…    — delete a card
 *
 * SM-2 Algorithm:
 *   After review, user rates quality 0–5 (0=blackout, 5=perfect).
 *   - Quality >= 3: correct response
 *   - Quality < 3:  incorrect — reset repetitions and interval
 *
 *   New EaseFactor = EF + (0.1 - (5-q)*(0.08 + (5-q)*0.02))
 *   Interval:
 *     repetitions=0 → 1 day
 *     repetitions=1 → 6 days
 *     repetitions>1 → interval * EF days
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

function parseTags(raw: string): string[] {
  try { return JSON.parse(raw) as string[]; } catch { return []; }
}

function deserializeCard(card: {
  id: string; deck: string; front: string; back: string; tags: string;
  difficulty: number; interval: number; easeFactor: number; repetitions: number;
  nextReview: Date; createdAt: Date; updatedAt: Date;
}) {
  return { ...card, tags: parseTags(card.tags) };
}

// =====================================================
// SM-2 algorithm
// =====================================================

function sm2Update(
  quality: number, // 0–5
  repetitions: number,
  interval: number,
  easeFactor: number,
): { repetitions: number; interval: number; easeFactor: number; nextReview: Date } {
  let newReps = repetitions;
  let newInterval = interval;
  let newEF = easeFactor;

  if (quality >= 3) {
    if (repetitions === 0) newInterval = 1;
    else if (repetitions === 1) newInterval = 6;
    else newInterval = Math.round(interval * easeFactor);
    newReps = repetitions + 1;
  } else {
    newReps = 0;
    newInterval = 1;
  }

  newEF = Math.max(1.3, easeFactor + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));

  const nextReview = new Date();
  nextReview.setDate(nextReview.getDate() + newInterval);

  return { repetitions: newReps, interval: newInterval, easeFactor: newEF, nextReview };
}

// =====================================================
// GET — list cards
// =====================================================

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10)));
  const deck = searchParams.get("deck") || undefined;
  const dueOnly = searchParams.get("due_only") === "true";

  const where: Record<string, unknown> = {};
  if (deck) where.deck = deck;
  if (dueOnly) where.nextReview = { lte: new Date() };

  const [total, cards] = await Promise.all([
    prisma.studyCard.count({ where }),
    prisma.studyCard.findMany({
      where,
      orderBy: [{ nextReview: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  // List distinct deck names too
  const deckCounts = await prisma.studyCard.groupBy({
    by: ["deck"],
    _count: { _all: true },
  });

  return Response.json({
    data: cards.map(deserializeCard),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    decks: deckCounts.map((d) => ({ name: d.deck, count: d._count._all })),
  });
}

// =====================================================
// POST — create card
// =====================================================

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  const front = (body.front as string | undefined)?.trim();
  const back = (body.back as string | undefined)?.trim();

  if (!front || !back) {
    return Response.json({ error: "front and back are required" }, { status: 400 });
  }

  const difficulty = Math.min(5, Math.max(1, Number(body.difficulty ?? 3)));
  const tags = Array.isArray(body.tags) ? (body.tags as string[]) : [];

  try {
    const card = await prisma.studyCard.create({
      data: {
        deck: (body.deck as string) || "general",
        front,
        back,
        tags: JSON.stringify(tags),
        difficulty,
      },
    });
    return Response.json(deserializeCard(card), { status: 201 });
  } catch (err) {
    logger.error("study-cards:POST", "Create failed", { error: String(err) });
    return Response.json({ error: "Failed to create card" }, { status: 500 });
  }
}

// =====================================================
// PUT — review card (SM-2 update) or edit card fields
// =====================================================

export async function PUT(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  const id = body.id as string | undefined;
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });

  const existing = await prisma.studyCard.findUnique({ where: { id } });
  if (!existing) return Response.json({ error: "Card not found" }, { status: 404 });

  // Review mode: quality rating provided
  if (body.quality !== undefined) {
    const quality = Math.min(5, Math.max(0, Math.round(Number(body.quality))));
    const { repetitions, interval, easeFactor, nextReview } = sm2Update(
      quality,
      existing.repetitions,
      existing.interval,
      existing.easeFactor,
    );
    const card = await prisma.studyCard.update({
      where: { id },
      data: { repetitions, interval, easeFactor, nextReview },
    });
    logger.info("study-cards:review", "Card reviewed", { id, quality, interval, nextReview });
    return Response.json(deserializeCard(card));
  }

  // Edit mode: update content fields
  const updateData: Record<string, unknown> = {};
  if (body.front) updateData.front = (body.front as string).trim();
  if (body.back) updateData.back = (body.back as string).trim();
  if (body.deck) updateData.deck = body.deck;
  if (body.tags) updateData.tags = JSON.stringify(Array.isArray(body.tags) ? body.tags : []);
  if (body.difficulty !== undefined) {
    updateData.difficulty = Math.min(5, Math.max(1, Number(body.difficulty)));
  }

  if (Object.keys(updateData).length === 0) {
    return Response.json({ error: "No fields to update" }, { status: 400 });
  }

  const card = await prisma.studyCard.update({ where: { id }, data: updateData });
  return Response.json(deserializeCard(card));
}

// =====================================================
// DELETE
// =====================================================

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });

  try {
    await prisma.studyCard.delete({ where: { id } });
    return Response.json({ success: true });
  } catch {
    return Response.json({ error: "Card not found" }, { status: 404 });
  }
}
