"use client";

import { useState, useEffect, useCallback } from "react";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import Pagination from "@/components/ui/Pagination";
import { CheckSquare, Plus, Trash2, Circle, CheckCircle2, Clock } from "lucide-react";
import { formatDate } from "@/lib/utils";

interface Task {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  dueDate?: string;
  tags: string[];
  createdAt: string;
}

interface PagedTasks {
  data: Task[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "#6b7280", medium: "#fbbf24", high: "#ff3d3d",
};

const PAGE_SIZE = 20;

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", priority: "medium", dueDate: "" });

  const load = useCallback(async (targetPage = 1) => {
    const res = await fetch(`/api/tasks?page=${targetPage}&limit=${PAGE_SIZE}`);
    if (!res.ok) return;
    const data: PagedTasks = await res.json();
    setTasks(data.data);
    setTotal(data.total);
    setPage(data.page);
    setTotalPages(data.totalPages);
  }, []);

  useEffect(() => { load(1); }, [load]);

  const add = async () => {
    if (!form.title.trim()) return;
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm({ title: "", description: "", priority: "medium", dueDate: "" });
    // Go to page 1 so the new task appears (tasks are sorted newest first)
    load(1);
  };

  const toggle = async (task: Task) => {
    const status = task.status === "done" ? "pending" : "done";
    await fetch("/api/tasks", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, status }),
    });
    setTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, status } : t));
  };

  const remove = async (id: string) => {
    await fetch(`/api/tasks?id=${id}`, { method: "DELETE" });
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setTotal((t) => Math.max(0, t - 1));
    // If we removed the last item on a non-first page, go back
    const remaining = tasks.filter((t) => t.id !== id);
    if (remaining.length === 0 && page > 1) {
      load(page - 1);
    }
  };

  const pending = tasks.filter((t) => t.status === "pending");
  const done = tasks.filter((t) => t.status === "done");

  return (
    <AppShell>
      <Header title="Tasks" subtitle="Your personal task manager" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <div className="flex gap-4 text-sm" style={{ color: "var(--text-muted)" }}>
            <span><strong style={{ color: "#fb923c" }}>{pending.length}</strong> pending</span>
            <span><strong style={{ color: "#34d399" }}>{done.length}</strong> done</span>
            {total > PAGE_SIZE && (
              <span className="opacity-60">({total} total)</span>
            )}
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium"
            style={{ background: "#fb923c15", border: "1px solid #fb923c30", color: "#fb923c" }}
          >
            <Plus size={14} /> Add Task
          </button>
        </div>

        {/* Add form */}
        {showAdd && (
          <div className="mb-6 rounded-xl p-5" style={{ background: "var(--bg-card)", border: "1px solid #fb923c30" }}>
            <h3 className="text-sm font-semibold mb-4" style={{ color: "#fb923c" }}>New Task</h3>
            <div className="space-y-3">
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Task title *"
                className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
                onKeyDown={(e) => e.key === "Enter" && add()}
              />
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Description (optional)"
                className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
              />
              <div className="flex gap-3">
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg text-sm outline-none"
                  style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
                >
                  <option value="low">Low priority</option>
                  <option value="medium">Medium priority</option>
                  <option value="high">High priority</option>
                </select>
                <input
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg text-sm outline-none"
                  style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
                />
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={add} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#fb923c20", border: "1px solid #fb923c40", color: "#fb923c" }}>Create</button>
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-muted)" }}>Cancel</button>
            </div>
          </div>
        )}

        {/* Pending tasks */}
        {pending.length > 0 && (
          <div className="mb-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>Pending</h3>
            <div className="space-y-2">
              {pending.map((task) => (
                <TaskRow key={task.id} task={task} onToggle={toggle} onDelete={remove} />
              ))}
            </div>
          </div>
        )}

        {/* Completed tasks */}
        {done.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>Completed</h3>
            <div className="space-y-2">
              {done.map((task) => (
                <TaskRow key={task.id} task={task} onToggle={toggle} onDelete={remove} />
              ))}
            </div>
          </div>
        )}

        {tasks.length === 0 && !showAdd && (
          <div className="flex flex-col items-center justify-center py-16">
            <CheckSquare size={48} className="mb-4 opacity-20" style={{ color: "var(--text-muted)" }} />
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>No tasks yet. Add one or ask Jarvis to create tasks for you.</p>
          </div>
        )}

        {/* Pagination */}
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          limit={PAGE_SIZE}
          onPage={load}
          accentColor="#fb923c"
        />
      </div>
    </AppShell>
  );
}

function TaskRow({ task, onToggle, onDelete }: {
  task: Task;
  onToggle: (t: Task) => void;
  onDelete: (id: string) => void;
}) {
  const isDone = task.status === "done";
  const pc = PRIORITY_COLORS[task.priority] || "#6b7280";

  return (
    <div
      className="group flex items-center gap-3 rounded-xl px-4 py-3 transition-all"
      style={{ background: "var(--bg-card)", border: "1px solid var(--border)", opacity: isDone ? 0.6 : 1 }}
    >
      <button onClick={() => onToggle(task)} style={{ color: isDone ? "#34d399" : pc, flexShrink: 0 }}>
        {isDone ? <CheckCircle2 size={18} /> : <Circle size={18} />}
      </button>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium" style={{
          color: "var(--text-primary)",
          textDecoration: isDone ? "line-through" : "none",
        }}>
          {task.title}
        </p>
        {task.description && (
          <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{task.description}</p>
        )}
      </div>

      <div className="flex items-center gap-3 text-xs" style={{ color: "var(--text-muted)" }}>
        {task.dueDate && (
          <span className="flex items-center gap-1" style={{ color: "#fbbf24" }}>
            <Clock size={10} />
            {new Date(task.dueDate).toLocaleDateString("en-AU")}
          </span>
        )}
        <span className="px-2 py-0.5 rounded-full text-xs" style={{ background: `${pc}20`, color: pc, border: `1px solid ${pc}30` }}>
          {task.priority}
        </span>
        <button onClick={() => onDelete(task.id)} className="opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: "#ff3d3d" }}>
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}
