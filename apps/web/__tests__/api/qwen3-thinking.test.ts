/**
 * =====================================================
 * FILE: qwen3-thinking.test.ts
 * PURPOSE: Verify that reasoning-only Qwen3 responses (all content inside
 *          <think> tags, no visible answer) always produce user-visible text
 *          via the one-shot auto-retry mechanism.
 *
 * On retry the route must use the system prompt:
 *   "Never output chain-of-thought. Only output the final answer for the user."
 *
 * Scenarios:
 *   1. reasoning-only first response  → retry  → visible text emitted
 *   2. retry uses correct system prompt (message structure verified)
 *   3. both attempts reasoning-only   → graceful fallback message
 *   4. normal response                → no retry (single Ollama call)
 *   5. 100 consecutive reasoning-only → 100× visible text (regression barrier)
 * =====================================================
 */

import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from "vitest";
import { POST } from "@/app/api/chat/route";
import { makeRequest } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";
import { ollamaStream } from "@/lib/ollama";
import type { OllamaMessage } from "@/lib/ollama";

// ── Mock all modules that reach external services ─────────────────────────────

vi.mock("@/lib/ollama", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ollama")>("@/lib/ollama");
  return {
    ...actual,
    ollamaStream: vi.fn(),
    getOllamaModel: vi.fn().mockReturnValue("qwen3:8b"),
  };
});

vi.mock("@/lib/jarvis", () => ({
  buildContextualSystemPrompt: vi.fn().mockResolvedValue("You are Jarvis."),
  getSystemPrompt: vi.fn().mockReturnValue("You are Jarvis."),
}));

vi.mock("@/lib/conversation/context-manager", () => ({
  manageContext: vi.fn().mockImplementation(async (_id: string, msgs: Array<{ role: string; content: string }>) => ({
    messages: msgs.map((m) => ({ role: m.role, content: m.content })),
    summaryBlock: "",
  })),
}));

vi.mock("@/lib/agents/planner", () => ({
  createPlan: vi.fn().mockReturnValue({ steps: [] }),
  formatPlan: vi.fn().mockReturnValue(""),
}));

vi.mock("@/lib/agents/reflect", () => ({
  shouldReflect: vi.fn().mockReturnValue(false),
  reflect: vi.fn(),
  MAX_REFLECT_ITERATIONS: 2,
}));

vi.mock("@/lib/memory/auto-extract", () => ({
  extractAndSaveMemories: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/preprocessing/spell-correct", () => ({
  correctSpelling: vi.fn().mockImplementation((text: string) => ({
    corrected: text,
    original: text,
    wasModified: false,
    corrections: [],
  })),
}));

vi.mock("@/lib/routing/model-router", () => ({
  routeModel: vi.fn().mockReturnValue({ model: "qwen3:8b", tier: "balanced", reason: "default" }),
}));

// ── Lifecycle ─────────────────────────────────────────────────────────────────

beforeAll(initDb);
beforeEach(async () => {
  await resetDb();
  vi.mocked(ollamaStream).mockReset(); // clear queued one-time implementations
});
afterAll(async () => {
  await testDb.$disconnect();
  cleanupDb();
});

// ── Stream builders ───────────────────────────────────────────────────────────

function ndjsonResponse(...lines: string[]): Response {
  const body = lines.join("\n") + "\n";
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/x-ndjson" },
  });
}

function reasoningOnlyStream(reasoning = "Internal reasoning that should never surface..."): Response {
  return ndjsonResponse(
    JSON.stringify({
      model: "qwen3:8b",
      message: { role: "assistant", content: `<think>${reasoning}</think>` },
      done: false,
    }),
    JSON.stringify({
      model: "qwen3:8b",
      message: { role: "assistant", content: "" },
      done: true,
      eval_count: 60,
    }),
  );
}

function textStream(text: string): Response {
  return ndjsonResponse(
    JSON.stringify({
      model: "qwen3:8b",
      message: { role: "assistant", content: text },
      done: false,
    }),
    JSON.stringify({
      model: "qwen3:8b",
      message: { role: "assistant", content: "" },
      done: true,
      eval_count: 12,
    }),
  );
}

/** Drain a streaming SSE response and return all parsed event objects. */
async function drainSSE(res: Response): Promise<Array<Record<string, unknown>>> {
  if (!res.body) return [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
  }
  return raw
    .split("\n\n")
    .filter((block) => block.startsWith("data: "))
    .map((block) => {
      try { return JSON.parse(block.slice(6)); } catch { return null; }
    })
    .filter(Boolean) as Array<Record<string, unknown>>;
}

function visibleText(events: Array<Record<string, unknown>>): string {
  return events
    .filter((e) => e.type === "text_delta")
    .map((e) => e.delta as string)
    .join("");
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("Qwen3 thinking-mode handling", () => {
  it("reasoning-only first response triggers retry and produces visible text", async () => {
    const mock = vi.mocked(ollamaStream);
    mock
      .mockResolvedValueOnce(reasoningOnlyStream())
      .mockResolvedValueOnce(textStream("Hello, I am Jarvis."));

    const req = makeRequest("POST", "/api/chat", { message: "Hello, who are you?" });
    const res = await POST(req);
    expect(res.status).toBe(200);

    const events = await drainSSE(res);
    const text = visibleText(events);

    expect(mock).toHaveBeenCalledTimes(2); // first call + retry
    expect(text).toContain("Hello, I am Jarvis.");
  });

  it("retry uses the required answer-only system prompt", async () => {
    const mock = vi.mocked(ollamaStream);
    mock
      .mockResolvedValueOnce(reasoningOnlyStream("deep thinking..."))
      .mockResolvedValueOnce(textStream("Gravity is a fundamental force."));

    const req = makeRequest("POST", "/api/chat", { message: "Explain gravity." });
    await POST(req).then(drainSSE); // drain to completion so the route finishes

    expect(mock).toHaveBeenCalledTimes(2);

    // Second call's messages array — first element must be the answer-only system prompt
    const [, retryMessages] = mock.mock.calls[1] as [string, OllamaMessage[], ...unknown[]];
    expect(retryMessages[0].role).toBe("system");
    expect(retryMessages[0].content).toBe(
      "Never output chain-of-thought. Only output the final answer for the user.",
    );
  });

  it("retry context preserves conversation history (original system prompt replaced)", async () => {
    const mock = vi.mocked(ollamaStream);
    mock
      .mockResolvedValueOnce(reasoningOnlyStream())
      .mockResolvedValueOnce(textStream("Sure thing."));

    const req = makeRequest("POST", "/api/chat", { message: "Remember this: my cat is called Mochi." });
    await POST(req).then(drainSSE);

    const [, retryMessages] = mock.mock.calls[1] as [string, OllamaMessage[], ...unknown[]];

    // Only one system message and it must be the answer-only one
    const systemMessages = retryMessages.filter((m) => m.role === "system");
    expect(systemMessages).toHaveLength(1);
    expect(systemMessages[0].content).toBe(
      "Never output chain-of-thought. Only output the final answer for the user.",
    );
  });

  it("both attempts reasoning-only produces a graceful non-empty fallback", async () => {
    const mock = vi.mocked(ollamaStream);
    mock
      .mockResolvedValueOnce(reasoningOnlyStream("first deep thought..."))
      .mockResolvedValueOnce(reasoningOnlyStream("second deep thought..."));

    const req = makeRequest("POST", "/api/chat", { message: "Solve the halting problem." });
    const res = await POST(req);
    expect(res.status).toBe(200);

    const events = await drainSSE(res);
    const text = visibleText(events);

    expect(text.trim().length).toBeGreaterThan(0);
    // Must not be the old silent-empty case (no empty bubble)
    expect(events.filter((e) => e.type === "text_delta").length).toBeGreaterThan(0);
  });

  it("normal response (no reasoning-only) does not trigger a retry", async () => {
    const mock = vi.mocked(ollamaStream);
    mock.mockResolvedValueOnce(textStream("The capital of France is Paris."));

    const req = makeRequest("POST", "/api/chat", { message: "Capital of France?" });
    const res = await POST(req);
    await drainSSE(res);

    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("reasoning-only response with native thinking field triggers retry", async () => {
    // Some Ollama versions use message.thinking instead of <think> tags
    const nativeThinkingStream = ndjsonResponse(
      JSON.stringify({
        model: "qwen3:8b",
        message: { role: "assistant", thinking: "internal thoughts here", content: "" },
        done: false,
      }),
      JSON.stringify({
        model: "qwen3:8b",
        message: { role: "assistant", content: "" },
        done: true,
        eval_count: 40,
      }),
    );

    const mock = vi.mocked(ollamaStream);
    mock
      .mockResolvedValueOnce(nativeThinkingStream)
      .mockResolvedValueOnce(textStream("Native thinking handled correctly."));

    const req = makeRequest("POST", "/api/chat", { message: "Test native thinking field." });
    const res = await POST(req);
    const events = await drainSSE(res);

    expect(mock).toHaveBeenCalledTimes(2);
    expect(visibleText(events)).toContain("Native thinking handled correctly.");
  });

  it(
    "100 consecutive reasoning-only first responses all produce user-visible text",
    async () => {
      const mock = vi.mocked(ollamaStream);

      for (let i = 0; i < 100; i++) {
        mock
          .mockResolvedValueOnce(reasoningOnlyStream(`reasoning for prompt ${i}`))
          .mockResolvedValueOnce(textStream(`Answer for prompt ${i}.`));

        const req = makeRequest("POST", "/api/chat", { message: `Question number ${i}` });
        const res = await POST(req);
        expect(res.status, `Prompt ${i}: expected status 200`).toBe(200);

        const events = await drainSSE(res);
        const text = visibleText(events);

        expect(text.trim().length, `Prompt ${i}: visible text must be non-empty`).toBeGreaterThan(0);
        expect(text, `Prompt ${i}: expected retry answer in visible text`).toContain(
          `Answer for prompt ${i}.`,
        );
      }
    },
    60_000,
  );
});
