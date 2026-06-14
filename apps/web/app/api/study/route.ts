/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Study assistant API — stateless streaming that never creates
 *          conversation records. Each call is a one-shot generation.
 * MODULE: Study API
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - POST /api/study — run a study-mode prompt and stream the result
 * - Supports modes: summarize | study-plan | flashcards | quiz | explain
 * - Does NOT write to the Conversation or Message tables
 *
 * SSE event shapes:
 *   { type: "text_delta", delta: string }
 *   { type: "done" }
 *   { type: "error", error: string }
 *
 * Dependencies:
 * - lib/ollama
 * - lib/jarvis (system prompt base)
 * - lib/logger
 *
 * Last Updated: 2026-06-13
 * =====================================================
 */

// =====================================================
// Framework Imports
// =====================================================
import { NextRequest } from "next/server";

// =====================================================
// AI Services
// =====================================================
import {
  ollamaStream,
  getOllamaModel,
  ollamaErrorMessage,
  OllamaMessage,
  OllamaStreamChunk,
} from "@/lib/ollama";

// =====================================================
// Utility Imports
// =====================================================
import { logger } from "@/lib/logger";
import { requireAuth } from "@/lib/api-auth";

// =====================================================
// Constants
// =====================================================

export const runtime = "nodejs";

const MAX_INPUT_LENGTH = 50_000;

type StudyMode = "summarize" | "study-plan" | "flashcards" | "quiz" | "explain";

const VALID_MODES: StudyMode[] = ["summarize", "study-plan", "flashcards", "quiz", "explain"];

// =====================================================
// Prompt builders
// =====================================================

function buildPrompt(mode: StudyMode, input: string): string {
  switch (mode) {
    case "summarize":
      return `Please provide a comprehensive summary of the following content. Use bullet points for key concepts, include important dates, names, and formulas if present, and end with a "Key Takeaways" section:\n\n${input}`;

    case "study-plan":
      return `Create a detailed, actionable study plan for the following subject or exam. Include:
- Daily schedule breakdown
- Key topics to cover in priority order
- Recommended resources (books, online courses, videos)
- Practice exercises and self-assessment checkpoints
- Review milestones and progress markers

Subject/exam context:\n${input}`;

    case "flashcards":
      return `Generate 15 study flashcards for the following topic. Format each card exactly as:

**Q:** [Question]
**A:** [Answer]

Make questions progressively more challenging. Topic:\n${input}`;

    case "quiz":
      return `Create 10 multiple choice quiz questions for the following topic. For each question:
- Present 4 options (A, B, C, D)
- Mark the correct answer with ✓
- Provide a brief explanation of why it is correct

Topic:\n${input}`;

    case "explain":
      return `Provide a thorough, clear explanation of the following concept. Use:
- Plain language analogies
- Concrete real-world examples
- Step-by-step breakdowns where appropriate
- Common misconceptions to avoid

Concept:\n${input}`;
  }
}

// =====================================================
// Route handler
// =====================================================

/**
 * POST /api/study
 * Body: { mode: StudyMode, input: string }
 *
 * Streams the study assistant response as SSE without persisting anything
 * to the conversation database. This keeps the chat history clean.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: { mode?: unknown; input?: unknown };

  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { mode, input } = body;

  // ── Validation ────────────────────────────────────────────────────────────
  if (typeof input !== "string" || !input.trim()) {
    return Response.json({ error: "input is required" }, { status: 400 });
  }
  if (input.length > MAX_INPUT_LENGTH) {
    return Response.json({ error: `Input exceeds maximum length of ${MAX_INPUT_LENGTH} characters` }, { status: 400 });
  }

  const studyMode: StudyMode = VALID_MODES.includes(mode as StudyMode)
    ? (mode as StudyMode)
    : "summarize";

  const userPrompt = buildPrompt(studyMode, input.trim());

  const messages: OllamaMessage[] = [
    {
      role: "system",
      content: "You are a knowledgeable and patient study assistant. Your responses are well-structured, easy to understand, and tailored to help the user learn effectively. Use Markdown formatting for clarity.",
    },
    { role: "user", content: userPrompt },
  ];

  const encoder = new TextEncoder();
  const model = getOllamaModel();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      try {
        const ollamaResponse = await ollamaStream(model, messages);

        if (!ollamaResponse.body) {
          throw new Error("Ollama returned an empty response body.");
        }

        const reader = ollamaResponse.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const chunk = JSON.parse(trimmed) as OllamaStreamChunk;
              if (!chunk.done && chunk.message?.content) {
                send({ type: "text_delta", delta: chunk.message.content });
              }
            } catch {
              // Malformed NDJSON — skip
            }
          }
        }

        // Flush remaining buffer
        if (buffer.trim()) {
          try {
            const chunk = JSON.parse(buffer.trim()) as OllamaStreamChunk;
            if (chunk.message?.content) {
              send({ type: "text_delta", delta: chunk.message.content });
            }
          } catch {}
        }

        logger.info("study-api", "Study generation complete", { mode: studyMode, model });
        send({ type: "done" });
      } catch (err) {
        const errorMsg = ollamaErrorMessage(err);
        logger.error("study-api", "Stream error", { error: errorMsg, mode: studyMode });
        send({ type: "error", error: errorMsg });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
