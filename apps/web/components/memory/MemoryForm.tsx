"use client";

import { useState } from "react";
import { X, Save } from "lucide-react";
import type { Memory } from "@/stores/memoryStore";

const TYPES = ["fact", "preference", "project", "person", "goal", "career"] as const;

interface MemoryFormProps {
  initial?: Partial<Memory>;
  onSave: (data: {
    title: string;
    content: string;
    type: string;
    importance: number;
    tags: string[];
  }) => Promise<void>;
  onCancel: () => void;
}

export default function MemoryForm({ initial, onSave, onCancel }: MemoryFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [type, setType] = useState(initial?.type ?? "fact");
  const [importance, setImportance] = useState(initial?.importance ?? 5);
  const [tagInput, setTagInput] = useState(initial?.tags?.join(", ") ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    if (!title.trim() || !content.trim()) {
      setError("Title and content are required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const tags = tagInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await onSave({ title: title.trim(), content: content.trim(), type, importance, tags });
    } catch {
      setError("Failed to save memory. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.7)" }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border)" }}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
            {initial?.id ? "Edit Memory" : "New Memory"}
          </h2>
          <button onClick={onCancel}>
            <X size={18} style={{ color: "var(--text-muted)" }} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>
              Title
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short description"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border)", color: "var(--text-primary)" }}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>
              Content
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What should Jarvis remember?"
              rows={4}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none resize-none"
              style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border)", color: "var(--text-primary)" }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>
                Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border)", color: "var(--text-primary)" }}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t} style={{ backgroundColor: "var(--bg-tertiary)" }}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>
                Importance ({importance})
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={importance}
                onChange={(e) => setImportance(Number(e.target.value))}
                className="w-full mt-2"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>
              Tags (comma-separated)
            </label>
            <input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              placeholder="work, personal, tech"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border)", color: "var(--text-primary)" }}
            />
          </div>

          {error && (
            <p className="text-sm" style={{ color: "var(--accent-red)" }}>
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              onClick={onCancel}
              className="rounded-lg px-4 py-2 text-sm transition-opacity hover:opacity-70"
              style={{ color: "var(--text-muted)" }}
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
              style={{ backgroundColor: "var(--accent-blue)", color: "#000" }}
            >
              <Save size={14} />
              {saving ? "Saving…" : "Save Memory"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
