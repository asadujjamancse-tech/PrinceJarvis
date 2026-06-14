"use client";

import { useState, useEffect, useCallback } from "react";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import MemoryCard from "@/components/memory/MemoryCard";
import MemoryForm from "@/components/memory/MemoryForm";
import Pagination from "@/components/ui/Pagination";
import { useMemoryStore, type Memory } from "@/stores/memoryStore";
import { Brain, Plus, Search } from "lucide-react";

const TYPES = ["", "preference", "project", "person", "goal", "fact", "career"] as const;
const PAGE_SIZE = 20;

interface PagedResponse {
  data: Memory[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export default function MemoryPage() {
  const store = useMemoryStore();
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState<Memory | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(async (targetPage = page) => {
    store.setLoading(true);
    const params = new URLSearchParams();
    if (store.searchQuery) params.set("search", store.searchQuery);
    if (store.selectedType) params.set("type", store.selectedType);
    params.set("page", String(targetPage));
    params.set("limit", String(PAGE_SIZE));

    try {
      const res = await fetch(`/api/memory?${params}`);
      const data: PagedResponse = await res.json();
      store.setMemories(data.data);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      setPage(data.page);
    } finally {
      store.setLoading(false);
    }
  }, [store, page]);

  // Reset to page 1 whenever search/filter changes
  useEffect(() => {
    const debounce = setTimeout(() => load(1), 300);
    return () => clearTimeout(debounce);
  }, [store.searchQuery, store.selectedType]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePageChange = (newPage: number) => {
    load(newPage);
  };

  const handleCreate = async (data: {
    title: string;
    content: string;
    type: string;
    importance: number;
    tags: string[];
  }) => {
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const memory: Memory = await res.json();
    store.addMemory(memory);
    setTotal((t) => t + 1);
    setShowForm(false);
  };

  const handleEdit = async (data: {
    title: string;
    content: string;
    type: string;
    importance: number;
    tags: string[];
  }) => {
    if (!editTarget) return;
    const res = await fetch("/api/memory", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editTarget.id, ...data }),
    });
    const updated: Memory = await res.json();
    store.updateMemory(editTarget.id, updated);
    setEditTarget(null);
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/memory?id=${id}`, { method: "DELETE" });
    store.removeMemory(id);
    setTotal((t) => Math.max(0, t - 1));
    // If we deleted the last item on a non-first page, go back one page
    if (store.memories.length === 1 && page > 1) {
      load(page - 1);
    }
  };

  return (
    <AppShell>
      <Header title="Memory" subtitle={`${total} memories stored`} />

      <div className="flex-1 overflow-y-auto p-6">
        {/* Controls */}
        <div className="mb-6 flex gap-3">
          <div className="relative flex-1">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              value={store.searchQuery}
              onChange={(e) => store.setSearchQuery(e.target.value)}
              placeholder="Semantic search memories…"
              className="w-full rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <select
            value={store.selectedType}
            onChange={(e) => store.setSelectedType(e.target.value)}
            className="rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border)",
              color: "var(--text-primary)",
            }}
          >
            {TYPES.map((t) => (
              <option key={t} value={t} style={{ backgroundColor: "var(--bg-tertiary)" }}>
                {t || "All types"}
              </option>
            ))}
          </select>

          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium"
            style={{
              backgroundColor: "#00d4ff15",
              border: "1px solid #00d4ff30",
              color: "#00d4ff",
            }}
          >
            <Plus size={14} />
            Add Memory
          </button>
        </div>

        {/* Memory grid */}
        {store.isLoading ? (
          <div className="grid grid-cols-2 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-40 animate-pulse rounded-xl"
                style={{ backgroundColor: "var(--bg-card)" }}
              />
            ))}
          </div>
        ) : store.memories.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <Brain size={48} style={{ color: "var(--text-muted)", opacity: 0.3 }} />
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              {store.searchQuery
                ? "No memories match your search."
                : "No memories yet. Chat with Jarvis — he'll remember important things automatically."}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              {store.memories.map((memory) => (
                <MemoryCard
                  key={memory.id}
                  memory={memory}
                  onDelete={handleDelete}
                  onEdit={(m) => setEditTarget(m)}
                />
              ))}
            </div>

            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              limit={PAGE_SIZE}
              onPage={handlePageChange}
              accentColor="#00d4ff"
            />
          </>
        )}
      </div>

      {/* Create modal */}
      {showForm && (
        <MemoryForm onSave={handleCreate} onCancel={() => setShowForm(false)} />
      )}

      {/* Edit modal */}
      {editTarget && (
        <MemoryForm
          initial={editTarget}
          onSave={handleEdit}
          onCancel={() => setEditTarget(null)}
        />
      )}
    </AppShell>
  );
}
