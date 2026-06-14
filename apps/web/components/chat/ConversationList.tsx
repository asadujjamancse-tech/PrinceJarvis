"use client";

import {
  MessageSquare, Plus, Trash2, Edit3, Archive,
  Download, Search, ArchiveRestore, GitBranch, X, MoreHorizontal,
} from "lucide-react";
import { formatDate, truncate } from "@/lib/utils";
import { useState, useEffect, useRef } from "react";

interface Conversation {
  id: string;
  title: string;
  mode: string;
  archived?: boolean;
  branchFromId?: string | null;
  updatedAt: Date | string;
}

interface ConversationListProps {
  conversations: Conversation[];
  hasMore?: boolean;
  onLoadMore?: () => void;
  activeId?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onArchive?: (id: string, archived: boolean) => void;
  onExport?: (id: string, format: "json" | "markdown") => void;
  showArchived?: boolean;
  onToggleArchived?: () => void;
  onSearch?: (query: string) => void;
}

// ── Date grouping ─────────────────────────────────────────────────────────────

function getGroupLabel(date: Date): string {
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - date.getTime()) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return "This Week";
  if (diffDays < 30) return "This Month";
  return "Older";
}

interface Group { label: string; items: Conversation[] }

function groupConversations(convos: Conversation[]): Group[] {
  const map = new Map<string, Conversation[]>();
  const order: string[] = [];

  for (const c of convos) {
    const label = getGroupLabel(new Date(c.updatedAt));
    if (!map.has(label)) { map.set(label, []); order.push(label); }
    map.get(label)!.push(c);
  }

  return order.map((label) => ({ label, items: map.get(label)! }));
}

// ── Mode icon colour ──────────────────────────────────────────────────────────

const MODE_DOT: Record<string, string> = {
  chat:     "var(--accent)",
  research: "#a78bfa",
  code:     "#34d399",
  files:    "#34d399",
  jobs:     "#fbbf24",
  study:    "#f472b6",
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function ConversationList({
  conversations, hasMore, onLoadMore, activeId, onSelect, onNew, onDelete, onRename,
  onArchive, onExport, showArchived, onToggleArchived, onSearch,
}: ConversationListProps) {
  const [editingId, setEditingId]   = useState<string | null>(null);
  const [editTitle, setEditTitle]   = useState("");
  const [menuId, setMenuId]         = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const menuRef   = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showSearch) searchRef.current?.focus();
  }, [showSearch]);

  // Close context menu on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuId(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    onSearch?.(q);
  };

  const startEdit = (c: Conversation) => {
    setMenuId(null);
    setEditingId(c.id);
    setEditTitle(c.title);
  };

  const saveEdit = (id: string) => {
    if (editTitle.trim()) onRename(id, editTitle.trim());
    setEditingId(null);
  };

  const groups = groupConversations(conversations);

  return (
    <div
      className="flex flex-col h-full flex-shrink-0"
      style={{
        width: 280,
        background: "var(--bg-secondary)",
        borderRight: "1px solid var(--border)",
      }}
    >
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="px-4 pt-5 pb-3">
        <div className="flex items-center justify-between mb-4">
          <h2
            className="text-base font-bold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            Chat History
          </h2>
          <div className="flex items-center gap-1">
            <button
              onClick={() => { setShowSearch((v) => !v); }}
              className="nav-icon w-8 h-8"
              title="Search"
              style={{ borderRadius: 10 }}
            >
              <Search size={15} />
            </button>
            {onToggleArchived && (
              <button
                onClick={onToggleArchived}
                className="nav-icon w-8 h-8"
                title={showArchived ? "Show active" : "Show archived"}
                style={{
                  borderRadius: 10,
                  color: showArchived ? "var(--accent-warm)" : undefined,
                  background: showArchived ? "rgba(245,158,66,0.12)" : undefined,
                }}
              >
                {showArchived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
              </button>
            )}
          </div>
        </div>

        {/* Search box */}
        {showSearch && (
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-[12px] mb-3 chat-input"
            style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)" }}
          >
            <Search size={13} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
            <input
              ref={searchRef}
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search conversations…"
              className="flex-1 bg-transparent text-sm outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {searchQuery && (
              <button onClick={() => handleSearchChange("")} style={{ color: "var(--text-muted)" }}>
                <X size={12} />
              </button>
            )}
          </div>
        )}

        {/* New chat button */}
        <button
          onClick={onNew}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-[14px] text-sm font-semibold transition-all hover:opacity-90 active:scale-[0.98]"
          style={{
            background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
            color: "#fff",
            boxShadow: "0 4px 14px var(--accent-glow)",
          }}
        >
          <Plus size={16} strokeWidth={2.5} />
          New Chat
        </button>
      </div>

      {/* ── List ─────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {conversations.length === 0 && (
          <div
            className="flex flex-col items-center justify-center gap-3 py-16 text-center"
            style={{ color: "var(--text-muted)" }}
          >
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)" }}
            >
              <MessageSquare size={22} style={{ opacity: 0.4 }} />
            </div>
            <p className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
              {showArchived ? "No archived chats" : searchQuery ? "No results" : "No conversations yet"}
            </p>
            {!showArchived && !searchQuery && (
              <p className="text-xs">Click New Chat to get started</p>
            )}
          </div>
        )}

        {groups.map((group) => (
          <div key={group.label} className="mb-4">
            {/* Date group label */}
            <p
              className="text-xs font-semibold uppercase tracking-widest mb-2 px-1"
              style={{ color: "var(--text-muted)", letterSpacing: "0.08em" }}
            >
              {group.label}
            </p>

            <div className="space-y-1.5">
              {group.items.map((c) => {
                const dot   = MODE_DOT[c.mode] ?? "var(--accent)";
                const active = c.id === activeId;

                return (
                  <div
                    key={c.id}
                    onClick={() => { setMenuId(null); onSelect(c.id); }}
                    className={`convo-card group relative px-3.5 py-3 ${active ? "active" : ""}`}
                    style={{ opacity: c.archived ? 0.6 : 1 }}
                  >
                    <div className="flex items-start gap-2.5">
                      {/* Mode dot */}
                      <div
                        className="w-2 h-2 rounded-full flex-shrink-0 mt-1.5"
                        style={{ background: dot }}
                      />

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        {editingId === c.id ? (
                          <input
                            autoFocus
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onBlur={() => saveEdit(c.id)}
                            onKeyDown={(e) => e.key === "Enter" && saveEdit(c.id)}
                            className="w-full bg-transparent text-sm outline-none font-medium"
                            style={{ color: "var(--text-primary)" }}
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <p
                            className="text-sm font-medium truncate leading-snug"
                            style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}
                          >
                            {c.branchFromId && (
                              <GitBranch
                                size={10}
                                className="inline mr-1 opacity-50"
                                style={{ color: "var(--text-muted)" }}
                              />
                            )}
                            {truncate(c.title, 28)}
                          </p>
                        )}
                        <p
                          className="text-xs mt-0.5"
                          style={{ color: "var(--text-muted)", fontSize: "0.68rem" }}
                        >
                          {formatDate(c.updatedAt)}
                        </p>
                      </div>

                      {/* Action menu */}
                      <button
                        onClick={(e) => { e.stopPropagation(); setMenuId(menuId === c.id ? null : c.id); }}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-lg hover:bg-[var(--bg-tertiary)]"
                        style={{ color: "var(--text-muted)", flexShrink: 0 }}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </div>

                    {/* Context menu */}
                    {menuId === c.id && (
                      <div
                        ref={menuRef}
                        className="absolute right-2 top-full mt-1 z-50 rounded-[14px] py-1.5 min-w-48 animate-fade-only"
                        style={{
                          background: "var(--bg-card)",
                          border: "1px solid var(--border)",
                          boxShadow: "var(--shadow-lg)",
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MenuBtn icon={<Edit3 size={12} />} label="Rename" onClick={() => startEdit(c)} />
                        {onArchive && (
                          <MenuBtn
                            icon={c.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                            label={c.archived ? "Unarchive" : "Archive"}
                            onClick={() => { setMenuId(null); onArchive(c.id, !c.archived); }}
                          />
                        )}
                        {onExport && (
                          <>
                            <MenuBtn icon={<Download size={12} />} label="Export Markdown" onClick={() => { setMenuId(null); onExport(c.id, "markdown"); }} />
                            <MenuBtn icon={<Download size={12} />} label="Export JSON" onClick={() => { setMenuId(null); onExport(c.id, "json"); }} />
                          </>
                        )}
                        <div className="my-1 border-t" style={{ borderColor: "var(--border)" }} />
                        <MenuBtn
                          icon={<Trash2 size={12} />}
                          label="Delete"
                          onClick={() => { setMenuId(null); onDelete(c.id); }}
                          danger
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {hasMore && onLoadMore && (
          <button
            onClick={onLoadMore}
            className="w-full py-2.5 text-xs font-medium rounded-[12px] transition-all hover:opacity-80"
            style={{ color: "var(--text-muted)", background: "var(--bg-tertiary)", border: "1px solid var(--border)" }}
          >
            Load more…
          </button>
        )}
      </div>
    </div>
  );
}

// ── Small helper ──────────────────────────────────────────────────────────────

function MenuBtn({
  icon, label, onClick, danger = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors hover:opacity-80"
      style={{ color: danger ? "var(--accent-red)" : "var(--text-secondary)" }}
    >
      {icon}
      {label}
    </button>
  );
}
