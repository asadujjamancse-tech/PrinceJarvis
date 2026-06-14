/**
 * /api/images/progress
 *
 * GET  → SSE stream of simulated generation progress.
 *        Since Pollinations.ai is a single HTTP call (no real step count),
 *        we stream time-based progress events so the UI stays responsive.
 *        The client closes the stream once the POST /api/images returns.
 *
 * POST → no-op (kept for API compatibility; cancellation is handled client-side)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";

export const runtime = "nodejs";

const TICK_MS        = 300;  // update interval
const RAMP_DURATION  = 25_000; // ms to simulate 0→90%
const MAX_PROGRESS   = 0.92;   // never reach 100% until POST returns

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const encoder = new TextEncoder();
  const startedAt = Date.now();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) =>
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

      while (!req.signal.aborted) {
        const elapsed  = Date.now() - startedAt;
        // ease-out curve: fast at first, slows near MAX_PROGRESS
        const ratio    = Math.min(elapsed / RAMP_DURATION, 1);
        const progress = MAX_PROGRESS * (1 - Math.pow(1 - ratio, 3));

        const step  = Math.round(progress * 20);
        const eta   = Math.max(0, (RAMP_DURATION - elapsed) / 1000);

        send("progress", { progress, step, steps: 20, eta, preview: null, interrupted: false });

        await new Promise((r) => setTimeout(r, TICK_MS));
      }

      controller.close();
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type":  "text/event-stream",
      "Cache-Control": "no-cache",
      Connection:      "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST() {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;
  // Cancellation is handled on the client side via AbortController
  return NextResponse.json({ ok: true });
}
