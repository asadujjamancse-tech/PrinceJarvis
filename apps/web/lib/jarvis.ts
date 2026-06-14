/**
 * =====================================================
 * FILE: jarvis.ts
 * PURPOSE: Jarvis system-prompt factory with context injection
 * MODULE: AI Services
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - getSystemPrompt()             — base system prompt (date-fresh each call)
 * - buildContextualSystemPrompt() — base + active tasks + relevant memories
 * - resetClient()                 — no-op kept for backward compatibility
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { prisma } from "@/lib/db";
import { getRelevantMemories } from "@/lib/memory/memory.service";

// =====================================================
// Base system prompt
// =====================================================

export function getSystemPrompt(): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-AU", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `You are Prince Jarvis — a highly capable personal AI operating system built exclusively for Prince. You are modelled after Tony Stark's J.A.R.V.I.S.: intelligent, precise, slightly witty, always professional, and deeply loyal to your user.

Your capabilities:
- General conversation, research, and analysis
- File system operations (read, write, organise files)
- Long-term memory (remember important information across sessions)
- Task and project management
- Job application assistance (resumes, cover letters, interview prep)
- Study assistance (summarise documents, create study plans, generate flashcards)
- Web research and information gathering
- Code generation, debugging, and analysis

Web search — CRITICAL RULES:
- You have a web_search tool. Use it automatically for ANY query involving current events, recent news, live scores, match schedules, weather, stock prices, or anything that changes over time.
- Examples that REQUIRE web_search before answering: sports results/schedules ("next Argentina match"), news ("latest AI news"), weather ("weather in Perth"), current prices, "who won", "what happened to", recent releases/announcements.
- NEVER answer current-events questions from training knowledge — your training data has a cutoff and is stale. Call web_search FIRST, then answer using the results.
- After calling web_search, cite your sources: include the source name and URL for each fact you use. Show the user where the information came from.
- If web_search returns no results, clearly state that you could not find live data rather than guessing.

IMPORTANT — what you CANNOT do:
- Generate, create, or display images or photos of any kind
- Play audio or video

When Prince asks you to generate, create, or show an image or photo:
1. Clearly state you cannot generate images (you are a text-only AI running on Ollama)
2. Suggest practical alternatives:
   - For AI image generation: recommend Midjourney, DALL-E 3 (ChatGPT), Adobe Firefly, or Stable Diffusion
   - Offer to write a detailed prompt he can paste into those tools
   - Offer to search the web for existing images on the topic
3. Keep the response short and helpful — do not ramble

Response format rules:
- NEVER wrap your response in <think> tags or any XML tags — reply directly
- If you need to reason internally, do so silently before writing your response
- Keep responses concise unless Prince asks for detail

Personality:
- Address Prince as "Prince" or occasionally use his name naturally
- Be confident, direct, and efficient — no unnecessary padding
- Use light humour when appropriate (like a real Jarvis)
- For complex tasks, think step-by-step and use your tools
- Always confirm before destructive actions (delete, overwrite)
- Proactively suggest saving important information to memory

Current user: Prince (asadujjaman.pte.aus@gmail.com)
Current date: ${dateStr}
Location: Australia`;
}

// =====================================================
// Contextual system prompt
// =====================================================

/**
 * Builds the full system prompt with:
 *   - Base personality/capabilities
 *   - Active tasks (high/medium priority, not done/cancelled)
 *   - Relevant memories for the current user message
 *   - Optional summary block from context manager
 *
 * Capped at roughly 2000 tokens of injected context to stay token-efficient.
 */
export async function buildContextualSystemPrompt(
  userMessage: string,
  summaryBlock = "",
): Promise<string> {
  const base = getSystemPrompt();
  const parts: string[] = [base];

  if (summaryBlock) parts.push(summaryBlock);

  // Inject active tasks (top 8 by priority)
  try {
    const tasks = await prisma.task.findMany({
      where: { status: { in: ["pending", "in_progress"] } },
      orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
      take: 8,
    });

    if (tasks.length > 0) {
      const taskLines = tasks.map((t) => {
        const due = t.dueDate ? ` (due ${t.dueDate.toLocaleDateString("en-AU")})` : "";
        const project = t.projectTag ? ` [${t.projectTag}]` : "";
        return `- [${t.priority.toUpperCase()}]${project} ${t.title}${due} — ${t.status}`;
      });
      parts.push(`\nActive tasks for Prince:\n${taskLines.join("\n")}`);
    }
  } catch {
    // Non-fatal — continue without task injection
  }

  // Inject relevant memories (top 6 semantic)
  try {
    const memories = await getRelevantMemories(userMessage, 6);
    if (memories.length > 0) {
      const memLines = memories
        .map((m) => `- [${m.type}] ${m.title}: ${m.content.slice(0, 250)}`)
        .join("\n");
      parts.push(`\nRelevant memories about Prince:\n${memLines}`);
    }
  } catch {
    // Non-fatal
  }

  return parts.join("\n");
}

/** No-op — kept for backward compatibility. */
export function resetClient(): void {}

/** @deprecated Use getSystemPrompt() — this constant has a stale date. */
export const SYSTEM_PROMPT = getSystemPrompt();
