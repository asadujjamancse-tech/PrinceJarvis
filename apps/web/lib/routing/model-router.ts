/**
 * =====================================================
 * FILE: model-router.ts
 * PURPOSE: Automatic model selection based on message intent
 * MODULE: Routing
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Routing rules (in priority order):
 *   research / analysis → deepseek-r1:8b  (strongest reasoning)
 *   long reasoning      → deepseek-r1:8b
 *   study / flashcards  → qwen3:8b        (solid balanced model)
 *   file analysis       → qwen3:8b
 *   simple questions    → llama3.2:3b     (fastest, lowest latency)
 *   fallback            → env OLLAMA_MODEL (user-configured)
 *
 * All routing is pure regex — zero latency, no Ollama calls.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

// =====================================================
// Model identifiers
// =====================================================

export const ROUTED_MODELS = {
  fast: "llama3.2:3b",
  balanced: "qwen3:8b",
  reasoning: "deepseek-r1:8b",
} as const;

export type RoutedModel = (typeof ROUTED_MODELS)[keyof typeof ROUTED_MODELS];

export interface RouteResult {
  model: string;
  tier: "fast" | "balanced" | "reasoning" | "env";
  reason: string;
}

// =====================================================
// Signal patterns
// =====================================================

const RESEARCH_PATTERNS = [
  /\bresearch\b/i,
  /\binvestigat/i,
  /\banalyse\b|\banalyze\b/i,
  /\bcompar(e|ing|ison)\b/i,
  /\bdeep.?dive\b/i,
  /\bpros?\s+and\s+cons?\b/i,
  /\btrade.?off/i,
  /\bexplain\s+(?:in\s+detail|how|why|the)/i,
];

const STUDY_PATTERNS = [
  /\bstud(y|ying|ied)\b/i,
  /\bflashcard/i,
  /\bquiz\b/i,
  /\bsummariz(e|ing)\b|\bsummarise/i,
  /\bstudy\s+plan\b/i,
  /\blecture\s+notes?\b/i,
  /\blearn(?:ing)?\s+(?:about|how|the)\b/i,
  /\bmemorize\b|\bmemorize\b/i,
];

const FILE_PATTERNS = [
  /\b(?:read|parse|open|load|analyse|analyze)\s+(?:the\s+)?(?:file|pdf|csv|doc|docx|txt)\b/i,
  /\bfile\s+content/i,
  /\bfrom\s+the\s+(?:file|document|pdf|csv)/i,
  /\battach(?:ed|ment)?\b/i,
];

// Current-events queries that must trigger web_search — route to reasoning model
// because it reliably follows tool-use instructions.
const CURRENT_EVENTS_PATTERNS = [
  /\b(?:latest|recent|current|today'?s?|tonight'?s?|this week'?s?|live)\b/i,
  /\b(?:news|headlines|breaking)\b/i,
  /\b(?:weather|temperature|forecast|rain|sunny)\b/i,
  /\b(?:score|result|match|game|fixture|standings?)\b/i,
  /\b(?:next|upcoming|schedule|when\s+(?:is|does|will))\b.{0,30}\b(?:match|game|play|race|event)\b/i,
  /\b(?:who\s+won|who\s+won|did\s+\w+\s+win)\b/i,
  /\b(?:stock|price|market|crypto|bitcoin|ethereum)\b/i,
  /\b(?:released?|launched?|announced?)\s+(?:today|this week|recently)\b/i,
  /\b(?:trending|viral|going\s+on)\b/i,
];

const REASONING_PATTERNS = [
  /\bwhy\s+(?:does|did|is|are|would|should)/i,
  /\bhow\s+does\s+.+work/i,
  /\bstep[- ]by[- ]step\b/i,
  /\bwalk\s+me\s+through\b/i,
  /\bbreak\s+(?:it|this|that|down)\b/i,
  /\breason(?:ing)?\b.*\babout\b/i,
  /\bphilosoph/i,
  /\bdebugg?(?:ing)?\b/i,
  /\broot\s+cause/i,
];

// Messages under this word count and without complex patterns → fast model
const SIMPLE_WORD_THRESHOLD = 15;

// Messages over this char count always get the reasoning model
const LONG_MESSAGE_THRESHOLD = 500;

// =====================================================
// Router
// =====================================================

/**
 * Routes a user message to the most appropriate Ollama model.
 *
 * The env-configured OLLAMA_MODEL is always the safe fallback — it is the
 * model the user has verified is installed. Specialised tiers (reasoning,
 * fast) are only used when explicitly configured via OLLAMA_MODEL_REASONING
 * or OLLAMA_MODEL_FAST, so we never route to a model that isn't installed.
 */
export function routeModel(message: string): RouteResult {
  // The "safe" model — always installed because the user configured it
  const envModel  = process.env.OLLAMA_MODEL     ?? ROUTED_MODELS.balanced;
  // Opt-in overrides — only used when the operator explicitly sets them
  const fastModel      = process.env.OLLAMA_MODEL_FAST      ?? envModel;
  const reasoningModel = process.env.OLLAMA_MODEL_REASONING ?? envModel;

  const trimmed = message.trim();

  // Long messages almost always need stronger reasoning
  if (trimmed.length > LONG_MESSAGE_THRESHOLD) {
    return { model: reasoningModel, tier: "reasoning", reason: "long message" };
  }

  // Research / deep analysis
  if (RESEARCH_PATTERNS.some((p) => p.test(trimmed))) {
    return { model: reasoningModel, tier: "reasoning", reason: "research pattern" };
  }

  // Long-form reasoning
  if (REASONING_PATTERNS.some((p) => p.test(trimmed))) {
    return { model: reasoningModel, tier: "reasoning", reason: "reasoning pattern" };
  }

  // Study / learning
  if (STUDY_PATTERNS.some((p) => p.test(trimmed))) {
    return { model: envModel, tier: "balanced", reason: "study pattern" };
  }

  // File analysis
  if (FILE_PATTERNS.some((p) => p.test(trimmed))) {
    return { model: envModel, tier: "balanced", reason: "file analysis pattern" };
  }

  // Short simple message → fast model (falls back to envModel if not set)
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  if (wordCount <= SIMPLE_WORD_THRESHOLD) {
    return { model: fastModel, tier: "fast", reason: "simple short message" };
  }

  return { model: envModel, tier: "env", reason: "no pattern matched" };
}
