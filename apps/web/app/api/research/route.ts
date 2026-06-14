/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Research agent API — multi-step web research with real SSE streaming
 * MODULE: Research API
 * =====================================================
 *
 * SSE event shapes:
 *   { type: "status",     message: string }
 *   { type: "thinking",   delta: string }
 *   { type: "text_delta", delta: string }
 *   { type: "tool_start", tool: { name, input } }
 *   { type: "tool_result", toolName: string }
 *   { type: "done",       report: string }
 *   { type: "error",      error: string }
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { JARVIS_TOOLS, executeTool } from "@/lib/agents/tools";
import {
  ollamaStream,
  getOllamaModel,
  ollamaErrorMessage,
  type OllamaMessage,
  type OllamaStreamChunk,
} from "@/lib/ollama";
import {
  createThinkParserState,
  parseThinkContent,
  flushThinkParser,
} from "@/lib/stream-utils";
import { logger } from "@/lib/logger";
import { requireAuth } from "@/lib/api-auth";

export const runtime = "nodejs";

const MAX_TOOL_ITERATIONS = 8;
const MAX_QUERY_LENGTH = 2_000;
const RESEARCH_TIMEOUT_MS = 120_000;

// Only expose web_search to the research agent — prevents the model from
// calling memory/task tools instead of actually searching.
const RESEARCH_TOOLS = JARVIS_TOOLS.filter(
  (t) => (t as { function?: { name?: string } }).function?.name === "web_search",
);

// ── Stream a single non-tool Ollama response, appending to fullReport ─────────

async function streamSynthesis(
  model: string,
  messages: OllamaMessage[],
  onText: (t: string) => void,
  onThinking: (t: string) => void,
): Promise<string> {
  const res = await ollamaStream(model, messages, [], false);
  if (!res.body) return "";

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let text = "";
  const thinkState = createThinkParserState();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const chunk = JSON.parse(trimmed) as OllamaStreamChunk;
        if (!chunk.done) {
          if (chunk.message?.thinking) onThinking(chunk.message.thinking);
          if (chunk.message?.content) {
            parseThinkContent(
              chunk.message.content,
              thinkState,
              (t) => { text += t; onText(t); },
              onThinking,
            );
          }
        }
      } catch { /* ignore parse errors */ }
    }
  }

  flushThinkParser(thinkState, (t) => { text += t; onText(t); }, onThinking);
  return text;
}

// ── Route ─────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: { query?: unknown; depth?: unknown };
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const { query, depth = "standard" } = body;

  if (typeof query !== "string" || !query.trim()) {
    return Response.json({ error: "query is required" }, { status: 400 });
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return Response.json({ error: `Query exceeds ${MAX_QUERY_LENGTH} chars` }, { status: 400 });
  }

  const researchDepth = depth === "deep" ? "deep" : "standard";
  const trimmedQuery  = query.trim();
  const encoder       = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));

      let fullReport  = "";
      let fullThinking = "";
      let iterations   = 0;
      let continueLoop = true;
      const model      = getOllamaModel();

      const systemPrompt = `You are Jarvis, an expert research assistant. Your job is to produce a comprehensive, well-structured Markdown research report.

PROCESS:
1. Call web_search to gather current information (${researchDepth === "deep" ? "3–5 searches" : "1–2 searches"})
2. After collecting search results, write a complete Markdown report synthesising all findings
3. Structure with ## headers, bullet points, and tables where useful
4. Cite source URLs inline where available

IMPORTANT RULES:
- You MUST always produce a final written report, even if search results are limited or unavailable
- If search returns no results, write a thorough report from your training knowledge and state this clearly
- Do NOT stop after searching — always follow up with the written report
- Do NOT wrap your report in <think> tags
- Output the report directly, starting with a # heading`;

      const messages: OllamaMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Research this topic and produce a detailed report: ${trimmedQuery}` },
      ];

      const timeoutId = setTimeout(() => {
        send({ type: "error", error: "Research timed out after 2 minutes. Try a more specific query." });
        controller.close();
      }, RESEARCH_TIMEOUT_MS);

      try {
        send({ type: "status", message: "Initialising research agent…" });

        // ── Tool-use loop ────────────────────────────────────────────────────

        while (continueLoop && iterations < MAX_TOOL_ITERATIONS) {
          iterations++;
          send({ type: "status", message: `Querying model (pass ${iterations})…` });

          const ollamaResponse = await ollamaStream(model, messages, RESEARCH_TOOLS, false);
          if (!ollamaResponse.body) throw new Error("Ollama returned empty response body.");

          const reader = ollamaResponse.body.getReader();
          const dec    = new TextDecoder();
          let ndjsonBuf  = "";
          let iterText   = "";
          let finalChunk: OllamaStreamChunk | null = null;
          const thinkState = createThinkParserState();

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            ndjsonBuf += dec.decode(value, { stream: true });
            const lines = ndjsonBuf.split("\n");
            ndjsonBuf   = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              try {
                const chunk = JSON.parse(trimmed) as OllamaStreamChunk;

                if (!chunk.done) {
                  if (chunk.message?.thinking) {
                    fullThinking += chunk.message.thinking;
                    send({ type: "thinking", delta: chunk.message.thinking });
                  }
                  if (chunk.message?.content) {
                    parseThinkContent(
                      chunk.message.content,
                      thinkState,
                      (txt) => { iterText += txt; fullReport += txt; send({ type: "text_delta", delta: txt }); },
                      (thk) => { fullThinking += thk; send({ type: "thinking", delta: thk }); },
                    );
                  }
                }

                if (chunk.done) finalChunk = chunk;
              } catch { /* skip unparseable lines */ }
            }
          }

          // Flush think-parser
          flushThinkParser(
            thinkState,
            (txt) => { iterText += txt; fullReport += txt; send({ type: "text_delta", delta: txt }); },
            (thk) => { fullThinking += thk; send({ type: "thinking", delta: thk }); },
          );

          // Flush trailing NDJSON buffer
          if (ndjsonBuf.trim()) {
            try {
              const chunk = JSON.parse(ndjsonBuf.trim()) as OllamaStreamChunk;
              if (chunk.done) finalChunk = chunk;
            } catch { /* ignore */ }
          }

          const toolCalls = finalChunk?.message?.tool_calls ?? [];
          const assistantMsg: OllamaMessage = { role: "assistant", content: iterText };
          if (toolCalls.length > 0) assistantMsg.tool_calls = toolCalls;
          messages.push(assistantMsg);

          if (toolCalls.length > 0) {
            for (const tc of toolCalls) {
              send({ type: "tool_start", tool: { name: tc.function.name, input: tc.function.arguments } });
              send({ type: "status", message: `Searching: ${(tc.function.arguments as { query?: string })?.query ?? tc.function.name}…` });

              const result = await executeTool(tc.function.name, tc.function.arguments);
              send({ type: "tool_result", toolName: tc.function.name });
              messages.push({ role: "tool", content: result });
            }
            continueLoop = true;
          } else {
            continueLoop = false;
          }
        }

        // ── Fallback: model used think-only output, surface thinking ─────────

        if (!fullReport.trim() && fullThinking.trim()) {
          const thinkFallback = `## Research Notes\n\n${fullThinking.slice(0, 3000)}`;
          fullReport = thinkFallback;
          send({ type: "text_delta", delta: thinkFallback });
        }

        // ── Fallback: model produced nothing at all — force a synthesis call ──

        if (!fullReport.trim()) {
          send({ type: "status", message: "Synthesising from knowledge base…" });

          const synthMessages: OllamaMessage[] = [
            {
              role: "system",
              content: "You are Jarvis, an expert research assistant. Write comprehensive, well-structured Markdown reports. Always output a complete report — never refuse or give a one-liner.",
            },
            {
              role: "user",
              content: `Write a comprehensive research report on: "${trimmedQuery}"\n\nInclude: key facts, background context, current developments, important considerations, and a summary. Use ## headers and bullet points. Note that this is from your training knowledge as live search is currently unavailable.`,
            },
          ];

          send({ type: "text_delta", delta: "" }); // signal start of synthesis

          const synthText = await streamSynthesis(
            model,
            synthMessages,
            (t) => { fullReport += t; send({ type: "text_delta", delta: t }); },
            (t) => { fullThinking += t; send({ type: "thinking", delta: t }); },
          );

          if (!synthText.trim()) {
            // Ultimate fallback if even direct synthesis fails
            const errMsg = `# Research: ${trimmedQuery}\n\n> **Note:** The AI model did not produce a report. Please check that Ollama is running (\`ollama serve\`) and a model is available (\`ollama list\`).`;
            fullReport = errMsg;
            send({ type: "text_delta", delta: errMsg });
          }
        }

        // ── Persist session ───────────────────────────────────────────────────

        try {
          await prisma.researchSession.create({
            data: {
              title: trimmedQuery.slice(0, 80) + (trimmedQuery.length > 80 ? "…" : ""),
              query: trimmedQuery,
              report: fullReport,
              depth: researchDepth,
            },
          });
        } catch (saveErr) {
          logger.warn("research-api", "Failed to save research session", { error: String(saveErr) });
        }

        logger.info("research-api", "Research complete", {
          query: trimmedQuery, depth: researchDepth, model, iterations, reportLength: fullReport.length,
        });
        send({ type: "status", message: "Research complete" });
        send({ type: "done", report: fullReport });
      } catch (err) {
        const errorMsg = ollamaErrorMessage(err);
        logger.error("research-api", "Stream error", { error: errorMsg, query: trimmedQuery });
        send({ type: "error", error: errorMsg });
      } finally {
        clearTimeout(timeoutId);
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
