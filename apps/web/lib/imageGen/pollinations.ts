/**
 * Pollinations.ai image generation client.
 * Free, no API key, no sign-up — https://pollinations.ai
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";

export { POLLINATIONS_MODELS } from "./models";
export type { PollinationsModel } from "./models";
import type { PollinationsModel } from "./models";

export const IMAGES_DIR =
  process.env.IMAGES_DIR ?? path.resolve(process.cwd(), "../../data/generated-images");

export interface GenerateParams {
  prompt: string;
  negativePrompt?: string; // kept in signature for API compat; not sent (paid feature)
  width?: number;
  height?: number;
  seed?: number;
  model?: PollinationsModel | string;
  enhance?: boolean;       // kept in signature for API compat; not sent (paid feature)
}

export interface GenerateResult {
  filePath: string;
  seed: number;
  model: string;
}

export async function generate(params: GenerateParams): Promise<GenerateResult> {
  const {
    prompt,
    width = 512,
    height = 512,
    seed = -1,
    model = "flux",
  } = params;

  const resolvedSeed = seed === -1 ? Math.floor(Math.random() * 2 ** 32) : seed;

  // Only free params: width, height, seed, model
  // negative / nologo / enhance / safe are paid — omit to avoid 402
  const qs = new URLSearchParams({
    width:  String(Math.round(width  / 64) * 64),
    height: String(Math.round(height / 64) * 64),
    seed:   String(resolvedSeed),
    model,
  });

  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${qs}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Pollinations error ${res.status}: ${res.statusText}`);

  const buffer = Buffer.from(await res.arrayBuffer());

  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}.jpg`;
  const filePath = path.join(IMAGES_DIR, filename);
  fs.writeFileSync(filePath, buffer);

  return { filePath, seed: resolvedSeed, model };
}

export async function ping(): Promise<boolean> {
  try {
    const res = await fetch(
      "https://image.pollinations.ai/prompt/test?width=64&height=64&model=turbo",
      { signal: AbortSignal.timeout(8_000) },
    );
    return res.ok;
  } catch {
    return false;
  }
}
