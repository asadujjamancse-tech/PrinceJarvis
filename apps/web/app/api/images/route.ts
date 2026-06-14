/**
 * Image Generation API — /api/images
 *
 * GET               → list saved images (paginated) | resource=ping | resource=models
 * POST { ... }      → generate via Stable Horde (free, no account required)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { generate, ping } from "@/lib/imageGen/stable-horde";
import { IMAGE_MODELS } from "@/lib/imageGen/models";

export const runtime = "nodejs";

// ─── GET ─────────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const resource = searchParams.get("resource");

  if (resource === "ping") {
    const alive = await ping();
    return NextResponse.json({ alive });
  }

  if (resource === "models") {
    return NextResponse.json(IMAGE_MODELS);
  }

  const page  = Math.max(1, parseInt(searchParams.get("page")  ?? "1"));
  const limit = Math.min(50, parseInt(searchParams.get("limit") ?? "20"));
  const mode  = searchParams.get("mode");

  const where = mode ? { mode } : {};
  const [images, total] = await Promise.all([
    prisma.generatedImage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.generatedImage.count({ where }),
  ]);

  return NextResponse.json({ images, total, page, limit });
}

// ─── POST ────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const {
    prompt,
    negPrompt  = "blurry, low quality, watermark, text, ugly, deformed",
    steps      = 20,
    cfgScale   = 7,
    width      = 512,
    height     = 512,
    sampler    = "k_euler_a",
    seed       = -1,
    model      = "stable_diffusion",
    tags       = [],
  } = body as {
    prompt:    string;
    negPrompt: string;
    steps:     number;
    cfgScale:  number;
    width:     number;
    height:    number;
    sampler:   string;
    seed:      number;
    model:     string;
    tags:      string[];
  };

  if (!prompt?.trim()) {
    return NextResponse.json({ error: "prompt is required" }, { status: 400 });
  }

  try {
    const result = await generate({
      prompt: prompt.trim(),
      negativePrompt: negPrompt,
      width,
      height,
      steps:    Math.max(1, Math.min(50, steps)),
      cfgScale: Math.max(1, Math.min(20, cfgScale)),
      seed,
      model,
      sampler,
    });

    const record = await prisma.generatedImage.create({
      data: {
        prompt:    prompt.trim(),
        negPrompt,
        model:     result.model,
        sampler,
        steps:     Math.max(1, Math.min(50, steps)),
        cfgScale:  Math.max(1, Math.min(20, cfgScale)),
        width,
        height,
        seed:      result.seed,
        filePath:  result.filePath,
        mode:      "txt2img",
        denoise:   null,
        tags:      JSON.stringify(tags),
      },
    });

    return NextResponse.json({ image: record }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
