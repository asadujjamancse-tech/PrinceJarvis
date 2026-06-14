/**
 * /api/voice/speak — proxy to voice-server streaming PCM TTS
 */
import { NextRequest } from "next/server";

export const runtime = "nodejs";

const VOICE_URL = process.env.VOICE_SERVER_URL ?? "http://localhost:8765";

export async function POST(req: NextRequest) {
  const { text } = (await req.json()) as { text: string };

  if (!text?.trim()) {
    return Response.json({ error: "Empty text" }, { status: 400 });
  }

  const form = new FormData();
  form.append("text", text);

  let upstream: Response;
  try {
    upstream = await fetch(`${VOICE_URL}/speak`, { method: "POST", body: form });
  } catch {
    return Response.json({ error: "Voice server unreachable" }, { status: 503 });
  }

  if (!upstream.ok) {
    const msg = await upstream.text();
    return Response.json({ error: msg || "TTS failed" }, { status: upstream.status });
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "audio/raw",
      "X-Sample-Rate": upstream.headers.get("X-Sample-Rate") ?? "22050",
      "X-Channels": "1",
      "Cache-Control": "no-cache",
    },
  });
}
