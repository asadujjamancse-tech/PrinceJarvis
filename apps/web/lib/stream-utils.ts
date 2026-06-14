/**
 * =====================================================
 * FILE: stream-utils.ts
 * PURPOSE: Shared streaming helpers used by chat and research routes
 * MODULE: Core / Streaming
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * parseThinkContent() — stateful parser that separates <think>…</think>
 * blocks from visible text in a streaming token buffer.
 *
 * qwen3 and deepseek-r1 embed chain-of-thought in <think> tags inside
 * chunk.message.content when think:false is set.  ReactMarkdown silently
 * drops unknown HTML elements, producing visually empty response bubbles.
 * This parser routes thinking to the thinking callback and real text to
 * the content callback so both are surfaced correctly.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

export interface ThinkParserState {
  buf: string;
  inThink: boolean;
}

export function createThinkParserState(): ThinkParserState {
  return { buf: "", inThink: false };
}

/**
 * Feed a new raw content delta through the think-tag parser.
 * Calls onText() for visible content and onThink() for internal reasoning.
 *
 * Returns the accumulated visible text produced from this delta.
 */
export function parseThinkContent(
  raw: string,
  state: ThinkParserState,
  onText: (chunk: string) => void,
  onThink: (chunk: string) => void,
): string {
  state.buf += raw;
  let visible = "";

  while (state.buf.length > 0) {
    if (state.inThink) {
      const closeIdx = state.buf.indexOf("</think>");
      if (closeIdx === -1) {
        onThink(state.buf);
        state.buf = "";
        return visible;
      }
      onThink(state.buf.slice(0, closeIdx));
      state.buf = state.buf.slice(closeIdx + "</think>".length);
      state.inThink = false;
    } else {
      const openIdx = state.buf.indexOf("<think>");
      if (openIdx === -1) {
        onText(state.buf);
        visible += state.buf;
        state.buf = "";
        return visible;
      }
      if (openIdx > 0) {
        const before = state.buf.slice(0, openIdx);
        onText(before);
        visible += before;
      }
      state.buf = state.buf.slice(openIdx + "<think>".length);
      state.inThink = true;
    }
  }
  return visible;
}

/**
 * Flush remaining buffer after stream ends.
 * Any leftover content in an unclosed <think> block goes to onThink;
 * anything else goes to onText.
 */
export function flushThinkParser(
  state: ThinkParserState,
  onText: (chunk: string) => void,
  onThink: (chunk: string) => void,
): string {
  if (!state.buf) return "";
  if (state.inThink) {
    onThink(state.buf);
    state.buf = "";
    return "";
  }
  onText(state.buf);
  const out = state.buf;
  state.buf = "";
  return out;
}
