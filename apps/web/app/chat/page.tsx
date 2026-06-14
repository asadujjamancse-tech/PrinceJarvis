/**
 * Chat page — streaming conversation with Jarvis.
 *
 * useSearchParams() must live inside a Suspense boundary in Next.js 14+.
 * ChatPageInner is isolated and wrapped so the outer page is safe.
 */

"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import ConversationList from "@/components/chat/ConversationList";
import ChatWindow from "@/components/chat/ChatWindow";
import { useChat } from "@/hooks/useChat";
import { MessageSquare } from "lucide-react";

function ChatPageInner() {
  const searchParams = useSearchParams();
  const idFromUrl = searchParams.get("id");

  const {
    conversations,
    activeConversationId,
    selectConversation,
    startNewConversation,
    deleteConversation,
    updateTitle,
    archiveConversation,
    exportConversation,
    showArchived,
    toggleArchived,
    handleSearch,
  } = useChat();

  useEffect(() => {
    if (idFromUrl && idFromUrl !== activeConversationId) {
      selectConversation(idFromUrl);
    }
  }, [idFromUrl, activeConversationId, selectConversation]);

  return (
    <AppShell>
      <div className="flex h-full min-w-0">
        <ConversationList
          conversations={conversations}
          activeId={activeConversationId ?? undefined}
          onSelect={selectConversation}
          onNew={startNewConversation}
          onDelete={deleteConversation}
          onRename={updateTitle}
          onArchive={archiveConversation}
          onExport={exportConversation}
          showArchived={showArchived}
          onToggleArchived={toggleArchived}
          onSearch={handleSearch}
        />

        <div className="flex flex-1 flex-col min-w-0">
          <Header
            title="Jarvis Chat"
            subtitle={activeConversationId ? "Continue conversation" : "New conversation"}
          />
          <ChatWindow conversationId={activeConversationId} />
        </div>
      </div>
    </AppShell>
  );
}

function ChatSkeleton() {
  return (
    <AppShell>
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3" style={{ color: "var(--text-muted)" }}>
          <MessageSquare size={32} className="opacity-30" />
          <p className="text-sm">Loading chat…</p>
        </div>
      </div>
    </AppShell>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <ChatPageInner />
    </Suspense>
  );
}
