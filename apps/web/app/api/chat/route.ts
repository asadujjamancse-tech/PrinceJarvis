/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Chat API — agentic conversation loop with context management
 * MODULE: Chat API
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Phase 2 upgrades:
 * - Context window management: summarises old messages when near token limit
 * - Contextual system prompt: injects active tasks + relevant memories
 * - Auto memory extraction: fire-and-forget after each reply
 * - Planner: decomposes complex multi-step goals
 * - Reflection: self-correction loop for tool-heavy tasks
 * - Search + archive support in GET
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { buildContextualSystemPrompt } from "@/lib/jarvis";
import { JARVIS_TOOLS, executeTool } from "@/lib/agents/tools";
import { manageContext } from "@/lib/conversation/context-manager";
import { extractAndSaveMemories } from "@/lib/memory/auto-extract";
import { createPlan, formatPlan } from "@/lib/agents/planner";
import { reflect, shouldReflect, MAX_REFLECT_ITERATIONS } from "@/lib/agents/reflect";
import {
  ollamaStream,
  ollamaErrorMessage,
  type OllamaMessage,
  type OllamaStreamChunk,
} from "@/lib/ollama";
import { correctSpelling } from "@/lib/preprocessing/spell-correct";
import { routeModel } from "@/lib/routing/model-router";
import { logger } from "@/lib/logger";
import { requireAuth } from "@/lib/api-auth";

export const runtime = "nodejs";

const MAX_TOOL_ITERATIONS = 10;
const MAX_MESSAGE_LENGTH = 32_000;
const DEFAULT_PAGE_SIZE = 20;

// =====================================================
// Stream reader
// =====================================================

/**
 * Reads a streaming Ollama response, separating <think>…</think> blocks
 * from visible content.
 *
 * Returns wasEmpty=true when the model produced only internal reasoning
 * and zero visible answer tokens. The caller is responsible for retrying
 * or injecting a fallback — this function never adds placeholder text.
 *
 * reasoningChars counts the raw characters routed to onDelta(thinking) so
 * the caller can log token economics and decide whether a retry is worth it.
 */
async function readOllamaStream(
  response: Response,
  onDelta: (delta: string, thinking?: string) => void,
): Promise<{
  text: string;
  toolCalls: OllamaStreamChunk["message"]["tool_calls"];
  tokens: number;
  reasoningChars: number;
  wasEmpty: boolean;
}> {
  if (!response.body) throw new Error("Ollama returned an empty response body.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let ndjsonBuf = "";
  let contentBuf = "";
  let text = "";
  let inThink = false;
  let finalChunk: OllamaStreamChunk | null = null;
  let tokens = 0;
  let reasoningChars = 0;

  function processContent(raw: string) {
    contentBuf += raw;
    while (contentBuf.length > 0) {
      if (inThink) {
        const closeIdx = contentBuf.indexOf("</think>");
        if (closeIdx === -1) {
          onDelta("", contentBuf);
          reasoningChars += contentBuf.length;
          contentBuf = "";
          return;
        }
        onDelta("", contentBuf.slice(0, closeIdx));
        reasoningChars += closeIdx;
        contentBuf = contentBuf.slice(closeIdx + "</think>".length);
        inThink = false;
      } else {
        const openIdx = contentBuf.indexOf("<think>");
        if (openIdx === -1) {
          text += contentBuf;
          onDelta(contentBuf);
          contentBuf = "";
          return;
        }
        if (openIdx > 0) {
          const before = contentBuf.slice(0, openIdx);
          text += before;
          onDelta(before);
        }
        contentBuf = contentBuf.slice(openIdx + "<think>".length);
        inThink = true;
      }
    }
  }

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    ndjsonBuf += decoder.decode(value, { stream: true });
    const lines = ndjsonBuf.split("\n");
    ndjsonBuf = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const chunk = JSON.parse(trimmed) as OllamaStreamChunk;
        if (!chunk.done) {
          if (chunk.message?.thinking) {
            onDelta("", chunk.message.thinking);
            reasoningChars += chunk.message.thinking.length;
          }
          if (chunk.message?.content) processContent(chunk.message.content);
        }
        if (chunk.done) { finalChunk = chunk; if (chunk.eval_count) tokens = chunk.eval_count; }
      } catch {}
    }
  }

  if (ndjsonBuf.trim()) {
    try {
      const chunk = JSON.parse(ndjsonBuf.trim()) as OllamaStreamChunk;
      if (chunk.done) { finalChunk = chunk; if (chunk.eval_count) tokens = chunk.eval_count; }
    } catch {}
  }

  if (contentBuf) {
    if (inThink) {
      onDelta("", contentBuf);
      reasoningChars += contentBuf.length;
    } else {
      text += contentBuf;
      onDelta(contentBuf);
    }
  }

  const wasEmpty = !text.trim();

  if (wasEmpty) {
    logger.warn("chat-api:stream", "Empty completion detected", {
      hadReasoning: reasoningChars > 0,
      reasoningChars,
      answerTokens: tokens,
    });
  } else {
    logger.info("chat-api:stream", "Stream parsed", {
      answerChars: text.length,
      answerTokens: tokens,
      reasoningChars,
    });
  }

  return { text, toolCalls: finalChunk?.message?.tool_calls ?? [], tokens, reasoningChars, wasEmpty };
}

// =====================================================
// GET — list conversations
// =====================================================

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? String(DEFAULT_PAGE_SIZE), 10)));
  const search = searchParams.get("search")?.trim() || undefined;
  const showArchived = searchParams.get("archived") === "true";

  const where: Record<string, unknown> = { archived: showArchived };
  if (search) {
    where.OR = [
      { title: { contains: search } },
      { messages: { some: { content: { contains: search } } } },
    ];
  }

  try {
    const [total, conversations] = await Promise.all([
      prisma.conversation.count({ where }),
      prisma.conversation.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, title: true, mode: true, archived: true,
          branchFromId: true, updatedAt: true, createdAt: true,
        },
      }),
    ]);
    return Response.json({ data: conversations, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    logger.error("chat-api:GET", "Failed to fetch conversations", { error: String(err) });
    return Response.json({ error: "Failed to load conversations" }, { status: 500 });
  }
}

// =====================================================
// POST — streaming chat
// =====================================================

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: { message?: unknown; conversationId?: unknown; mode?: unknown };
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const { message, conversationId, mode = "chat" } = body;

  if (typeof message !== "string" || !message.trim()) {
    return Response.json({ error: "message is required" }, { status: 400 });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return Response.json({ error: `Message exceeds ${MAX_MESSAGE_LENGTH} character limit` }, { status: 400 });
  }

  const trimmedMessage = message.trim();

  // Spell-correct before sending to Ollama; persist original so UI shows what user typed
  const spellResult = correctSpelling(trimmedMessage);
  if (spellResult.wasModified) {
    logger.info("chat-api:POST", "Spell corrections applied", {
      original: spellResult.original,
      corrected: spellResult.corrected,
      corrections: spellResult.corrections,
    });
  }
  const correctedMessage = spellResult.corrected;

  // ── Image generation guard ─────────────────────────────────────────────────
  // Detect requests for image/photo generation and return an instant helpful
  // response — Ollama text models cannot generate images, and without this
  // guard the model often produces only internal <think> reasoning with no
  // visible output, leaving an empty bubble in the UI.
  const IMAGE_REQUEST_RE =
    /\b(generate|create|make|draw|show|give\s+me|produce)\b.{0,60}\b(image|photo|picture|pic|illustration|artwork|drawing|painting|render)\b|\b(image|photo|picture|pic)\s+(of|generation|gen)\b/i;

  if (IMAGE_REQUEST_RE.test(correctedMessage)) {
    logger.info("chat-api:POST", "Image generation request detected — returning instant response", { convoId: conversationId ?? "new" });

    const imageReply =
      `I'm a text-only AI running locally on Ollama — I can't generate or display images, Prince.\n\n` +
      `**For AI image generation, try:**\n` +
      `- **[Midjourney](https://midjourney.com)** — best quality, photorealistic & artistic\n` +
      `- **ChatGPT / DALL-E 3** — great for detailed prompts\n` +
      `- **Adobe Firefly** — free tier available\n` +
      `- **Stable Diffusion** (local) — free & private, runs offline\n\n` +
      `**Want me to write you a detailed image prompt?** Just tell me what you're looking for (style, subject, mood, lighting) and I'll craft a prompt you can paste into any of those tools.`;

    // Persist the exchange and return as a one-shot SSE response
    let imageConvoId = typeof conversationId === "string" ? conversationId : null;
    try {
      if (!imageConvoId) {
        const title = trimmedMessage.slice(0, 50) + (trimmedMessage.length > 50 ? "…" : "");
        const convo = await prisma.conversation.create({ data: { title, mode: "chat" } });
        imageConvoId = convo.id;
      }
      await prisma.message.create({ data: { conversationId: imageConvoId, role: "user", content: trimmedMessage } });
      const saved = await prisma.message.create({ data: { conversationId: imageConvoId, role: "assistant", content: imageReply } });
      await prisma.conversation.update({ where: { id: imageConvoId }, data: { updatedAt: new Date() } });

      const enc = new TextEncoder();
      const instant = new ReadableStream({
        start(ctrl) {
          const emit = (d: object) => ctrl.enqueue(enc.encode(`data: ${JSON.stringify(d)}\n\n`));
          emit({ type: "text_delta", delta: imageReply });
          emit({ type: "message_end", messageId: saved.id, conversationId: imageConvoId, tokens: 0 });
          ctrl.close();
        },
      });
      return new Response(instant, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "X-Conversation-Id": imageConvoId,
        },
      });
    } catch (err) {
      logger.error("chat-api:POST", "Failed to persist image-guard response", { error: String(err) });
    }
  }

  // Route to best model for this message
  const route = routeModel(trimmedMessage);
  logger.info("chat-api:POST", "Model routed", { model: route.model, tier: route.tier, reason: route.reason });

  logger.info("chat-api:POST", "Incoming request", {
    hasConversationId: !!conversationId,
    conversationId: conversationId ?? "new",
    messageLength: trimmedMessage.length,
    routedModel: route.model,
    mode,
  });

  // ── Resolve or create conversation ─────────────────────────────────────────
  let convoId: string;
  try {
    if (conversationId && typeof conversationId === "string") {
      // Validate the conversation exists so we get a clear 404 rather than a
      // cryptic FK violation on the message insert below.
      const exists = await prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { id: true },
      });
      if (!exists) {
        logger.warn("chat-api:POST", "Conversation not found", { conversationId });
        return Response.json({ error: "Conversation not found" }, { status: 404 });
      }
      convoId = conversationId;
      logger.info("chat-api:POST", "Resuming conversation", { convoId });
    } else {
      const title = trimmedMessage.slice(0, 50) + (trimmedMessage.length > 50 ? "…" : "");
      const convo = await prisma.conversation.create({
        data: { title, mode: typeof mode === "string" ? mode : "chat" },
      });
      convoId = convo.id;
      logger.info("chat-api:POST", "Created conversation", { convoId, title });
    }
  } catch (err) {
    logger.error("chat-api:POST", "Failed to resolve conversation", { error: String(err) });
    return Response.json({ error: "Database error" }, { status: 500 });
  }

  // ── Persist user message ────────────────────────────────────────────────────
  try {
    await prisma.message.create({
      data: { conversationId: convoId, role: "user", content: trimmedMessage },
    });
    logger.info("chat-api:POST", "User message saved", { convoId });
  } catch (err) {
    logger.error("chat-api:POST", "Failed to save user message", { convoId, error: String(err) });
    return Response.json({ error: "Failed to save message" }, { status: 500 });
  }

  // ── Build context (fetch all messages, manage window) ──────────────────────
  let contextMessages: OllamaMessage[];
  let summaryBlock: string;
  try {
    const allHistory = await prisma.message.findMany({
      where: { conversationId: convoId },
      orderBy: { createdAt: "asc" },
    });
    logger.info("chat-api:POST", "History fetched", {
      convoId,
      messageCount: allHistory.length,
      roles: allHistory.map((m) => m.role),
    });
    const ctx = await manageContext(convoId, allHistory);
    contextMessages = ctx.messages;
    summaryBlock = ctx.summaryBlock;
  } catch (err) {
    logger.error("chat-api:POST", "Failed to build context", { convoId, error: String(err) });
    return Response.json({ error: "Failed to load conversation history" }, { status: 500 });
  }

  // ── Plan + system prompt ────────────────────────────────────────────────────
  let plan;
  let planText: string;
  let systemPrompt: string;
  try {
    // createPlan is now synchronous (regex-only, zero latency)
    plan = createPlan(correctedMessage);
    planText = formatPlan(plan);
    systemPrompt = await buildContextualSystemPrompt(correctedMessage, summaryBlock);
  } catch (err) {
    logger.error("chat-api:POST", "Failed to build system prompt", { convoId, error: String(err) });
    return Response.json({ error: "Failed to initialize request" }, { status: 500 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));

      let fullContent = "";
      let totalTokens = 0;
      let reflectIteration = 0;
      const allToolResults: string[] = [];
      // If the routed model differs from the env default, we may fall back on 404
      const envModel = process.env.OLLAMA_MODEL ?? "qwen3:8b";
      let model = route.model;
      let modelFallbackApplied = false;

      if (plan.steps.length > 1) send({ type: "plan", steps: plan.steps });

      const currentMessages: OllamaMessage[] = [
        { role: "system", content: planText ? `${systemPrompt}\n\n${planText}` : systemPrompt },
        ...contextMessages,
      ];

      try {
        let continueMainLoop = true;
        let mainIterations = 0;

        while (continueMainLoop && mainIterations < MAX_TOOL_ITERATIONS) {
          mainIterations++;
          // Auto-fallback: if the routed model isn't installed, retry once with the env model
          let ollamaResponse: Response;
          try {
            ollamaResponse = await ollamaStream(model, currentMessages, JARVIS_TOOLS, false);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (!modelFallbackApplied && model !== envModel && msg.includes("not installed")) {
              logger.warn("chat-api", "Routed model not found, falling back to env model", { routedModel: model, fallback: envModel });
              model = envModel;
              modelFallbackApplied = true;
              ollamaResponse = await ollamaStream(model, currentMessages, JARVIS_TOOLS, false);
            } else {
              throw err;
            }
          }

          const { text: iterText, toolCalls, tokens, reasoningChars, wasEmpty } = await readOllamaStream(
            ollamaResponse,
            (delta, thinking) => {
              if (thinking) send({ type: "thinking_delta", delta: thinking });
              if (delta) { fullContent += delta; send({ type: "text_delta", delta }); }
            },
          );
          totalTokens += tokens;
          logger.info("chat-api", "Iteration complete", {
            convoId, model, iteration: mainIterations,
            answerTokens: tokens, reasoningChars, wasEmpty,
            hasToolCalls: (toolCalls?.length ?? 0) > 0,
          });

          // ── Retry if model produced only reasoning (no visible answer) ────────
          // qwen3:8b sometimes emits <think>…</think> with nothing after it.
          // We inject a follow-up user prompt asking for the final answer and
          // stream a second call. If that also produces nothing, we emit a
          // clear fallback rather than a silent empty bubble.
          let finalIterText = iterText;
          if (wasEmpty && !(toolCalls?.length)) {
            logger.warn("chat-api", "Reasoning-only response — auto-retrying for final answer", {
              convoId, model, reasoningChars,
            });
            send({ type: "status", message: "Thinking complete, generating response…" });

            // Replace the system prompt with an answer-only directive.
            // Preserving the conversation context but removing the original
            // system prompt prevents the model from re-entering its reasoning
            // loop on the retry.
            const retryMessages: OllamaMessage[] = [
              {
                role: "system",
                content: "Never output chain-of-thought. Only output the final answer for the user.",
              },
              ...currentMessages.slice(1), // context without the original system prompt
            ];

            try {
              const retryResponse = await ollamaStream(model, retryMessages, [], false);
              const {
                text: retryText,
                tokens: retryTokens,
                reasoningChars: retryReasoning,
                wasEmpty: retryEmpty,
              } = await readOllamaStream(
                retryResponse,
                (delta, thinking) => {
                  if (thinking) send({ type: "thinking_delta", delta: thinking });
                  if (delta) { fullContent += delta; send({ type: "text_delta", delta }); }
                },
              );
              totalTokens += retryTokens;

              logger.info("chat-api", "Retry result", {
                convoId, model, retryTokens, retryReasoning, retryEmpty,
                retryChars: retryText.length,
              });

              if (!retryEmpty) {
                finalIterText = retryText;
              } else {
                logger.error("chat-api", "Both attempts produced empty responses", { convoId, model });
                const fallback =
                  "_The model entered extended thinking mode and did not produce a final answer. " +
                  "Try rephrasing your question or starting a new conversation._";
                finalIterText = fallback;
                fullContent += fallback;
                send({ type: "text_delta", delta: fallback });
              }
            } catch (retryErr) {
              logger.error("chat-api", "Retry stream failed", {
                convoId, model, error: String(retryErr),
              });
              const fallback = "_Failed to generate a response after retry. Please try again._";
              finalIterText = fallback;
              fullContent += fallback;
              send({ type: "text_delta", delta: fallback });
            }
          }

          const assistantMsg: OllamaMessage = { role: "assistant", content: finalIterText };
          if (toolCalls && toolCalls.length > 0) assistantMsg.tool_calls = toolCalls;
          currentMessages.push(assistantMsg);

          if (toolCalls && toolCalls.length > 0) {
            for (const tc of toolCalls) {
              send({ type: "tool_start", tool: { id: "", name: tc.function.name, input: tc.function.arguments } });
              const result = await executeTool(tc.function.name, tc.function.arguments);
              allToolResults.push(result);
              send({ type: "tool_result", result: { toolCallId: "", content: result.slice(0, 500) } });
              currentMessages.push({ role: "tool", content: result });
            }
          } else {
            continueMainLoop = false;
          }
        }

        if (mainIterations >= MAX_TOOL_ITERATIONS) {
          const warning = "\n\n⚠️ Reached maximum tool iteration limit.";
          fullContent += warning;
          send({ type: "text_delta", delta: warning });
          logger.warn("chat-api", "Max tool iterations reached", { convoId, mainIterations });
        }

        // Self-correction loop
        while (
          reflectIteration < MAX_REFLECT_ITERATIONS &&
          shouldReflect(correctedMessage, fullContent, allToolResults.length)
        ) {
          reflectIteration++;
          const assessment = await reflect(correctedMessage, fullContent, allToolResults);
          if (assessment.satisfied || !assessment.correction) break;

          currentMessages.push({ role: "user", content: `Please correct this issue: ${assessment.correction}` });

          const corrResponse = await ollamaStream(model, currentMessages, JARVIS_TOOLS, false);
          const { text: corrText, toolCalls: corrTools, tokens: corrTokens } = await readOllamaStream(
            corrResponse,
            (delta, thinking) => {
              if (thinking) send({ type: "thinking_delta", delta: thinking });
              if (delta) { fullContent += delta; send({ type: "text_delta", delta }); }
            },
          );
          totalTokens += corrTokens;

          const corrMsg: OllamaMessage = { role: "assistant", content: corrText };
          if (corrTools && corrTools.length > 0) corrMsg.tool_calls = corrTools;
          currentMessages.push(corrMsg);

          if (corrTools && corrTools.length > 0) {
            for (const tc of corrTools) {
              const result = await executeTool(tc.function.name, tc.function.arguments);
              allToolResults.push(result);
              send({ type: "tool_result", result: { toolCallId: "", content: result.slice(0, 500) } });
              currentMessages.push({ role: "tool", content: result });
            }
          }
        }

        const savedMsg = await prisma.message.create({
          data: { conversationId: convoId, role: "assistant", content: fullContent.trim(), model, tokens: totalTokens },
        });

        await prisma.conversation.update({ where: { id: convoId }, data: { updatedAt: new Date() } });

        send({ type: "message_end", messageId: savedMsg.id, conversationId: convoId, tokens: totalTokens });
        logger.info("chat-api", "Response complete", { convoId, model, totalTokens, mainIterations, reflectIteration });

        // Fire-and-forget memory extraction (use corrected message for better embedding quality)
        extractAndSaveMemories(correctedMessage, fullContent).catch(() => {});
      } catch (err) {
        const errorMsg = ollamaErrorMessage(err);
        logger.error("chat-api", "Stream error", { error: errorMsg, convoId });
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
      "X-Conversation-Id": convoId,
    },
  });
}

// =====================================================
// DELETE
// =====================================================

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return Response.json({ error: "id query parameter is required" }, { status: 400 });

  try {
    await prisma.conversation.delete({ where: { id } });
    logger.audit("chat-api:DELETE", "Conversation deleted", { id });
    return Response.json({ success: true });
  } catch {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }
}

// =====================================================
// PUT — rename / archive
// =====================================================

export async function PUT(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: { id?: unknown; title?: unknown; archived?: unknown };
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const { id, title, archived } = body;
  if (!id || typeof id !== "string") {
    return Response.json({ error: "id is required" }, { status: 400 });
  }

  const updateData: Record<string, unknown> = {};
  if (title !== undefined) {
    if (typeof title !== "string" || !title.trim()) {
      return Response.json({ error: "title must be a non-empty string" }, { status: 400 });
    }
    updateData.title = title.trim().slice(0, 100);
  }
  if (archived !== undefined) updateData.archived = Boolean(archived);

  if (Object.keys(updateData).length === 0) {
    return Response.json({ error: "No fields to update" }, { status: 400 });
  }

  try {
    const updated = await prisma.conversation.update({ where: { id }, data: updateData });
    return Response.json(updated);
  } catch {
    return Response.json({ error: "Conversation not found" }, { status: 404 });
  }
}
