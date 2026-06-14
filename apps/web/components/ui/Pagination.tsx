"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPage: (page: number) => void;
  /** Optional accent colour. Defaults to cyan. */
  accentColor?: string;
}

/**
 * Generic page navigation strip.
 *
 * Shows: < prev  Page N of M (X–Y of Z items)  next >
 * Hidden when there is only one page.
 */
export default function Pagination({
  page,
  totalPages,
  total,
  limit,
  onPage,
  accentColor = "#00d4ff",
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  const btn = (label: React.ReactNode, targetPage: number, disabled: boolean) => (
    <button
      onClick={() => !disabled && onPage(targetPage)}
      disabled={disabled}
      className="flex items-center justify-center w-8 h-8 rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed"
      style={{
        background: disabled ? "transparent" : "var(--bg-tertiary)",
        border: "1px solid var(--border)",
        color: "var(--text-muted)",
      }}
    >
      {label}
    </button>
  );

  // Build compact window: always show first, last, current ± 1
  const pageNumbers: (number | "…")[] = [];
  const add = (n: number) => {
    if (!pageNumbers.includes(n)) pageNumbers.push(n);
  };

  add(1);
  if (page - 1 > 2) pageNumbers.push("…");
  if (page > 2) add(page - 1);
  add(page);
  if (page < totalPages - 1) add(page + 1);
  if (page + 1 < totalPages - 1) pageNumbers.push("…");
  add(totalPages);

  return (
    <div className="flex items-center justify-between mt-6 select-none">
      {/* Item range */}
      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
        {from}–{to} of {total}
      </span>

      {/* Page buttons */}
      <div className="flex items-center gap-1">
        {btn(<ChevronLeft size={14} />, page - 1, page === 1)}

        {pageNumbers.map((n, i) =>
          n === "…" ? (
            <span key={`ellipsis-${i}`} className="w-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              …
            </span>
          ) : (
            <button
              key={n}
              onClick={() => onPage(n as number)}
              className="w-8 h-8 rounded-lg text-xs font-medium transition-all"
              style={{
                background: n === page ? `${accentColor}20` : "var(--bg-tertiary)",
                border: `1px solid ${n === page ? `${accentColor}40` : "var(--border)"}`,
                color: n === page ? accentColor : "var(--text-muted)",
              }}
            >
              {n}
            </button>
          )
        )}

        {btn(<ChevronRight size={14} />, page + 1, page === totalPages)}
      </div>
    </div>
  );
}
