"use client";

import { useState } from "react";
import { Trash2, Edit2, Tag, Star, Clock } from "lucide-react";
import type { Memory } from "@/stores/memoryStore";

const TYPE_COLORS: Record<string, { bg: string; text: string }> = {
  preference: { bg: "#00d4ff15", text: "#00d4ff" },
  project:    { bg: "#818cf815", text: "#818cf8" },
  person:     { bg: "#f472b615", text: "#f472b6" },
  goal:       { bg: "#34d39915", text: "#34d399" },
  fact:       { bg: "#fbbf2415", text: "#fbbf24" },
  career:     { bg: "#fb923c15", text: "#fb923c" },
};

interface MemoryCardProps {
  memory: Memory;
  onDelete: (id: string) => void;
  onEdit: (memory: Memory) => void;
}

export default function MemoryCard({ memory, onDelete, onEdit }: MemoryCardProps) {
  const [confirming, setConfirming] = useState(false);
  const colors = TYPE_COLORS[memory.type] ?? { bg: "#6b728015", text: "#6b7280" };

  const handleDelete = () => {
    if (confirming) {
      onDelete(memory.id);
    } else {
      setConfirming(true);
      setTimeout(() => setConfirming(false), 3000);
    }
  };

  return (
    <div
      className="rounded-xl border p-4 transition-all hover:border-opacity-80"
      style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border)" }}
    >
      {/* Header */}
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize"
            style={{ backgroundColor: colors.bg, color: colors.text }}
          >
            {memory.type}
          </span>
          <h3
            className="truncate text-sm font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            {memory.title}
          </h3>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {/* Importance stars */}
          <span className="flex items-center gap-0.5 text-xs" style={{ color: "#fbbf24" }}>
            <Star size={11} fill="#fbbf24" />
            {memory.importance}
          </span>

          <button
            onClick={() => onEdit(memory)}
            className="rounded p-1 transition-colors hover:bg-white/10"
            title="Edit"
          >
            <Edit2 size={13} style={{ color: "var(--text-muted)" }} />
          </button>

          <button
            onClick={handleDelete}
            className="rounded p-1 transition-colors hover:bg-red-500/10"
            title={confirming ? "Click again to confirm" : "Delete"}
          >
            <Trash2
              size={13}
              style={{ color: confirming ? "var(--accent-red)" : "var(--text-muted)" }}
            />
          </button>
        </div>
      </div>

      {/* Content */}
      <p className="mb-3 text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
        {memory.content.length > 200
          ? `${memory.content.slice(0, 200)}…`
          : memory.content}
      </p>

      {/* Footer */}
      <div className="flex items-center justify-between">
        <div className="flex flex-wrap gap-1">
          {memory.tags.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs"
              style={{ backgroundColor: "var(--bg-tertiary)", color: "var(--text-muted)" }}
            >
              <Tag size={9} />
              {tag}
            </span>
          ))}
        </div>
        <span
          className="flex items-center gap-1 text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          <Clock size={10} />
          {new Date(memory.updatedAt).toLocaleDateString("en-AU", {
            month: "short",
            day: "numeric",
          })}
        </span>
      </div>

      {confirming && (
        <p className="mt-2 text-xs" style={{ color: "var(--accent-red)" }}>
          Click delete again to confirm removal.
        </p>
      )}
    </div>
  );
}
