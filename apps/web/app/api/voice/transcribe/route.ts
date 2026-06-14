/**
 * /api/voice/transcribe — proxy to voice-server SSE transcription stream
 */
import { NextRequest } from "next/server";

export const runtime = "nodejs";

const VOICE_URL = process.env.VOICE_SERVER_URL ?? "http://localhost:8765";

export async function POST(req: NextRequest) {
  const form = await req.formData();

  let upstream: Response;
  try {
    upstream = await fetch(`${VOICE_URL}/transcribe`, { method: "POST", body: form });
  } catch {
    return Response.json({ error: "Voice server unreachable" }, { status: 503 });
  }

  if (!upstream.ok) {
    const text = await upstream.text();
    return Response.json({ error: text || "Transcription failed" }, { status: upstream.status });
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "X-Accel-Buffering": "no",
    },
  });
}
