/**
 * =====================================================
 * FILE: study-isolation.test.ts
 * PURPOSE: Verify /api/study does NOT create any Conversation or
 *          Message records when a study query is submitted.
 *
 *          The key invariant: study queries must stay out of the chat
 *          sidebar. This test is the regression guard for bug #8.
 * =====================================================
 */

import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from "vitest";
import { POST } from "@/app/api/study/route";
import { makeRequest } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

// ── Mock Ollama so tests run without a live server ────────────────────────────

vi.mock("@/lib/ollama", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ollama")>("@/lib/ollama");

  const mockBody = {
    getReader: () => {
      const lines = [
        JSON.stringify({ done: false, message: { role: "assistant", content: "Flash" } }),
        JSON.stringify({ done: false, message: { role: "assistant", content: "cards" } }),
        JSON.stringify({ done: true }),
      ].join("\n");

      const encoder = new TextEncoder();
      const bytes = encoder.encode(lines);
      let sent = false;

      return {
        read: async () => {
          if (!sent) {
            sent = true;
            return { done: false, value: bytes };
          }
          return { done: true, value: undefined };
        },
      };
    },
  };

  return {
    ...actual,
    ollamaStream: vi.fn().mockResolvedValue({ ok: true, body: mockBody }),
    getOllamaModel: vi.fn().mockReturnValue("qwen3:8b"),
    ollamaErrorMessage: vi.fn().mockReturnValue("Ollama error"),
  };
});

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

describe("POST /api/study — DB isolation", () => {
  it("does NOT create any Conversation records", async () => {
    const req = makeRequest("POST", "/api/study", {
      mode: "flashcards",
      input: "The OSI model and its 7 layers",
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    // Drain the stream
    const reader = res.body?.getReader();
    if (reader) {
      while (true) {
        const { done } = await reader.read();
        if (done) break;
      }
    }

    const convCount = await testDb.conversation.count();
    expect(convCount).toBe(0);

    const msgCount = await testDb.message.count();
    expect(msgCount).toBe(0);
  });

  it("accepts all valid study modes without DB writes", async () => {
    const modes = ["summarize", "study-plan", "flashcards", "quiz", "explain"] as const;

    for (const mode of modes) {
      const req = makeRequest("POST", "/api/study", { mode, input: "Test input" });
      const res = await POST(req);
      expect(res.status).toBe(200);
    }

    expect(await testDb.conversation.count()).toBe(0);
  });

  it("streams SSE events in the expected format", async () => {
    const req = makeRequest("POST", "/api/study", {
      mode: "summarize",
      input: "What is machine learning?",
    });

    const res = await POST(req);
    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let fullText = "";

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullText += decoder.decode(value, { stream: true });
      }
    }

    // Should contain at least one text_delta and a done event
    expect(fullText).toContain('"type":"text_delta"');
    expect(fullText).toContain('"type":"done"');
  });

  it("returns 400 for empty input", async () => {
    const req = makeRequest("POST", "/api/study", { mode: "summarize", input: "" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
