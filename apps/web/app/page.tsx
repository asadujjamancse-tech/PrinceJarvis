"use client";

import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import { useSession } from "next-auth/react";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  MessageSquare, FolderOpen, Briefcase, BookOpen,
  Globe, Brain, CheckSquare, Zap, TrendingUp, Clock, Image,
} from "lucide-react";
import { formatDate } from "@/lib/utils";

interface Stats {
  conversations: number;
  memories: number;
  tasks: number;
  applications: number;
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const userName = session?.user?.name ?? "Prince";
  const [stats, setStats] = useState<Stats>({ conversations: 0, memories: 0, tasks: 0, applications: 0 });
  const [recentConvos, setRecentConvos] = useState<Array<{ id: string; title: string; updatedAt: string }>>([]);
  const [time, setTime] = useState("");

  useEffect(() => {
    loadStats();
    const tick = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const loadStats = async () => {
    try {
      const [convos, memories, tasks, apps] = await Promise.all([
        fetch("/api/chat").then((r) => r.json()),
        fetch("/api/memory").then((r) => r.json()),
        fetch("/api/tasks").then((r) => r.json()),
        fetch("/api/jobs?resource=applications").then((r) => r.json()),
      ]);
      setStats({
        conversations: Array.isArray(convos) ? convos.length : 0,
        memories: Array.isArray(memories) ? memories.length : 0,
        tasks: Array.isArray(tasks) ? tasks.filter((t: { status: string }) => t.status === "pending").length : 0,
        applications: Array.isArray(apps) ? apps.length : 0,
      });
      setRecentConvos(Array.isArray(convos) ? convos.slice(0, 5) : []);
    } catch {}
  };

  const quickActions = [
    { href: "/chat", icon: MessageSquare, label: "New Chat", color: "#00d4ff", bg: "#00d4ff15" },
    { href: "/research", icon: Globe, label: "Research", color: "#a78bfa", bg: "#a78bfa15" },
    { href: "/jobs", icon: Briefcase, label: "Job Hunt", color: "#fbbf24", bg: "#fbbf2415" },
    { href: "/study", icon: BookOpen, label: "Study", color: "#f472b6", bg: "#f472b615" },
    { href: "/files", icon: FolderOpen, label: "Files", color: "#34d399", bg: "#34d39915" },
    { href: "/images", icon: Image, label: "Images", color: "#f472b6", bg: "#f472b615" },
    { href: "/tasks", icon: CheckSquare, label: "Tasks", color: "#fb923c", bg: "#fb923c15" },
  ];

  const statCards = [
    { label: "Conversations", value: stats.conversations, icon: MessageSquare, color: "#00d4ff" },
    { label: "Memories", value: stats.memories, icon: Brain, color: "#818cf8" },
    { label: "Pending Tasks", value: stats.tasks, icon: CheckSquare, color: "#fb923c" },
    { label: "Job Applications", value: stats.applications, icon: Briefcase, color: "#fbbf24" },
  ];

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  };

  return (
    <AppShell>
      <Header title="Dashboard" subtitle="Prince Jarvis Control Centre" />

      <div className="flex-1 overflow-y-auto p-6">
        {/* Hero */}
        <div
          className="rounded-2xl p-6 mb-6 relative overflow-hidden"
          style={{ background: "linear-gradient(135deg, #0f172a 0%, #16213e 50%, #0f172a 100%)", border: "1px solid #00d4ff20" }}
        >
          <div className="absolute inset-0 opacity-5" style={{ backgroundImage: "radial-gradient(circle at 20% 50%, #00d4ff 0%, transparent 60%)" }} />
          <div className="relative">
            <div className="flex items-center gap-3 mb-2">
              <Zap size={20} style={{ color: "#00d4ff" }} />
              <span className="text-xs font-mono uppercase tracking-widest" style={{ color: "#00d4ff" }}>JARVIS ONLINE</span>
            </div>
            <h2 className="text-2xl font-bold mb-1" style={{ color: "var(--text-primary)" }}>{greeting()}, {userName}.</h2>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              All systems operational · {new Date().toLocaleDateString("en-AU", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
            </p>
            <div className="mt-3 font-mono text-sm" style={{ color: "#00d4ff80" }}>{time}</div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          {statCards.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="rounded-xl p-4" style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>{s.label}</span>
                  <Icon size={16} style={{ color: s.color }} />
                </div>
                <div className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-6">
          {/* Quick actions */}
          <div className="col-span-2">
            <h3 className="text-xs font-semibold mb-3 flex items-center gap-2 uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              <Zap size={12} /> Quick Actions
            </h3>
            <div className="grid grid-cols-3 gap-3">
              {quickActions.map(({ href, icon: Icon, label, color, bg }) => (
                <Link key={href} href={href}
                  className="flex flex-col items-center gap-3 rounded-xl p-5 text-center transition-all hover:scale-105"
                  style={{ background: bg, border: `1px solid ${color}30`, color }}
                >
                  <Icon size={24} />
                  <span className="text-sm font-medium">{label}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Recent chats */}
          <div>
            <h3 className="text-xs font-semibold mb-3 flex items-center gap-2 uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              <Clock size={12} /> Recent Chats
            </h3>
            <div className="rounded-xl overflow-hidden" style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}>
              {recentConvos.length === 0 ? (
                <div className="p-4 text-center text-sm" style={{ color: "var(--text-muted)" }}>No conversations yet</div>
              ) : (
                recentConvos.map((c) => (
                  <Link key={c.id} href={`/chat?id=${c.id}`}
                    className="flex items-start gap-3 px-4 py-3 border-b hover:opacity-80 transition-opacity last:border-0"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <MessageSquare size={13} className="mt-0.5 flex-shrink-0" style={{ color: "#00d4ff" }} />
                    <div className="min-w-0">
                      <p className="text-xs truncate" style={{ color: "var(--text-primary)" }}>{c.title}</p>
                      <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{formatDate(c.updatedAt)}</p>
                    </div>
                  </Link>
                ))
              )}
            </div>
            <Link href="/chat"
              className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium transition-all hover:opacity-80"
              style={{ background: "#00d4ff15", border: "1px solid #00d4ff30", color: "#00d4ff" }}
            >
              <MessageSquare size={14} /> New Chat
            </Link>
          </div>
        </div>

        {/* System status */}
        <div className="mt-6 rounded-xl p-4" style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}>
          <h3 className="text-xs font-semibold mb-3 flex items-center gap-2 uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            <TrendingUp size={12} /> System Status
          </h3>
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: "AI Engine", status: "Online", color: "#34d399" },
              { label: "Memory", status: "Active", color: "#34d399" },
              { label: "File Agent", status: "Ready", color: "#34d399" },
              { label: "Voice", status: "Available", color: "#fbbf24" },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                <div>
                  <p className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>{s.label}</p>
                  <p className="text-xs" style={{ color: s.color }}>{s.status}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
