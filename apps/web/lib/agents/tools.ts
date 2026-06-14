/**
 * =====================================================
 * FILE: tools.ts
 * PURPOSE: Tool definitions and executor for the Jarvis agentic loop
 * MODULE: Agent Tools
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - Export JARVIS_TOOLS array (Ollama OpenAI-compatible format)
 * - Export executeTool() dispatcher that runs the correct handler
 * - Enforce path-traversal prevention on every filesystem operation
 * - Implement real web search with Brave API + DuckDuckGo fallback
 * - Task management: create, update, complete, list tasks
 * - Flashcard creation and listing
 * - Job match analysis
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

// =====================================================
// Framework Imports
// =====================================================
import type { OllamaTool } from "@/lib/ollama";
import { ollamaComplete, getOllamaModel } from "@/lib/ollama";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

// =====================================================
// Database Imports
// =====================================================
import { prisma } from "@/lib/db";

// =====================================================
// Utility Imports
// =====================================================
import { validateFilePath } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { webSearch } from "@/lib/search/web-search";

// =====================================================
// Constants
// =====================================================

const MAX_FILE_READ_BYTES = 8_000;
const MAX_SEARCH_RESULTS = 20;
const MAX_SEARCH_DEPTH = 8;

// =====================================================
// Tool Definitions
// =====================================================

export const JARVIS_TOOLS: OllamaTool[] = [
  // ── File system ──────────────────────────────────────────────────────────
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read the contents of a file from the filesystem",
      parameters: {
        type: "object",
        properties: {
          file_path: { type: "string", description: "Absolute or ~-relative path to the file" },
        },
        required: ["file_path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "write_file",
      description: "Write content to a file inside the user's home directory. Creates the file if it doesn't exist.",
      parameters: {
        type: "object",
        properties: {
          file_path: { type: "string", description: "Absolute or ~-relative path to write to" },
          content: { type: "string", description: "Content to write" },
        },
        required: ["file_path", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_directory",
      description: "List files and folders in a directory",
      parameters: {
        type: "object",
        properties: {
          directory_path: { type: "string", description: "Path to directory to list" },
        },
        required: ["directory_path"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_files",
      description: "Search for files by name or content pattern",
      parameters: {
        type: "object",
        properties: {
          directory: { type: "string", description: "Directory to search in" },
          pattern: { type: "string", description: "Search pattern or keyword" },
          search_content: { type: "boolean", description: "If true, search file contents too" },
        },
        required: ["directory", "pattern"],
      },
    },
  },
  // ── Web search ───────────────────────────────────────────────────────────
  {
    type: "function",
    function: {
      name: "web_search",
      description:
        "Search the web for information. Uses Brave Search if SEARCH_API_KEY is configured, DuckDuckGo otherwise.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query" },
          num_results: { type: "number", description: "Number of results (default 5, max 10)" },
        },
        required: ["query"],
      },
    },
  },
  // ── Memory ───────────────────────────────────────────────────────────────
  {
    type: "function",
    function: {
      name: "save_memory",
      description: "Save important information to long-term memory for future recall",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short title for the memory" },
          content: { type: "string", description: "The information to remember" },
          type: {
            type: "string",
            description: "Type: preference | project | person | goal | fact | career | work | study",
          },
          importance: { type: "number", description: "Importance 1–10 (default 5)" },
          tags: { type: "array", items: { type: "string" }, description: "Tags for categorisation" },
        },
        required: ["title", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_memory",
      description: "Search through saved long-term memories using semantic similarity",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search query" },
          type: { type: "string", description: "Filter by type (optional)" },
          limit: { type: "number", description: "Max results (default 5)" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_memory",
      description: "Update an existing memory by ID",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Memory ID" },
          title: { type: "string", description: "New title" },
          content: { type: "string", description: "New content" },
          importance: { type: "number", description: "New importance 1–10" },
        },
        required: ["id"],
      },
    },
  },
  // ── Tasks ─────────────────────────────────────────────────────────────────
  {
    type: "function",
    function: {
      name: "create_task",
      description: "Create a task or reminder",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Task title" },
          description: { type: "string", description: "Task description" },
          priority: { type: "string", description: "low | medium | high" },
          due_date: { type: "string", description: "Due date in ISO 8601 format" },
          recurrence: { type: "string", description: "daily | weekly | monthly | null" },
          project_tag: { type: "string", description: "Project or category tag" },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_task",
      description: "Update an existing task — change status, priority, title, or due date",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Task ID" },
          title: { type: "string", description: "New title" },
          status: { type: "string", description: "pending | in_progress | done | cancelled" },
          priority: { type: "string", description: "low | medium | high" },
          due_date: { type: "string", description: "ISO 8601 date" },
          description: { type: "string", description: "New description" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "complete_task",
      description: "Mark a task as done",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Task ID" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_tasks",
      description: "List active tasks, optionally filtered by status or project",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", description: "pending | in_progress | done | all" },
          project_tag: { type: "string", description: "Filter by project tag" },
          limit: { type: "number", description: "Max tasks to return (default 10)" },
        },
      },
    },
  },
  // ── System ────────────────────────────────────────────────────────────────
  {
    type: "function",
    function: {
      name: "get_system_info",
      description: "Get information about the system, current date/time, timezone, etc.",
      parameters: { type: "object", properties: {} },
    },
  },
  // ── Jobs ──────────────────────────────────────────────────────────────────
  {
    type: "function",
    function: {
      name: "generate_cover_letter",
      description: "Generate a tailored cover letter for a job application using the user's saved resume",
      parameters: {
        type: "object",
        properties: {
          job_title: { type: "string", description: "The job title" },
          company: { type: "string", description: "Company name" },
          job_description: { type: "string", description: "Job description or requirements" },
          resume_category: {
            type: "string",
            description: "Category of resume: it | warehouse | tiling | hospitality | cleaning | general",
          },
        },
        required: ["job_title", "company"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "analyze_job_match",
      description:
        "Analyse how well Prince's resume matches a job description — returns match score, missing keywords, and ATS optimisation tips",
      parameters: {
        type: "object",
        properties: {
          job_title: { type: "string", description: "The job title" },
          job_description: { type: "string", description: "Job description text" },
          resume_category: { type: "string", description: "Resume category to compare against" },
        },
        required: ["job_title", "job_description"],
      },
    },
  },
  // ── Study ─────────────────────────────────────────────────────────────────
  {
    type: "function",
    function: {
      name: "create_flashcard",
      description: "Create a study flashcard in a named deck",
      parameters: {
        type: "object",
        properties: {
          deck: { type: "string", description: "Deck name (default: general)" },
          front: { type: "string", description: "Question / front of the card" },
          back: { type: "string", description: "Answer / back of the card" },
          tags: { type: "array", items: { type: "string" }, description: "Tags" },
          difficulty: { type: "number", description: "Difficulty 1–5 (default 3)" },
        },
        required: ["front", "back"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_flashcards",
      description: "List flashcards in a deck, optionally filtering to cards due for review",
      parameters: {
        type: "object",
        properties: {
          deck: { type: "string", description: "Deck name (omit for all decks)" },
          due_only: { type: "boolean", description: "If true, only return cards due for review" },
          limit: { type: "number", description: "Max cards to return (default 10)" },
        },
      },
    },
  },
];

// =====================================================
// Individual tool handlers
// =====================================================

async function handleReadFile(input: Record<string, unknown>): Promise<string> {
  const safePath = validateFilePath(input.file_path as string);
  if (!fs.existsSync(safePath)) return `Error: File not found: ${safePath}`;
  const stat = fs.statSync(safePath);
  if (stat.isDirectory()) return `Error: "${safePath}" is a directory. Use list_directory instead.`;

  logger.audit("tools:read_file", "File read", { path: safePath });
  const content = fs.readFileSync(safePath, "utf-8");
  const truncated = content.slice(0, MAX_FILE_READ_BYTES);
  const suffix =
    content.length > MAX_FILE_READ_BYTES
      ? `\n\n[... truncated — ${content.length - MAX_FILE_READ_BYTES} additional bytes not shown]`
      : "";
  return truncated + suffix;
}

async function handleWriteFile(input: Record<string, unknown>): Promise<string> {
  const safePath = validateFilePath(input.file_path as string);
  const content = input.content as string;
  fs.mkdirSync(path.dirname(safePath), { recursive: true });
  fs.writeFileSync(safePath, content, "utf-8");
  logger.audit("tools:write_file", "File written", { path: safePath, bytes: content.length });
  return `File written successfully: ${safePath}`;
}

async function handleListDirectory(input: Record<string, unknown>): Promise<string> {
  const safePath = validateFilePath(input.directory_path as string);
  if (!fs.existsSync(safePath)) return `Error: Directory not found: ${safePath}`;
  if (!fs.statSync(safePath).isDirectory()) return `Error: "${safePath}" is not a directory.`;

  const entries = fs.readdirSync(safePath, { withFileTypes: true });
  const result = entries.map((e) => {
    const full = path.join(safePath, e.name);
    return { name: e.name, type: e.isDirectory() ? "directory" : "file", size: e.isFile() ? fs.statSync(full).size : undefined };
  });
  return JSON.stringify(result, null, 2);
}

async function handleSearchFiles(input: Record<string, unknown>): Promise<string> {
  const safeDir = validateFilePath(input.directory as string);
  const pattern = (input.pattern as string).toLowerCase();
  const searchContent = Boolean(input.search_content);
  const results: string[] = [];

  function walk(dir: string, depth: number): void {
    if (depth > MAX_SEARCH_DEPTH || results.length >= MAX_SEARCH_RESULTS) return;
    if (!fs.existsSync(dir)) return;
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }

    for (const e of entries) {
      if (results.length >= MAX_SEARCH_RESULTS) break;
      const full = path.join(dir, e.name);
      if (e.name.toLowerCase().includes(pattern)) {
        results.push(full);
      } else if (searchContent && e.isFile()) {
        try { if (fs.readFileSync(full, "utf-8").toLowerCase().includes(pattern)) results.push(full); } catch {}
      }
      if (e.isDirectory()) walk(full, depth + 1);
    }
  }

  walk(safeDir, 0);
  return results.length > 0
    ? `Found ${results.length} result(s):\n${results.join("\n")}`
    : "No files found matching the pattern.";
}

async function handleWebSearch(input: Record<string, unknown>): Promise<string> {
  const query = input.query as string;
  const count = Math.min(Number(input.num_results) || 5, 10);
  const response = await webSearch(query, count);
  // Return JSON so the ToolCallBlock can render rich source cards.
  // The LLM also handles JSON tool results well.
  return JSON.stringify(response);
}

async function handleSaveMemory(input: Record<string, unknown>): Promise<string> {
  const { generateEmbedding, serializeEmbedding } = await import("@/lib/memory/embeddings");
  const rawTags = Array.isArray(input.tags) ? (input.tags as unknown[]).filter((t): t is string => typeof t === "string") : [];
  const text = `${input.title} ${input.content}`;
  const embedding = await generateEmbedding(text as string);

  const memory = await prisma.memory.create({
    data: {
      title: input.title as string,
      content: input.content as string,
      type: (input.type as string) || "fact",
      importance: Number(input.importance) || 5,
      tags: JSON.stringify(rawTags),
      embedding: embedding ? serializeEmbedding(embedding) : null,
    },
  });
  return `Memory saved (ID: ${memory.id}) — "${memory.title}"`;
}

async function handleSearchMemory(input: Record<string, unknown>): Promise<string> {
  const { getRelevantMemories } = await import("@/lib/memory/memory.service");
  const q = input.query as string;
  const limit = Math.min(Number(input.limit) || 5, 20);
  const memories = await getRelevantMemories(q, limit);

  if (memories.length === 0) return "No memories found for that query.";
  return memories
    .map((m) => `[${m.type.toUpperCase()}] ${m.title}\n${m.content}${m.tags.length ? `\nTags: ${m.tags.join(", ")}` : ""}`)
    .join("\n\n---\n\n");
}

async function handleUpdateMemory(input: Record<string, unknown>): Promise<string> {
  const { updateMemory } = await import("@/lib/memory/memory.service");
  try {
    const updated = await updateMemory(input.id as string, {
      title: input.title as string | undefined,
      content: input.content as string | undefined,
      importance: input.importance !== undefined ? Number(input.importance) : undefined,
    });
    return `Memory updated: "${updated.title}"`;
  } catch {
    return `Error: Memory with ID "${input.id}" not found.`;
  }
}

async function handleCreateTask(input: Record<string, unknown>): Promise<string> {
  const validPriorities = ["low", "medium", "high"] as const;
  const validRecurrences = ["daily", "weekly", "monthly"];
  const priority = validPriorities.includes(input.priority as (typeof validPriorities)[number])
    ? (input.priority as string)
    : "medium";
  const recurrence =
    input.recurrence && validRecurrences.includes(input.recurrence as string)
      ? (input.recurrence as string)
      : null;

  const task = await prisma.task.create({
    data: {
      title: input.title as string,
      description: input.description as string | undefined,
      priority,
      recurrence,
      projectTag: (input.project_tag as string) || null,
      dueDate: input.due_date ? new Date(input.due_date as string) : undefined,
    },
  });
  return `Task created: "${task.title}" (ID: ${task.id}, Priority: ${task.priority}${recurrence ? `, Recurrence: ${recurrence}` : ""})`;
}

async function handleUpdateTask(input: Record<string, unknown>): Promise<string> {
  const validStatuses = ["pending", "in_progress", "done", "cancelled"];
  const validPriorities = ["low", "medium", "high"];
  const updateData: Record<string, unknown> = {};

  if (input.title) updateData.title = input.title;
  if (input.description !== undefined) updateData.description = input.description;
  if (input.status && validStatuses.includes(input.status as string)) updateData.status = input.status;
  if (input.priority && validPriorities.includes(input.priority as string)) updateData.priority = input.priority;
  if (input.due_date) {
    const d = new Date(input.due_date as string);
    if (!isNaN(d.getTime())) updateData.dueDate = d;
  }

  try {
    const task = await prisma.task.update({ where: { id: input.id as string }, data: updateData });
    return `Task updated: "${task.title}" — status: ${task.status}`;
  } catch {
    return `Error: Task with ID "${input.id}" not found.`;
  }
}

async function handleCompleteTask(input: Record<string, unknown>): Promise<string> {
  try {
    const task = await prisma.task.update({
      where: { id: input.id as string },
      data: { status: "done", completedAt: new Date() },
    });
    return `Task completed: "${task.title}"`;
  } catch {
    return `Error: Task with ID "${input.id}" not found.`;
  }
}

async function handleListTasks(input: Record<string, unknown>): Promise<string> {
  const limit = Math.min(Number(input.limit) || 10, 50);
  const rawStatus = input.status as string | undefined;
  const projectTag = input.project_tag as string | undefined;

  const where: Record<string, unknown> = {};
  if (rawStatus && rawStatus !== "all") {
    where.status = rawStatus;
  } else if (!rawStatus) {
    where.status = { not: "cancelled" };
  }
  if (projectTag) where.projectTag = projectTag;

  const tasks = await prisma.task.findMany({
    where,
    orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
    take: limit,
  });

  if (tasks.length === 0) return "No tasks found.";
  return tasks
    .map((t) => {
      const due = t.dueDate ? ` | Due: ${t.dueDate.toLocaleDateString("en-AU")}` : "";
      const rec = t.recurrence ? ` | 🔁 ${t.recurrence}` : "";
      const proj = t.projectTag ? ` [${t.projectTag}]` : "";
      return `${t.id}: [${t.priority.toUpperCase()}]${proj} ${t.title} — ${t.status}${due}${rec}`;
    })
    .join("\n");
}

async function handleGetSystemInfo(): Promise<string> {
  const now = new Date();
  return JSON.stringify(
    {
      date: now.toLocaleDateString("en-AU"),
      time: now.toLocaleTimeString("en-AU"),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      platform: process.platform,
      home: os.homedir(),
      node_version: process.version,
      utc_iso: now.toISOString(),
    },
    null,
    2,
  );
}

async function handleGenerateCoverLetter(input: Record<string, unknown>): Promise<string> {
  const jobTitle = input.job_title as string;
  const company = input.company as string;
  const jobDescription = (input.job_description as string) || "";
  const category = (input.resume_category as string) || undefined;

  let resumeContent = "";
  const resume = await prisma.resume.findFirst({
    where: { isActive: true, ...(category ? { category } : {}) },
    orderBy: { createdAt: "desc" },
  });
  if (resume) resumeContent = resume.content;

  const model = getOllamaModel();
  const letter = await ollamaComplete(model, [
    {
      role: "user",
      content: `Write a compelling, professional cover letter for:
Company: ${company}
Role: ${jobTitle}
Job Description: ${jobDescription || "Not provided"}
${resumeContent ? `\nMy Resume:\n${resumeContent}` : "Use my general background as a skilled professional."}

Instructions:
- Write in first person, address to the hiring manager
- 3–4 paragraphs, professional yet engaging
- Highlight the most relevant experience for this specific role
- End with a confident call to action`,
    },
  ]);

  return letter || "Cover letter generation produced no output. Please try again.";
}

async function handleAnalyzeJobMatch(input: Record<string, unknown>): Promise<string> {
  const jobTitle = input.job_title as string;
  const jobDescription = input.job_description as string;
  const category = input.resume_category as string | undefined;

  const resume = await prisma.resume.findFirst({
    where: { isActive: true, ...(category ? { category } : {}) },
    orderBy: { createdAt: "desc" },
  });

  if (!resume) {
    return "No resume found. Please upload a resume in the Jobs section first.";
  }

  const model = getOllamaModel();
  const analysis = await ollamaComplete(model, [
    {
      role: "system",
      content: "You are an ATS and recruitment expert. Analyse resume vs job description and provide actionable feedback.",
    },
    {
      role: "user",
      content: `Analyse this resume against the job description:

JOB TITLE: ${jobTitle}
JOB DESCRIPTION:
${jobDescription.slice(0, 2000)}

RESUME:
${resume.content.slice(0, 2000)}

Provide:
1. Match score (0–100%) with brief rationale
2. Top 5 matching keywords/skills
3. Top 5 missing keywords/skills
4. 3 specific ATS optimisation suggestions
5. Overall recommendation (apply / tailor first / skip)

Format clearly with headers.`,
    },
  ]);

  return analysis || "Job analysis produced no output. Please try again.";
}

async function handleCreateFlashcard(input: Record<string, unknown>): Promise<string> {
  const difficulty = Math.min(5, Math.max(1, Number(input.difficulty) || 3));
  const tags = Array.isArray(input.tags) ? (input.tags as string[]) : [];

  const card = await prisma.studyCard.create({
    data: {
      deck: (input.deck as string) || "general",
      front: input.front as string,
      back: input.back as string,
      tags: JSON.stringify(tags),
      difficulty,
    },
  });
  return `Flashcard created (ID: ${card.id}) in deck "${card.deck}":\nQ: ${card.front}\nA: ${card.back}`;
}

async function handleListFlashcards(input: Record<string, unknown>): Promise<string> {
  const limit = Math.min(Number(input.limit) || 10, 50);
  const deck = input.deck as string | undefined;
  const dueOnly = Boolean(input.due_only);

  const where: Record<string, unknown> = {};
  if (deck) where.deck = deck;
  if (dueOnly) where.nextReview = { lte: new Date() };

  const cards = await prisma.studyCard.findMany({
    where,
    orderBy: [{ nextReview: "asc" }, { createdAt: "desc" }],
    take: limit,
  });

  if (cards.length === 0) return dueOnly ? "No cards due for review right now." : "No flashcards found.";

  return cards
    .map((c) => {
      const due = c.nextReview <= new Date() ? " ⏰ DUE" : "";
      return `[${c.deck}] ${c.id}${due}\nQ: ${c.front}\nA: ${c.back}`;
    })
    .join("\n\n---\n");
}

// =====================================================
// Dispatcher
// =====================================================

export async function executeTool(
  toolName: string,
  toolInput: Record<string, unknown>,
): Promise<string> {
  logger.info("tools", `Executing tool: ${toolName}`, { input: toolInput });

  try {
    switch (toolName) {
      case "read_file":            return await handleReadFile(toolInput);
      case "write_file":           return await handleWriteFile(toolInput);
      case "list_directory":       return await handleListDirectory(toolInput);
      case "search_files":         return await handleSearchFiles(toolInput);
      case "web_search":           return await handleWebSearch(toolInput);
      case "save_memory":          return await handleSaveMemory(toolInput);
      case "search_memory":        return await handleSearchMemory(toolInput);
      case "update_memory":        return await handleUpdateMemory(toolInput);
      case "create_task":          return await handleCreateTask(toolInput);
      case "update_task":          return await handleUpdateTask(toolInput);
      case "complete_task":        return await handleCompleteTask(toolInput);
      case "list_tasks":           return await handleListTasks(toolInput);
      case "get_system_info":      return await handleGetSystemInfo();
      case "generate_cover_letter": return await handleGenerateCoverLetter(toolInput);
      case "analyze_job_match":    return await handleAnalyzeJobMatch(toolInput);
      case "create_flashcard":     return await handleCreateFlashcard(toolInput);
      case "list_flashcards":      return await handleListFlashcards(toolInput);
      default:
        return `Unknown tool: "${toolName}". This tool is not implemented.`;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error("tools", `Tool "${toolName}" failed`, { error: message });
    return `Tool error (${toolName}): ${message}`;
  }
}
