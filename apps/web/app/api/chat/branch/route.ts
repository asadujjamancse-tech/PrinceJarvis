/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Branch a conversation from a specific message
 * MODULE: Chat API / Branch
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * POST /api/chat/branch
 * Body: { conversationId: string, messageId: string }
 *
 * Creates a new conversation that forks from the given message.
 * All messages up to and including messageId are copied into the branch.
 * The branch tracks its origin via branchFromId / branchFromMsgId.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: { conversationId?: unknown; messageId?: unknown };
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const { conversationId, messageId } = body;

  if (!conversationId || typeof conversationId !== "string") {
    return Response.json({ error: "conversationId is required" }, { status: 400 });
  }
  if (!messageId || typeof messageId !== "string") {
    return Response.json({ error: "messageId is required" }, { status: 400 });
  }

  const original = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });

  if (!original) return Response.json({ error: "Conversation not found" }, { status: 404 });

  const msgIndex = original.messages.findIndex((m) => m.id === messageId);
  if (msgIndex === -1) return Response.json({ error: "Message not found in conversation" }, { status: 404 });

  const messagesToCopy = original.messages.slice(0, msgIndex + 1);
  const branchTitle = `Branch: ${original.title.slice(0, 40)}`;

  try {
    const branch = await prisma.conversation.create({
      data: {
        title: branchTitle,
        mode: original.mode,
        branchFromId: original.id,
        branchFromMsgId: messageId,
        messages: {
          create: messagesToCopy.map((m) => ({
            role: m.role,
            content: m.content,
            model: m.model,
            tokens: m.tokens,
            toolCalls: m.toolCalls,
            toolResults: m.toolResults,
          })),
        },
      },
      include: {
        messages: { orderBy: { createdAt: "asc" } },
      },
    });

    logger.audit("chat-api:branch", "Conversation branched", {
      from: conversationId,
      branch: branch.id,
      atMessage: messageId,
      copiedMessages: messagesToCopy.length,
    });

    return Response.json(branch, { status: 201 });
  } catch (err) {
    logger.error("chat-api:branch", "Branch failed", { error: String(err) });
    return Response.json({ error: "Failed to create branch" }, { status: 500 });
  }
}
