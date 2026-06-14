/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Settings API — read and persist user/app configuration
 * MODULE: Settings API
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - GET  /api/settings — return all settings (secrets masked)
 * - POST /api/settings — upsert settings; hot-reloads key env vars
 *
 * Last Updated: 2026-06-13
 * =====================================================
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";

const SECRET_KEYS = ["KEY", "SECRET", "TOKEN", "PASSWORD"];

function isSecretKey(key: string) {
  return SECRET_KEYS.some((k) => key.toUpperCase().includes(k));
}

function maskValue(value: string) {
  if (!value) return "";
  return `${value.slice(0, 8)}${"•".repeat(Math.max(0, value.length - 8))}`;
}

export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const settings = await prisma.settings.findMany();
  const masked: Record<string, string> = {};

  for (const { key, value } of settings) {
    masked[key] = isSecretKey(key) ? maskValue(value) : value;
  }

  return Response.json(masked);
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const body = await req.json();

  const ops: Promise<unknown>[] = [];

  for (const [key, rawValue] of Object.entries(body)) {
    if (typeof rawValue !== "string") continue;

    const value = rawValue.trim();
    // Skip masked values — user hasn't changed them
    if (value.includes("•")) continue;

    // Hot-reload runtime env vars without a server restart
    if (key === "OLLAMA_ENDPOINT" && value) process.env.OLLAMA_ENDPOINT = value;
    if (key === "OLLAMA_MODEL" && value) process.env.OLLAMA_MODEL = value;
    if (key === "BRAVE_SEARCH_API_KEY" && value) process.env.BRAVE_SEARCH_API_KEY = value;
    if (key === "SEARCH_API_KEY" && value) process.env.SEARCH_API_KEY = value;

    ops.push(
      prisma.settings.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      }),
    );
  }

  await Promise.all(ops);
  return Response.json({ ok: true });
}
