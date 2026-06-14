/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Export a conversation as JSON or Markdown
 * MODULE: Chat API / Export
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * GET /api/chat/export?id=<conversationId>&format=json|markdown
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const format = searchParams.get("format") ?? "markdown";

  if (!id) return Response.json({ error: "id is required" }, { status: 400 });

  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });

  if (!conversation) return Response.json({ error: "Conversation not found" }, { status: 404 });

  if (format === "json") {
    const payload = {
      id: conversation.id,
      title: conversation.title,
      mode: conversation.mode,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      summary: conversation.summary,
      messages: conversation.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        model: m.model,
        tokens: m.tokens,
        createdAt: m.createdAt,
      })),
    };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="conversation-${id.slice(0, 8)}.json"`,
      },
    });
  }

  // Markdown export
  const lines: string[] = [
    `# ${conversation.title}`,
    ``,
    `*Exported from Prince Jarvis | ${new Date().toLocaleDateString("en-AU")}*`,
    `*Mode: ${conversation.mode} | Created: ${conversation.createdAt.toLocaleDateString("en-AU")}*`,
    ``,
  ];

  if (conversation.summary) {
    lines.push(`## Conversation Summary`, ``, conversation.summary, ``);
  }

  lines.push(`## Messages`, ``);

  for (const msg of conversation.messages) {
    if (msg.role === "user") {
      lines.push(`### 👤 Prince`, ``);
    } else if (msg.role === "assistant") {
      lines.push(`### 🤖 Jarvis${msg.model ? ` *(${msg.model})*` : ""}`, ``);
    } else {
      continue; // Skip tool messages in export
    }
    lines.push(msg.content, ``);
    lines.push(`---`, ``);
  }

  const markdown = lines.join("\n");
  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown",
      "Content-Disposition": `attachment; filename="conversation-${id.slice(0, 8)}.md"`,
    },
  });
}
