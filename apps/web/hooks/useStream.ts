import { useCallback } from "react";
import type { StreamEvent } from "@/stores/chatStore";

type StreamHandler = (event: StreamEvent) => void;

export function useStream() {
  const readStream = useCallback(
    async (
      response: Response,
      onEvent: StreamHandler,
      onDone?: () => void,
      signal?: AbortSignal
    ) => {
      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      if (signal) {
        signal.addEventListener("abort", () => reader.cancel(), { once: true });
      }

      const decoder = new TextDecoder();
      let buffer = "";

      try {
        while (true) {
          if (signal?.aborted) break;
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw || raw === "[DONE]") continue;

            try {
              const event = JSON.parse(raw) as StreamEvent;
              onEvent(event);
            } catch {
              // malformed chunk — skip
            }
          }
        }
      } finally {
        reader.releaseLock();
        onDone?.();
      }
    },
    []
  );

  return { readStream };
}
