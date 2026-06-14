import { useCallback, useEffect, useRef } from "react";
import { useChatStore, type Conversation, type Message } from "@/stores/chatStore";
import { useStream } from "./useStream";

// useChatStore.getState() bypasses the React closure — use inside async callbacks
const getChatState = () => useChatStore.getState();

export function useChat() {
  const store = useChatStore();
  const { readStream } = useStream();
  const abortControllerRef = useRef<AbortController | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  // ── Conversation loading ────────────────────────────────────────────────

  // CRITICAL: deps must be [] so this function is stable across renders.
  // useChatStore() returns a NEW object reference on every state change, so
  // including `store` here would recreate loadConversations on every streaming
  // delta — causing the useEffect below to fire hundreds of times per message
  // and flood /api/chat with GET requests, which breaks subsequent POSTs with
  // "Failed to fetch". All store writes go through getChatState() instead.
  const loadConversations = useCallback(
    async (search?: string, archived?: boolean) => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (archived) params.set("archived", "true");
      console.debug("[useChat] loadConversations GET /api/chat", { search, archived });
      try {
        const res = await fetch(`/api/chat?${params}`);
        if (!res.ok) {
          console.warn("[useChat] loadConversations non-OK:", res.status);
          return;
        }
        const data = (await res.json()) as { data: Conversation[]; total: number; page: number };
        console.debug("[useChat] loadConversations loaded:", data.data?.length ?? 0, "conversations");
        getChatState().setConversations(data.data ?? [], data.total ?? 0, data.page ?? 1);
      } catch (err) {
        console.error("[useChat] loadConversations error:", err);
      }
    },
    [], // stable — all store writes via getChatState()
  );

  const handleSearch = useCallback(
    (query: string) => {
      getChatState().setSearchQuery(query);
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = setTimeout(() => {
        loadConversations(query, getChatState().showArchived);
      }, 350);
    },
    [loadConversations],
  );

  const toggleArchived = useCallback(() => {
    const next = !getChatState().showArchived;
    getChatState().setShowArchived(next);
    loadConversations(getChatState().searchQuery, next);
  }, [loadConversations]);

  // ── Conversation actions ──────────────────────────────────────────────

  const startNewConversation = useCallback(() => {
    store.setActiveConversation(null);
    store.setMessages([]);
  }, [store]);

  const loadMessages = useCallback(
    async (conversationId: string) => {
      const res = await fetch(`/api/chat/${conversationId}`);
      if (!res.ok) return;
      const data = (await res.json()) as { messages: Message[] };
      store.setMessages(data.messages ?? []);
    },
    [store],
  );

  const selectConversation = useCallback(
    async (id: string) => {
      store.setActiveConversation(id);
      await loadMessages(id);
    },
    [store, loadMessages],
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      await fetch(`/api/chat/${id}`, { method: "DELETE" });
      store.removeConversation(id);
    },
    [store],
  );

  const updateTitle = useCallback(
    async (id: string, title: string) => {
      await fetch(`/api/chat`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, title }),
      });
      store.updateConversationTitle(id, title);
    },
    [store],
  );

  const archiveConversation = useCallback(
    async (id: string, archived: boolean) => {
      await fetch(`/api/chat`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, archived }),
      });
      store.updateConversationArchived(id, archived);
      // Remove from current list-view if toggling away from current filter
      if (getChatState().showArchived !== archived) {
        store.removeConversation(id);
      }
    },
    [store],
  );

  const exportConversation = useCallback(
    async (id: string, format: "json" | "markdown") => {
      const a = document.createElement("a");
      a.href = `/api/chat/export?id=${id}&format=${format}`;
      a.download = `conversation-${id.slice(0, 8)}.${format === "json" ? "json" : "md"}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
    [],
  );

  const branchConversation = useCallback(
    async (conversationId: string, messageId: string) => {
      const res = await fetch("/api/chat/branch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, messageId }),
      });
      if (!res.ok) return;
      const branch = (await res.json()) as Conversation;
      store.addConversation({
        ...branch,
        updatedAt: new Date(branch.updatedAt).toISOString(),
        createdAt: new Date(branch.createdAt).toISOString(),
      });
      await selectConversation(branch.id);
    },
    [store, selectConversation],
  );

  // ── File upload ───────────────────────────────────────────────────────

  const uploadFilesForContext = useCallback(async (files: File[]): Promise<string> => {
    if (files.length === 0) return "";
    const form = new FormData();
    for (const f of files) form.append("files", f);
    try {
      const res = await fetch("/api/chat/upload", { method: "POST", body: form });
      if (!res.ok) return "";
      const data = (await res.json()) as { files: Array<{ name: string; content: string; truncated: boolean }> };
      if (!data.files?.length) return "";
      return data.files
        .map((f) => `\n\n---\n**Attached file: ${f.name}**${f.truncated ? " *(truncated)*" : ""}\n\`\`\`\n${f.content}\n\`\`\``)
        .join("\n");
    } catch {
      return "";
    }
  }, []);

  // ── Send message ──────────────────────────────────────────────────────

  const sendMessage = useCallback(
    async (content: string, conversationId?: string | null, files?: File[]) => {
      if (!content.trim() && (!files || files.length === 0)) return;

      // Read live isStreaming via getState() — `store` is captured at render
      // time and may be stale if the callback was last created while streaming.
      if (getChatState().isStreaming) {
        console.warn("[useChat] sendMessage: skipped — already streaming");
        return;
      }

      console.debug("[useChat] sendMessage start", {
        contentLen: content.trim().length,
        conversationId: conversationId ?? "new",
        files: files?.length ?? 0,
      });

      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;

      const fileContext = files && files.length > 0 ? await uploadFilesForContext(files) : "";
      const fullContent = content.trim() + fileContext;

      const userMessage: Message = {
        id: crypto.randomUUID(),
        conversationId: conversationId ?? "",
        role: "user",
        content: content.trim() || `[${files?.map((f) => f.name).join(", ")}]`,
        createdAt: new Date().toISOString(),
      };
      // All state writes go through getChatState() so this callback doesn't
      // depend on the `store` snapshot and can have stable deps.
      getChatState().addMessage(userMessage);
      getChatState().startStreaming();

      try {
        const payload = {
          message: fullContent || content,
          conversationId: conversationId ?? undefined,
        };
        console.debug("[useChat] POST /api/chat", {
          conversationId: payload.conversationId ?? "new",
          messageLen: payload.message.length,
        });

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal,
        });

        console.debug("[useChat] response", { status: res.status, ok: res.ok });

        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: "Request failed" }));
          console.error("[useChat] server error", { status: res.status, error: err });
          getChatState().resetStream();
          throw new Error((err as { error?: string }).error ?? "Chat request failed");
        }

        const newConvoId = res.headers.get("X-Conversation-Id");
        console.debug("[useChat] X-Conversation-Id", { newConvoId, existing: conversationId ?? null });

        if (newConvoId && !conversationId) {
          getChatState().setActiveConversation(newConvoId);
          await loadConversations(getChatState().searchQuery, getChatState().showArchived);
        }

        console.debug("[useChat] reading SSE stream");

        await readStream(
          res,
          (event) => {
            console.debug("[useChat] SSE event:", event.type);
            switch (event.type) {
              case "text_delta":
                getChatState().appendStreamDelta(event.delta);
                break;
              case "thinking_delta":
                getChatState().appendThinkingDelta(event.delta);
                break;
              case "plan":
                getChatState().setPlanSteps(event.steps);
                break;
              case "tool_start":
                getChatState().addActiveTool(event.tool);
                break;
              case "tool_result":
                getChatState().resolveActiveTool(event.result.toolCallId, event.result.content);
                break;
              case "message_end": {
                const finalContent = getChatState().streamingContent;
                console.debug("[useChat] message_end", {
                  messageId: event.messageId,
                  conversationId: event.conversationId,
                  contentLen: finalContent.length,
                  tokens: event.tokens,
                });
                const assistantMsg: Message = {
                  id: event.messageId,
                  conversationId: event.conversationId,
                  role: "assistant",
                  content: finalContent,
                  createdAt: new Date().toISOString(),
                };
                getChatState().finalizeStream(assistantMsg);
                break;
              }
              case "error":
                console.error("[useChat] server stream error:", event.error);
                getChatState().setStreamError(event.error);
                break;
            }
          },
          undefined,
          signal,
        );

        console.debug("[useChat] stream complete");
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          console.debug("[useChat] sendMessage: aborted by user");
          getChatState().abortStream(
            getChatState().activeConversationId ?? conversationId ?? "",
          );
          return;
        }
        const errorMessage = err instanceof Error ? err.message : "Chat request failed";
        console.error("[useChat] sendMessage fetch error", { error: errorMessage, conversationId });
        getChatState().setStreamError(errorMessage);
        throw err;
      } finally {
        abortControllerRef.current = null;
      }
    },
    // store is intentionally excluded — all writes use getChatState() so the
    // callback is stable across streaming renders and doesn't retrigger effects.
    [readStream, loadConversations, uploadFilesForContext],
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  return {
    conversations: store.conversations,
    totalConversations: store.totalConversations,
    activeConversationId: store.activeConversationId,
    messages: store.messages,
    streamingContent: store.streamingContent,
    thinkingContent: store.thinkingContent,
    activePlanSteps: store.activePlanSteps,
    isStreaming: store.isStreaming,
    streamError: store.streamError,
    activeTools: store.activeTools,
    showArchived: store.showArchived,
    searchQuery: store.searchQuery,
    sendMessage,
    stopStream,
    startNewConversation,
    selectConversation,
    deleteConversation,
    updateTitle,
    archiveConversation,
    exportConversation,
    branchConversation,
    loadConversations,
    handleSearch,
    toggleArchived,
  };
}
