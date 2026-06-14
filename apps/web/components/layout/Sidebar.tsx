"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  MessageSquare, FolderOpen, Briefcase, BookOpen,
  Globe, Brain, CheckSquare, Settings, Zap,
  LayoutDashboard, Sun, Moon, Plus, Image,
} from "lucide-react";
import { useState, useEffect } from "react";

const NAV_ITEMS = [
  { href: "/",         icon: LayoutDashboard, label: "Dashboard" },
  { href: "/chat",     icon: MessageSquare,   label: "Chat"      },
  { href: "/research", icon: Globe,           label: "Research"  },
  { href: "/images",   icon: Image,           label: "Images"    },
  { href: "/files",    icon: FolderOpen,      label: "Files"     },
  { href: "/jobs",     icon: Briefcase,       label: "Jobs"      },
  { href: "/study",    icon: BookOpen,        label: "Study"     },
  { href: "/tasks",    icon: CheckSquare,     label: "Tasks"     },
  { href: "/memory",   icon: Brain,           label: "Memory"    },
];

export default function Sidebar() {
  const pathname = usePathname();
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  // Sync from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem("theme") as "dark" | "light" | null;
    const initial = stored ?? "dark";
    setTheme(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
  };

  return (
    <aside
      className="flex flex-col h-full items-center py-4 gap-1 flex-shrink-0"
      style={{
        width: 64,
        background: "var(--bg-secondary)",
        borderRight: "1px solid var(--border)",
      }}
    >
      {/* Logo */}
      <div className="mb-4 flex-shrink-0">
        <div
          className="w-9 h-9 rounded-[12px] flex items-center justify-center"
          style={{
            background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
            boxShadow: "0 4px 16px var(--accent-glow)",
          }}
        >
          <Zap size={16} color="#fff" strokeWidth={2.5} />
        </div>
      </div>

      {/* New Chat shortcut */}
      <Link href="/chat" title="New Chat">
        <button
          className="nav-icon mb-2"
          style={{ background: "var(--accent-soft)", color: "var(--accent)", border: "1px solid var(--accent-glow)" }}
          title="New Chat"
        >
          <Plus size={16} strokeWidth={2.5} />
        </button>
      </Link>

      <div className="w-6 border-t mb-2" style={{ borderColor: "var(--border)" }} />

      {/* Navigation */}
      <nav className="flex flex-col gap-1 flex-1">
        {NAV_ITEMS.map(({ href, icon: Icon, label }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href));
          return (
            <Link key={href} href={href} title={label}>
              <div className={cn("nav-icon", active && "active")} title={label}>
                <Icon size={18} strokeWidth={active ? 2.5 : 1.8} />
                {active && (
                  <div
                    className="absolute right-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-l"
                    style={{ background: "var(--accent)" }}
                  />
                )}
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Bottom controls */}
      <div className="flex flex-col gap-1">
        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="nav-icon"
          title={theme === "dark" ? "Switch to Light" : "Switch to Dark"}
        >
          {theme === "dark"
            ? <Sun size={17} strokeWidth={1.8} />
            : <Moon size={17} strokeWidth={1.8} />
          }
        </button>

        <Link href="/settings" title="Settings">
          <div className="nav-icon" title="Settings">
            <Settings size={17} strokeWidth={1.8} />
          </div>
        </Link>

        {/* User avatar */}
        <div
          className="w-9 h-9 rounded-[12px] flex items-center justify-center mt-1 text-xs font-bold"
          style={{
            background: "linear-gradient(135deg, var(--accent-warm), var(--accent-red))",
            color: "#fff",
          }}
          title="Prince"
        >
          P
        </div>
      </div>
    </aside>
  );
}
