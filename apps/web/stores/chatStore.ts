import { create } from "zustand";

export interface Conversation {
  id: string;
  title: string;
  mode: string;
  archived: boolean;
  branchFromId?: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "tool";
  content: string;
  toolCalls?: unknown;
  toolResults?: unknown;
  model?: string;
  createdAt: string;
}

export interface PlanStep {
  step: number;
  action: string;
  tool?: string;
  rationale?: string;
}

export type StreamEvent =
  | { type: "text_delta"; delta: string }
  | { type: "thinking_delta"; delta: string }
  | { type: "plan"; steps: PlanStep[] }
  | { type: "tool_start"; tool: { id: string; name: string; input: unknown } }
  | { type: "tool_result"; result: { toolCallId: string; content: string } }
  | { type: "message_end"; messageId: string; conversationId: string; tokens: number }
  | { type: "error"; error: string };

interface ChatState {
  conversations: Conversation[];
  totalConversations: number;
  conversationsPage: number;
  showArchived: boolean;
  searchQuery: string;
  activeConversationId: string | null;
  messages: Message[];
  streamingContent: string;
  thinkingContent: string;
  activePlanSteps: PlanStep[];
  isStreaming: boolean;
  streamError: string | null;
  activeTools: Array<{ id: string; name: string; input: unknown; result?: string }>;
  streamStartTime: number | null;

  setConversations: (conversations: Conversation[], total: number, page: number) => void;
  appendConversations: (conversations: Conversation[], total: number, page: number) => void;
  addConversation: (conversation: Conversation) => void;
  removeConversation: (id: string) => void;
  updateConversationTitle: (id: string, title: string) => void;
  updateConversationArchived: (id: string, archived: boolean) => void;
  setShowArchived: (show: boolean) => void;
  setSearchQuery: (q: string) => void;

  setActiveConversation: (id: string | null) => void;
  setMessages: (messages: Message[]) => void;
  addMessage: (message: Message) => void;

  startStreaming: () => void;
  appendStreamDelta: (delta: string) => void;
  appendThinkingDelta: (delta: string) => void;
  setPlanSteps: (steps: PlanStep[]) => void;
  addActiveTool: (tool: { id: string; name: string; input: unknown }) => void;
  resolveActiveTool: (toolCallId: string, result: string) => void;
  finalizeStream: (message: Message) => void;
  abortStream: (conversationId: string) => void;
  resetStream: () => void;
  setStreamError: (error: string) => void;
  clearStreamError: () => void;
}

export const useChatStore = create<ChatState>((set) => ({
  conversations: [],
  totalConversations: 0,
  conversationsPage: 1,
  showArchived: false,
  searchQuery: "",
  activeConversationId: null,
  messages: [],
  streamingContent: "",
  thinkingContent: "",
  activePlanSteps: [],
  isStreaming: false,
  streamError: null,
  activeTools: [],
  streamStartTime: null,

  setConversations: (conversations, total, page) =>
    set({ conversations, totalConversations: total, conversationsPage: page }),

  appendConversations: (conversations, total, page) =>
    set((s) => ({
      conversations: [...s.conversations, ...conversations],
      totalConversations: total,
      conversationsPage: page,
    })),

  addConversation: (conversation) =>
    set((s) => ({
      conversations: [conversation, ...s.conversations],
      totalConversations: s.totalConversations + 1,
    })),

  removeConversation: (id) =>
    set((s) => ({
      conversations: s.conversations.filter((c) => c.id !== id),
      activeConversationId: s.activeConversationId === id ? null : s.activeConversationId,
      messages: s.activeConversationId === id ? [] : s.messages,
    })),

  updateConversationTitle: (id, title) =>
    set((s) => ({
      conversations: s.conversations.map((c) => (c.id === id ? { ...c, title } : c)),
    })),

  updateConversationArchived: (id, archived) =>
    set((s) => ({
      conversations: s.conversations.map((c) => (c.id === id ? { ...c, archived } : c)),
    })),

  setShowArchived: (show) => set({ showArchived: show }),
  setSearchQuery: (q) => set({ searchQuery: q }),

  setActiveConversation: (id) => set({ activeConversationId: id }),
  setMessages: (messages) => set({ messages }),
  addMessage: (message) => set((s) => ({ messages: [...s.messages, message] })),

  startStreaming: () =>
    set({ isStreaming: true, streamingContent: "", thinkingContent: "", activePlanSteps: [], activeTools: [], streamError: null, streamStartTime: Date.now() }),

  appendStreamDelta: (delta) =>
    set((s) => ({ streamingContent: s.streamingContent + delta })),

  appendThinkingDelta: (delta) =>
    set((s) => ({ thinkingContent: s.thinkingContent + delta })),

  setPlanSteps: (steps) => set({ activePlanSteps: steps }),

  addActiveTool: (tool) =>
    set((s) => ({ activeTools: [...s.activeTools, tool] })),

  resolveActiveTool: (toolCallId, result) =>
    set((s) => ({
      activeTools: s.activeTools.map((t) => (t.id === toolCallId ? { ...t, result } : t)),
    })),

  finalizeStream: (message) =>
    set((s) => ({
      isStreaming: false,
      streamingContent: "",
      thinkingContent: "",
      activePlanSteps: [],
      activeTools: [],
      streamStartTime: null,
      messages: [...s.messages, message],
    })),

  abortStream: (conversationId) =>
    set((s) => {
      const base = {
        isStreaming: false, streamingContent: "", thinkingContent: "",
        activePlanSteps: [] as PlanStep[], activeTools: [] as typeof s.activeTools,
        streamStartTime: null as number | null,
      };
      if (!s.streamingContent) return base;
      const partial: Message = {
        id: crypto.randomUUID(),
        conversationId,
        role: "assistant",
        content: s.streamingContent,
        createdAt: new Date().toISOString(),
      };
      return { ...base, messages: [...s.messages, partial] };
    }),

  resetStream: () =>
    set({ isStreaming: false, streamingContent: "", thinkingContent: "", activePlanSteps: [], activeTools: [], streamStartTime: null }),

  setStreamError: (error) =>
    set({ isStreaming: false, streamingContent: "", thinkingContent: "", activePlanSteps: [], activeTools: [], streamStartTime: null, streamError: error }),

  clearStreamError: () => set({ streamError: null }),
}));
