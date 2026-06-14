/**
 * Stable Horde image generation client.
 * Free community-powered GPU network — https://stablehorde.net
 * Anonymous key "0000000000" works with no account required.
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";

export const IMAGES_DIR =
  process.env.IMAGES_DIR ?? path.resolve(process.cwd(), "../../data/generated-images");

const API = "https://stablehorde.net/api/v2";
const ANON_KEY = process.env.STABLE_HORDE_KEY ?? "0000000000";
const POLL_INTERVAL_MS = 3_000;
const MAX_WAIT_MS = 300_000; // 5 minutes

export interface GenerateParams {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfgScale?: number;
  seed?: number;
  model?: string;
  sampler?: string;
}

export interface GenerateResult {
  filePath: string;
  seed: number;
  model: string;
}

interface HordeJob {
  id: string;
  kudos: number;
}

interface HordeCheck {
  done: boolean;
  faulted: boolean;
  wait_time: number;
  queue_position: number;
  waiting: number;
  processing: number;
}

interface HordeStatus extends HordeCheck {
  generations?: Array<{ img: string; seed: string; model: string }>;
}

async function hordePost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ANON_KEY,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`Stable Horde ${path} → ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

async function hordeGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { apikey: ANON_KEY },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Stable Horde GET ${path} → ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function generate(params: GenerateParams): Promise<GenerateResult> {
  const {
    prompt,
    negativePrompt = "blurry, low quality, ugly, deformed, watermark",
    width = 512,
    height = 512,
    steps = 20,
    cfgScale = 7,
    seed = -1,
    model = "stable_diffusion",
    sampler = "k_euler_a",
  } = params;

  const resolvedSeed = seed === -1 ? Math.floor(Math.random() * 2 ** 31) : seed;

  // Submit job
  const job = await hordePost<HordeJob>("/generate/async", {
    prompt: negativePrompt ? `${prompt} ### ${negativePrompt}` : prompt,
    params: {
      sampler_name: sampler,
      cfg_scale: cfgScale,
      width:  Math.round(width  / 64) * 64,
      height: Math.round(height / 64) * 64,
      steps,
      n: 1,
      seed: String(resolvedSeed),
      karras: true,
    },
    nsfw: false,
    censor_nsfw: false,
    models: [model],
    r2: false, // return base64 inline instead of CDN URL
    shared: false,
  });

  if (!job.id) throw new Error("Stable Horde did not return a job ID");

  // Poll until done
  const deadline = Date.now() + MAX_WAIT_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

    const check = await hordeGet<HordeCheck>(`/generate/check/${job.id}`);

    if (check.faulted) throw new Error("Stable Horde generation faulted");

    if (check.done) {
      const status = await hordeGet<HordeStatus>(`/generate/status/${job.id}`);
      const gen = status.generations?.[0];
      if (!gen?.img) throw new Error("Stable Horde returned no image data");

      // Save base64 image to disk
      const buffer = Buffer.from(gen.img, "base64");
      fs.mkdirSync(IMAGES_DIR, { recursive: true });
      const filename = `${crypto.randomUUID()}.webp`;
      const filePath = path.join(IMAGES_DIR, filename);
      fs.writeFileSync(filePath, buffer);

      return {
        filePath,
        seed: parseInt(gen.seed, 10) || resolvedSeed,
        model: gen.model || model,
      };
    }
  }

  throw new Error("Image generation timed out after 5 minutes");
}

export async function ping(): Promise<boolean> {
  try {
    const res = await fetch(`${API}/status/heartbeat`, {
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
