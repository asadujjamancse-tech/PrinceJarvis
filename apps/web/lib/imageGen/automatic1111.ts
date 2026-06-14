/**
 * AUTOMATIC1111 / stable-diffusion-webui REST client.
 *
 * Talks to a local A1111 instance (default: http://localhost:7860).
 * Override via SD_WEBUI_URL env var.
 *
 * All functions throw on network error or non-2xx response.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";

// ─── Config ───────────────────────────────────────────────────────────────────

export function getEndpoint(): string {
  return (process.env.SD_WEBUI_URL ?? "http://localhost:7860").replace(/\/$/, "");
}

export const IMAGES_DIR = process.env.IMAGES_DIR
  ?? path.resolve(process.cwd(), "../../data/generated-images");

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Txt2ImgParams {
  prompt: string;
  negative_prompt?: string;
  steps?: number;
  cfg_scale?: number;
  width?: number;
  height?: number;
  sampler_name?: string;
  seed?: number;
}

export interface Img2ImgParams extends Txt2ImgParams {
  init_images: string[];
  denoising_strength?: number;
  resize_mode?: number;
}

export interface A1111Response {
  images: string[];
  parameters: Record<string, unknown>;
  info: string;
}

export interface ParsedInfo {
  seed?: number;
  model?: string;
  sampler_name?: string;
  steps?: number;
  cfg_scale?: number;
  [key: string]: unknown;
}

export interface A1111Progress {
  progress: number;
  eta_relative: number;
  state: {
    skipped: boolean;
    interrupted: boolean;
    sampling_step: number;
    sampling_steps: number;
    job: string;
  };
  current_image: string | null;
}

export interface A1111Model {
  title: string;
  model_name: string;
  hash: string | null;
  filename: string;
}

export interface A1111Sampler {
  name: string;
  aliases: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function api<T>(method: string, pathname: string, body?: unknown): Promise<T> {
  const url = `${getEndpoint()}${pathname}`;
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    // Node 18+ fetch — no timeout by default; generation can take minutes
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`A1111 ${method} ${pathname} → ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

/** Save base64 image to disk and return the file path. */
export function saveBase64Image(base64: string, suffix = "png"): string {
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  const id = crypto.randomUUID();
  const filename = `${id}.${suffix}`;
  const filePath = path.join(IMAGES_DIR, filename);
  const buffer = Buffer.from(base64, "base64");
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

/** Extract structured metadata from A1111's info JSON string. */
export function parseInfo(info: string): ParsedInfo {
  try {
    return JSON.parse(info) as ParsedInfo;
  } catch {
    return {};
  }
}

// ─── API Calls ────────────────────────────────────────────────────────────────

/** Text-to-image generation. Returns saved file path + parsed metadata. */
export async function txt2img(params: Txt2ImgParams): Promise<{ filePath: string; info: ParsedInfo; seed: number }> {
  const resp = await api<A1111Response>("POST", "/sdapi/v1/txt2img", {
    ...params,
    send_images: true,
    save_images: false,
  });

  const [b64] = resp.images;
  if (!b64) throw new Error("A1111 returned no images");

  const filePath = saveBase64Image(b64);
  const info = parseInfo(resp.info);

  return { filePath, info, seed: (info.seed as number) ?? -1 };
}

/** Image-to-image editing. Returns saved file path + parsed metadata. */
export async function img2img(params: Img2ImgParams): Promise<{ filePath: string; info: ParsedInfo; seed: number }> {
  const resp = await api<A1111Response>("POST", "/sdapi/v1/img2img", {
    ...params,
    send_images: true,
    save_images: false,
  });

  const [b64] = resp.images;
  if (!b64) throw new Error("A1111 returned no images");

  const filePath = saveBase64Image(b64);
  const info = parseInfo(resp.info);

  return { filePath, info, seed: (info.seed as number) ?? -1 };
}

/** Poll current generation progress. Returns null if nothing is generating. */
export async function getProgress(): Promise<A1111Progress | null> {
  try {
    return await api<A1111Progress>("GET", "/sdapi/v1/progress");
  } catch {
    return null;
  }
}

/** Interrupt the currently running generation. */
export async function interrupt(): Promise<void> {
  await api("POST", "/sdapi/v1/interrupt");
}

/** List available checkpoint models. */
export async function getModels(): Promise<A1111Model[]> {
  return api<A1111Model[]>("GET", "/sdapi/v1/sd-models");
}

/** List available samplers. */
export async function getSamplers(): Promise<A1111Sampler[]> {
  return api<A1111Sampler[]>("GET", "/sdapi/v1/samplers");
}

/** Check if the A1111 server is reachable. */
export async function ping(): Promise<boolean> {
  try {
    const res = await fetch(`${getEndpoint()}/sdapi/v1/samplers`, {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
