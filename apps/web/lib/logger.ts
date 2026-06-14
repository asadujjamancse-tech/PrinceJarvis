/**
 * =====================================================
 * FILE: logger.ts
 * PURPOSE: Structured logging service for all server-side modules
 * MODULE: Core Infrastructure
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - Provide consistent info/warn/error/audit log levels with timestamps
 * - Include module name and optional context metadata in every entry
 * - Persist audit events to the AuditLog table asynchronously
 *
 * Dependencies:
 * - Node.js built-ins only (no external packages)
 *
 * Last Updated: 2026-06-13
 * =====================================================
 */

// =====================================================
// Types
// =====================================================

type LogLevel = "INFO" | "WARN" | "ERROR" | "AUDIT";

interface LogContext {
  [key: string]: unknown;
}

// =====================================================
// Internal helpers
// =====================================================

/**
 * Formats a structured log line.
 * @param level - Severity level
 * @param module - Originating module name
 * @param message - Human-readable message
 * @param context - Optional key-value metadata
 * @returns Formatted log string
 */
function buildLogLine(
  level: LogLevel,
  module: string,
  message: string,
  context?: LogContext,
): string {
  const ts = new Date().toISOString();
  const base = `[${ts}] [${level.padEnd(5)}] [${module}] ${message}`;
  return context ? `${base} | ${JSON.stringify(context)}` : base;
}

/**
 * Writes an audit record to the AuditLog table without blocking the caller.
 * Swallows DB errors so logging never interrupts the hot path.
 */
function writeAuditToDb(module: string, message: string, context?: LogContext): void {
  // Dynamic import avoids circular dependency with lib/db at module init time
  import("@/lib/db")
    .then(({ prisma }) =>
      prisma.auditLog.create({
        data: {
          action: `${module}:${message}`,
          details: JSON.stringify(context ?? {}),
        },
      }),
    )
    .catch(() => {
      // Non-critical — DB unavailable should never silence other errors
    });
}

// =====================================================
// Public logger interface
// =====================================================

export const logger = {
  /**
   * Informational events — normal application flow.
   * @param module - Module emitting the log (e.g. "chat-api", "tools")
   * @param message - Event description
   * @param context - Optional structured metadata
   */
  info(module: string, message: string, context?: LogContext): void {
    console.log(buildLogLine("INFO", module, message, context));
  },

  /**
   * Warning events — unexpected but recoverable situations.
   */
  warn(module: string, message: string, context?: LogContext): void {
    console.warn(buildLogLine("WARN", module, message, context));
  },

  /**
   * Error events — operation failures that need attention.
   */
  error(module: string, message: string, context?: LogContext): void {
    console.error(buildLogLine("ERROR", module, message, context));
  },

  /**
   * Audit events — security-relevant actions (file access, key changes, deletes).
   * Logged to console AND persisted to the AuditLog table.
   */
  audit(module: string, message: string, context?: LogContext): void {
    console.log(buildLogLine("AUDIT", module, message, context));
    writeAuditToDb(module, message, context);
  },
};
