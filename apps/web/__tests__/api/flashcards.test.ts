/**
 * =====================================================
 * FILE: flashcards.test.ts
 * PURPOSE: Integration tests for the SM-2 flashcard API
 * =====================================================
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { GET, POST, PUT, DELETE } from "@/app/api/study/cards/route";
import { makeRequest, parseJson } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

// ── Helpers ───────────────────────────────────────────────────────────────────

interface Card {
  id: string;
  front: string;
  back: string;
  deck: string;
  difficulty: number;
  repetitions: number;
  interval: number;
  easeFactor: number;
  nextReview: string;
}

async function createCard(overrides: Record<string, unknown> = {}): Promise<Card> {
  const req = makeRequest("POST", "/api/study/cards", {
    front: "What is photosynthesis?",
    back: "The process by which plants convert sunlight to energy.",
    ...overrides,
  });
  const res = await POST(req);
  return parseJson<Card>(res);
}

// ── POST ──────────────────────────────────────────────────────────────────────

describe("POST /api/study/cards", () => {
  it("creates a flashcard with required fields", async () => {
    const req = makeRequest("POST", "/api/study/cards", {
      front: "What is photosynthesis?",
      back: "The process by which plants convert sunlight to energy.",
    });
    const res = await POST(req);
    expect(res.status).toBe(201);

    const card = await parseJson<Card>(res);
    expect(card.front).toBe("What is photosynthesis?");
    expect(card.deck).toBe("general");
    expect(card.repetitions).toBe(0);
    expect(card.interval).toBe(1);
    expect(card.easeFactor).toBeCloseTo(2.5);
  });

  it("assigns the given deck and difficulty", async () => {
    const req = makeRequest("POST", "/api/study/cards", {
      front: "Define entropy",
      back: "Measure of disorder in a system",
      deck: "physics",
      difficulty: 4,
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    const card = await parseJson<Card>(res);
    expect(card.deck).toBe("physics");
    expect(card.difficulty).toBe(4);
  });

  it("rejects missing front or back", async () => {
    const req = makeRequest("POST", "/api/study/cards", { front: "Q only" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

// ── GET ───────────────────────────────────────────────────────────────────────

describe("GET /api/study/cards", () => {
  beforeEach(async () => {
    await testDb.studyCard.createMany({
      data: [
        { deck: "math", front: "2+2", back: "4", nextReview: new Date("2020-01-01") },
        { deck: "math", front: "3+3", back: "6", nextReview: new Date("2099-01-01") },
        { deck: "science", front: "Speed of light?", back: "299,792 km/s", nextReview: new Date("2020-01-01") },
      ],
    });
  });

  it("lists all cards by default", async () => {
    const req = makeRequest("GET", "/api/study/cards");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ total: number; decks: unknown[] }>(res);
    expect(data.total).toBe(3);
  });

  it("filters by deck", async () => {
    const req = makeRequest("GET", "/api/study/cards?deck=math");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ total: number }>(res);
    expect(data.total).toBe(2);
  });

  it("filters to due-only cards", async () => {
    const req = makeRequest("GET", "/api/study/cards?due_only=true");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ total: number }>(res);
    expect(data.total).toBe(2); // Only the two with past nextReview
  });

  it("returns deck summary", async () => {
    const req = makeRequest("GET", "/api/study/cards");
    const res = await GET(req);
    const data = await parseJson<{ decks: Array<{ name: string; count: number }> }>(res);
    expect(data.decks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "math", count: 2 }),
        expect.objectContaining({ name: "science", count: 1 }),
      ]),
    );
  });
});

// ── PUT — SM-2 review ─────────────────────────────────────────────────────────

describe("PUT /api/study/cards — SM-2 review", () => {
  it("advances interval on quality >= 3", async () => {
    const card = await createCard({ deck: "test" });

    const req = makeRequest("PUT", "/api/study/cards", { id: card.id, quality: 4 });
    const res = await PUT(req);
    expect(res.status).toBe(200);
    const updated = await parseJson<Card>(res);
    // First review with quality 4 → repetitions = 1, interval stays 1
    expect(updated.repetitions).toBe(1);
    expect(updated.interval).toBe(1);
    expect(updated.nextReview).toBeTruthy();
  });

  it("resets to 0 on quality < 3", async () => {
    const card = await testDb.studyCard.create({
      data: { front: "Q", back: "A", deck: "test", repetitions: 3, interval: 10 },
    });

    const req = makeRequest("PUT", "/api/study/cards", { id: card.id, quality: 1 });
    const res = await PUT(req);
    expect(res.status).toBe(200);
    const updated = await parseJson<Card>(res);
    expect(updated.repetitions).toBe(0);
    expect(updated.interval).toBe(1);
  });
});

// ── DELETE ────────────────────────────────────────────────────────────────────

describe("DELETE /api/study/cards", () => {
  it("deletes a card", async () => {
    const card = await testDb.studyCard.create({ data: { front: "Q", back: "A", deck: "test" } });
    const req = makeRequest("DELETE", `/api/study/cards?id=${card.id}`);
    const res = await DELETE(req);
    expect(res.status).toBe(200);
    const found = await testDb.studyCard.findUnique({ where: { id: card.id } });
    expect(found).toBeNull();
  });
});
