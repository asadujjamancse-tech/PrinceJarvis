"use client";

import { useState, useEffect } from "react";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import { Briefcase, Plus, FileText, Wand2, ExternalLink, Trash2, ChevronDown } from "lucide-react";
import { formatDate } from "@/lib/utils";

interface Resume { id: string; name: string; category: string; content: string; }
interface Application { id: string; company: string; role: string; status: string; url?: string; salary?: string; appliedAt: string; resumeId?: string; }

const STATUS_COLORS: Record<string, string> = {
  applied: "#00d4ff", interview: "#fbbf24", offer: "#34d399", rejected: "#ff3d3d", accepted: "#34d399",
};
const CATEGORIES = ["it", "warehouse", "tiling", "hospitality", "cleaning", "general"];

export default function JobsPage() {
  const [tab, setTab] = useState<"tracker" | "resumes" | "cover-letter">("tracker");
  const [applications, setApplications] = useState<Application[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [showAddApp, setShowAddApp] = useState(false);
  const [showAddResume, setShowAddResume] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [generating, setGenerating] = useState(false);
  const [appForm, setAppForm] = useState({ company: "", role: "", url: "", salary: "", resumeId: "" });
  const [resumeForm, setResumeForm] = useState({ name: "", category: "it", content: "" });
  const [clForm, setClForm] = useState({ jobTitle: "", company: "", jobDescription: "", resumeId: "" });

  useEffect(() => { load(); }, []);

  const load = async () => {
    const [apps, res] = await Promise.all([
      fetch("/api/jobs?resource=applications").then((r) => r.json()),
      fetch("/api/jobs").then((r) => r.json()),
    ]);
    setApplications(Array.isArray(apps) ? apps : []);
    setResumes(Array.isArray(res) ? res : []);
  };

  const addApp = async () => {
    if (!appForm.company || !appForm.role) return;
    await fetch("/api/jobs?resource=application", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(appForm),
    });
    setShowAddApp(false);
    setAppForm({ company: "", role: "", url: "", salary: "", resumeId: "" });
    load();
  };

  const addResume = async () => {
    if (!resumeForm.name || !resumeForm.content) return;
    await fetch("/api/jobs?resource=resume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(resumeForm),
    });
    setShowAddResume(false);
    setResumeForm({ name: "", category: "it", content: "" });
    load();
  };

  const updateStatus = async (id: string, status: string) => {
    await fetch("/api/jobs", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, resource: "application", status }),
    });
    setApplications((prev) => prev.map((a) => a.id === id ? { ...a, status } : a));
  };

  const deleteApp = async (id: string) => {
    await fetch(`/api/jobs?id=${id}&resource=application`, { method: "DELETE" });
    setApplications((prev) => prev.filter((a) => a.id !== id));
  };

  const generateCoverLetter = async () => {
    if (!clForm.jobTitle || !clForm.company) return;
    setGenerating(true);
    setCoverLetter("");
    const res = await fetch("/api/jobs?resource=cover-letter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clForm),
    });
    const data = await res.json();
    setCoverLetter(data.coverLetter || "");
    setGenerating(false);
  };

  const TABS = [
    { id: "tracker", label: "Application Tracker" },
    { id: "resumes", label: "Resumes" },
    { id: "cover-letter", label: "Cover Letter Generator" },
  ] as const;

  return (
    <AppShell>
      <Header title="Job Assistant" subtitle="Track applications, manage resumes, generate cover letters" />

      {/* Tabs */}
      <div className="flex border-b px-6" style={{ borderColor: "var(--border)", background: "var(--bg-secondary)" }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="px-4 py-3 text-sm font-medium border-b-2 transition-all"
            style={{
              color: tab === t.id ? "#fbbf24" : "var(--text-muted)",
              borderColor: tab === t.id ? "#fbbf24" : "transparent",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {/* Application Tracker */}
        {tab === "tracker" && (
          <div>
            <div className="flex justify-between items-center mb-4">
              <div className="flex gap-4 text-sm">
                {Object.entries(STATUS_COLORS).map(([s, c]) => (
                  <span key={s} className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: c }} />
                    <span style={{ color: "var(--text-muted)" }}>{s}: <strong style={{ color: c }}>{applications.filter((a) => a.status === s).length}</strong></span>
                  </span>
                ))}
              </div>
              <button onClick={() => setShowAddApp(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium"
                style={{ background: "#fbbf2415", border: "1px solid #fbbf2430", color: "#fbbf24" }}>
                <Plus size={14} /> Add Application
              </button>
            </div>

            {showAddApp && (
              <div className="mb-5 rounded-xl p-5" style={{ background: "var(--bg-card)", border: "1px solid #fbbf2430" }}>
                <h3 className="text-sm font-semibold mb-4" style={{ color: "#fbbf24" }}>New Application</h3>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { key: "company", placeholder: "Company *" },
                    { key: "role", placeholder: "Role/Position *" },
                    { key: "url", placeholder: "Job URL" },
                    { key: "salary", placeholder: "Salary range" },
                  ].map(({ key, placeholder }) => (
                    <input key={key} value={appForm[key as keyof typeof appForm]} placeholder={placeholder}
                      onChange={(e) => setAppForm({ ...appForm, [key]: e.target.value })}
                      className="px-3 py-2 rounded-lg text-sm outline-none"
                      style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }} />
                  ))}
                  <select value={appForm.resumeId} onChange={(e) => setAppForm({ ...appForm, resumeId: e.target.value })}
                    className="px-3 py-2 rounded-lg text-sm outline-none col-span-2"
                    style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}>
                    <option value="">No resume attached</option>
                    {resumes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
                <div className="flex gap-2 mt-4">
                  <button onClick={addApp} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#fbbf2420", border: "1px solid #fbbf2440", color: "#fbbf24" }}>Add</button>
                  <button onClick={() => setShowAddApp(false)} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-muted)" }}>Cancel</button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {applications.map((app) => {
                const color = STATUS_COLORS[app.status] || "#6b7280";
                return (
                  <div key={app.id} className="group flex items-center gap-4 rounded-xl px-5 py-4"
                    style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>{app.role}</span>
                        <span className="text-sm" style={{ color: "var(--text-muted)" }}>@ {app.company}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs" style={{ color: "var(--text-muted)" }}>
                        <span>{formatDate(app.appliedAt)}</span>
                        {app.salary && <span>💰 {app.salary}</span>}
                      </div>
                    </div>
                    <select
                      value={app.status}
                      onChange={(e) => updateStatus(app.id, e.target.value)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium outline-none"
                      style={{ background: `${color}15`, border: `1px solid ${color}40`, color }}
                    >
                      {Object.keys(STATUS_COLORS).map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    {app.url && (
                      <a href={app.url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-muted)" }}>
                        <ExternalLink size={14} />
                      </a>
                    )}
                    <button onClick={() => deleteApp(app.id)} className="opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: "#ff3d3d" }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
              {applications.length === 0 && (
                <div className="text-center py-16">
                  <Briefcase size={48} className="mx-auto mb-4 opacity-20" style={{ color: "var(--text-muted)" }} />
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>No applications tracked yet</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Resumes */}
        {tab === "resumes" && (
          <div>
            <div className="flex justify-end mb-4">
              <button onClick={() => setShowAddResume(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium"
                style={{ background: "#fbbf2415", border: "1px solid #fbbf2430", color: "#fbbf24" }}>
                <Plus size={14} /> Add Resume
              </button>
            </div>

            {showAddResume && (
              <div className="mb-6 rounded-xl p-5" style={{ background: "var(--bg-card)", border: "1px solid #fbbf2430" }}>
                <h3 className="text-sm font-semibold mb-4" style={{ color: "#fbbf24" }}>New Resume</h3>
                <div className="space-y-3">
                  <input value={resumeForm.name} onChange={(e) => setResumeForm({ ...resumeForm, name: e.target.value })}
                    placeholder="Resume name (e.g. IT Resume 2025)"
                    className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                    style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }} />
                  <select value={resumeForm.category} onChange={(e) => setResumeForm({ ...resumeForm, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                    style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                  </select>
                  <textarea value={resumeForm.content} onChange={(e) => setResumeForm({ ...resumeForm, content: e.target.value })}
                    placeholder="Paste resume content here..."
                    rows={8} className="w-full px-3 py-2 rounded-lg text-sm outline-none resize-none font-mono"
                    style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }} />
                </div>
                <div className="flex gap-2 mt-4">
                  <button onClick={addResume} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#fbbf2420", border: "1px solid #fbbf2440", color: "#fbbf24" }}>Save Resume</button>
                  <button onClick={() => setShowAddResume(false)} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-muted)" }}>Cancel</button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              {resumes.map((r) => (
                <div key={r.id} className="rounded-xl p-5" style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}>
                  <div className="flex items-center gap-2 mb-2">
                    <FileText size={16} style={{ color: "#fbbf24" }} />
                    <span className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>{r.name}</span>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "#fbbf2420", color: "#fbbf24", border: "1px solid #fbbf2430" }}>
                    {r.category}
                  </span>
                  <p className="text-xs mt-3 line-clamp-3 leading-relaxed" style={{ color: "var(--text-muted)" }}>
                    {r.content.slice(0, 200)}...
                  </p>
                </div>
              ))}
              {resumes.length === 0 && !showAddResume && (
                <div className="col-span-2 text-center py-12">
                  <FileText size={48} className="mx-auto mb-4 opacity-20" style={{ color: "var(--text-muted)" }} />
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>No resumes yet. Add your resumes to use with job applications.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Cover Letter */}
        {tab === "cover-letter" && (
          <div className="max-w-2xl">
            <div className="rounded-xl p-5 mb-5" style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}>
              <h3 className="text-sm font-semibold mb-4" style={{ color: "#fbbf24" }}>Generate Cover Letter</h3>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <input value={clForm.jobTitle} onChange={(e) => setClForm({ ...clForm, jobTitle: e.target.value })}
                    placeholder="Job title *"
                    className="px-3 py-2 rounded-lg text-sm outline-none"
                    style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }} />
                  <input value={clForm.company} onChange={(e) => setClForm({ ...clForm, company: e.target.value })}
                    placeholder="Company name *"
                    className="px-3 py-2 rounded-lg text-sm outline-none"
                    style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }} />
                </div>
                <textarea value={clForm.jobDescription} onChange={(e) => setClForm({ ...clForm, jobDescription: e.target.value })}
                  placeholder="Paste the job description here..."
                  rows={5} className="w-full px-3 py-2 rounded-lg text-sm outline-none resize-none"
                  style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }} />
                <select value={clForm.resumeId} onChange={(e) => setClForm({ ...clForm, resumeId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-sm outline-none"
                  style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}>
                  <option value="">Use general profile</option>
                  {resumes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                <button
                  onClick={generateCoverLetter}
                  disabled={generating || !clForm.jobTitle || !clForm.company}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
                  style={{ background: "#fbbf2415", border: "1px solid #fbbf2430", color: "#fbbf24" }}
                >
                  <Wand2 size={14} />
                  {generating ? "Generating..." : "Generate Cover Letter"}
                </button>
              </div>
            </div>

            {coverLetter && (
              <div className="rounded-xl p-5" style={{ background: "var(--bg-card)", border: "1px solid #34d39930" }}>
                <div className="flex justify-between mb-3">
                  <h3 className="text-sm font-semibold" style={{ color: "#34d399" }}>Generated Cover Letter</h3>
                  <button
                    onClick={() => navigator.clipboard.writeText(coverLetter)}
                    className="text-xs px-3 py-1 rounded-lg"
                    style={{ background: "#34d39920", color: "#34d399", border: "1px solid #34d39930" }}
                  >
                    Copy
                  </button>
                </div>
                <pre className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-primary)" }}>
                  {coverLetter}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
