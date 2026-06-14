"use client";

import { useEffect, useRef } from "react";
import { useChat } from "@/hooks/useChat";
import { useChatStore } from "@/stores/chatStore";
import MessageBubble from "./MessageBubble";
import StreamingMessage from "./StreamingMessage";
import ToolCallBlock from "./ToolCallBlock";
import ChatInput from "./ChatInput";
import { MessageSquare, AlertTriangle, X, Pin, XCircle } from "lucide-react";

interface ChatWindowProps {
  conversationId?: string | null;
}

export default function ChatWindow({ conversationId }: ChatWindowProps) {
  const {
    messages, streamingContent, thinkingContent, activePlanSteps,
    isStreaming, streamError, activeTools, sendMessage, stopStream,
    activeConversationId, branchConversation,
  } = useChat();

  const clearStreamError = useChatStore((s) => s.clearStreamError);
  const streamStartTime  = useChatStore((s) => s.streamStartTime);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent, activeTools]);

  const isEmpty = messages.length === 0 && !isStreaming;

  return (
    <div className="flex flex-col h-full" style={{ background: "var(--bg-primary)" }}>
      {/* ── Header bar ─────────────────────────────────────────────────── */}
      <div
        className="flex items-center justify-between px-5 py-3.5 flex-shrink-0"
        style={{
          background: "var(--bg-secondary)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <button
            className="p-1.5 rounded-[10px] transition-all hover:opacity-80"
            style={{ color: "var(--text-muted)" }}
            title="Pin conversation"
          >
            <Pin size={15} strokeWidth={1.8} />
          </button>
          <div>
            <h3
              className="text-sm font-semibold leading-tight"
              style={{ color: "var(--text-primary)" }}
            >
              {activeConversationId ? "Continue Chat" : "New Chat"}
            </h3>
            {isStreaming && (
              <p className="text-xs" style={{ color: "var(--accent)" }}>
                Jarvis is typing…
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {isStreaming && (
            <button
              onClick={stopStream}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-medium transition-all hover:opacity-80"
              style={{
                background: "rgba(244,63,94,0.1)",
                border: "1px solid rgba(244,63,94,0.25)",
                color: "var(--accent-red)",
              }}
            >
              <XCircle size={13} />
              Stop
            </button>
          )}
        </div>
      </div>

      {/* ── Messages ───────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto py-6 space-y-4">
        {isEmpty && (
          <div className="flex flex-col items-center justify-center h-full gap-5 pb-20 px-6">
            {/* Greeting card */}
            <div
              className="w-full max-w-md rounded-[24px] px-8 py-7 text-center"
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                boxShadow: "var(--shadow-md)",
              }}
            >
              <div
                className="w-14 h-14 rounded-[18px] flex items-center justify-center mx-auto mb-5"
                style={{
                  background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
                  boxShadow: "0 8px 24px var(--accent-glow)",
                }}
              >
                <MessageSquare size={26} color="#fff" strokeWidth={1.8} />
              </div>
              <h2
                className="text-xl font-bold mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Hi, Prince!
              </h2>
              <p
                className="text-base font-semibold mb-2"
                style={{ color: "var(--text-primary)" }}
              >
                How can I help you?
              </p>
              <p
                className="text-sm leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                Ask me anything — search the web, read files,
                manage tasks, or remember important information.
              </p>
            </div>

            {/* Suggested prompts */}
            <div className="w-full max-w-md grid grid-cols-2 gap-2.5">
              {[
                "Summarise my recent tasks",
                "Help me write a cover letter",
                "Research a topic for me",
                "Create study flashcards",
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => sendMessage(prompt, activeConversationId)}
                  className="text-left px-4 py-3 rounded-[14px] text-xs font-medium transition-all hover:opacity-80 active:scale-[0.98]"
                  style={{
                    background: "var(--bg-card)",
                    border: "1px solid var(--border)",
                    color: "var(--text-secondary)",
                    boxShadow: "var(--shadow-sm)",
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Message list */}
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            onBranch={activeConversationId ? branchConversation : undefined}
          />
        ))}

        {/* Error banner */}
        {streamError && (
          <div
            className="mx-4 flex items-start gap-3 rounded-[16px] px-4 py-3 text-sm animate-fade-in"
            style={{
              background: "rgba(244,63,94,0.08)",
              border: "1px solid rgba(244,63,94,0.25)",
              color: "var(--accent-red)",
            }}
          >
            <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
            <span className="flex-1 text-sm">{streamError}</span>
            <button
              onClick={clearStreamError}
              className="flex-shrink-0 hover:opacity-70 transition-opacity"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Active tool calls */}
        {isStreaming && activeTools.length > 0 && (
          <div className="max-w-3xl mx-auto w-full space-y-1.5 px-4">
            {activeTools.map((tool) => (
              <ToolCallBlock key={tool.id} tool={tool} />
            ))}
          </div>
        )}

        {/* Streaming message */}
        {isStreaming && (
          <StreamingMessage
            content={streamingContent}
            thinkingContent={thinkingContent}
            planSteps={activePlanSteps.length > 1 ? activePlanSteps : undefined}
            streamStartTime={streamStartTime}
          />
        )}

        <div ref={bottomRef} />
      </div>

      {/* ── Input area ─────────────────────────────────────────────────── */}
      <div
        className="flex-shrink-0"
        style={{
          borderTop: "1px solid var(--border)",
          background: "var(--bg-secondary)",
        }}
      >
        <ChatInput
          onSend={(msg, files) => sendMessage(msg, activeConversationId, files)}
          onStop={stopStream}
          isStreaming={isStreaming}
        />
      </div>
    </div>
  );
}
