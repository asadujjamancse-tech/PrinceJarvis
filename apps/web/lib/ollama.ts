/**
 * =====================================================
 * FILE: ollama.ts
 * PURPOSE: Ollama API client — streaming chat, tool calling, offline detection
 * MODULE: AI Services
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - Expose Ollama endpoint and model configuration
 * - ollamaStream()    — POST /api/chat with stream:true, returns raw Response
 * - ollamaComplete()  — POST /api/chat with stream:false, returns full text
 * - isOllamaAvailable() — health-check against /api/tags
 * - ollamaErrorMessage() — user-friendly offline / error messages
 *
 * Environment:
 * - OLLAMA_ENDPOINT  (default: http://localhost:11434)
 * - OLLAMA_MODEL     (default: qwen3:8b)
 *
 * Last Updated: 2026-06-13
 * =====================================================
 */

// =====================================================
// Constants
// =====================================================

export const SUPPORTED_MODELS = [
  "qwen3:8b",
  "llama3.1:8b",
  "llama3.2:3b",
  "deepseek-r1:8b",
] as const;

export type OllamaModel = (typeof SUPPORTED_MODELS)[number];

// =====================================================
// Types
// =====================================================

export interface OllamaMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: OllamaToolCall[];
}

export interface OllamaToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown>;
  };
}

export interface OllamaTool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}

export interface OllamaStreamChunk {
  model: string;
  created_at: string;
  message: {
    role: string;
    content: string;
    thinking?: string;
    tool_calls?: OllamaToolCall[];
  };
  done: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
}

// =====================================================
// Configuration
// =====================================================

export function getOllamaEndpoint(): string {
  return process.env.OLLAMA_ENDPOINT ?? "http://localhost:11434";
}

export function getOllamaModel(): string {
  return process.env.OLLAMA_MODEL ?? "qwen3:8b";
}

// =====================================================
// Client functions
// =====================================================

/**
 * Checks if Ollama is reachable within a 3-second timeout.
 */
export async function isOllamaAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${getOllamaEndpoint()}/api/tags`, {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Default timeout for streaming requests (120 s). */
const STREAM_TIMEOUT_MS = 120_000;

/** Default timeout for non-streaming complete requests (60 s). */
const COMPLETE_TIMEOUT_MS = 60_000;

/**
 * Sends a streaming chat request to Ollama.
 * Caller is responsible for reading the NDJSON response body line by line.
 * Throws an Error if Ollama is unreachable, times out, or returns a non-200 status.
 */
export async function ollamaStream(
  model: string,
  messages: OllamaMessage[],
  tools?: OllamaTool[],
  think = false,
  timeoutMs = STREAM_TIMEOUT_MS,
): Promise<Response> {
  const body: Record<string, unknown> = { model, messages, stream: true, think };
  if (tools && tools.length > 0) body.tools = tools;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Ollama stream timed out after ${timeoutMs}ms`)), timeoutMs);

  try {
    const res = await fetch(`${getOllamaEndpoint()}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      const isModelNotFound = res.status === 404 && text.includes("model");
      // Provide a clear, actionable message when a model isn't installed
      if (isModelNotFound) {
        throw new Error(
          `Model '${model}' is not installed. Run: ollama pull ${model}\n` +
          `Or set OLLAMA_MODEL in your .env to a model you have installed.`,
        );
      }
      throw new Error(`Ollama returned ${res.status}: ${text.slice(0, 200)}`);
    }

    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends a non-streaming chat request to Ollama and returns the response text.
 * Use for one-shot generations (e.g. cover letters, summarisation) where streaming is not needed.
 */
export async function ollamaComplete(
  model: string,
  messages: OllamaMessage[],
  timeoutMs = COMPLETE_TIMEOUT_MS,
): Promise<string> {
  const res = await fetch(`${getOllamaEndpoint()}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, stream: false }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Ollama returned ${res.status}: ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as OllamaStreamChunk;
  return data.message?.content ?? "";
}

/**
 * Converts a raw fetch/network error into a user-friendly message.
 * Detects the common "Ollama is not running" case by inspecting the error string.
 */
export function ollamaErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const isOffline =
    msg.includes("ECONNREFUSED") ||
    msg.includes("fetch failed") ||
    msg.includes("Failed to fetch") ||
    msg.includes("connect ECONNREFUSED");

  if (isOffline) {
    const model = getOllamaModel();
    return (
      `Ollama is not running. Start it with \`ollama serve\`, ` +
      `then pull the model: \`ollama pull ${model}\``
    );
  }
  return msg;
}
