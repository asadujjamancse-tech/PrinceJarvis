/**
 * =====================================================
 * FILE: validation.ts
 * PURPOSE: Input validation utilities for all API routes and agent tools
 * MODULE: Core Infrastructure
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - Validate and sanitize all external inputs before they touch the DB or filesystem
 * - Prevent path traversal attacks by resolving paths against an allowlist of roots
 * - Provide typed, throwing validators so callers can safely assume valid output
 *
 * Dependencies:
 * - Node.js path and os modules
 *
 * Last Updated: 2026-06-13
 * =====================================================
 */

// =====================================================
// Node.js Imports
// =====================================================
import * as path from "path";
import * as os from "os";

// =====================================================
// Constants
// =====================================================

/**
 * Directories the agent and file API are permitted to access.
 * Any resolved path that does not start with one of these roots is rejected.
 */
export const ALLOWED_FS_ROOTS: string[] = [
  os.homedir(),
  "/tmp",
];

// =====================================================
// File-system security
// =====================================================

/**
 * Resolves a user-supplied path to an absolute path and verifies it is
 * inside one of the allowed roots. Throws on any traversal attempt.
 *
 * @param inputPath - Raw path from the user or agent
 * @returns The resolved, canonical absolute path
 * @throws Error when the path resolves outside allowed directories
 */
export function validateFilePath(inputPath: string): string {
  if (!inputPath || typeof inputPath !== "string") {
    throw new Error("Path must be a non-empty string.");
  }

  // Expand ~ shorthand
  const expanded = inputPath.startsWith("~/")
    ? path.join(os.homedir(), inputPath.slice(2))
    : inputPath;

  const resolved = path.resolve(expanded);

  const allowed = ALLOWED_FS_ROOTS.some(
    (root) =>
      resolved === root ||
      resolved.startsWith(root + path.sep),
  );

  if (!allowed) {
    throw new Error(
      `Access denied: "${resolved}" is outside the permitted directories.`,
    );
  }

  return resolved;
}

// =====================================================
// String validators
// =====================================================

/**
 * Validates a required string field.
 *
 * @param value - The raw value from the request body
 * @param fieldName - Field name used in error messages
 * @param maxLength - Maximum allowed length (default 10 000)
 * @returns Trimmed, validated string
 * @throws Error if value is missing, not a string, or too long
 */
export function validateString(
  value: unknown,
  fieldName: string,
  maxLength = 10_000,
): string {
  if (typeof value !== "string") {
    throw new Error(`${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error(`${fieldName} is required.`);
  }
  if (trimmed.length > maxLength) {
    throw new Error(`${fieldName} must be under ${maxLength} characters.`);
  }
  return trimmed;
}

/**
 * Validates an optional string field — returns undefined when absent.
 *
 * @param value - The raw value (may be undefined/null/empty)
 * @param fieldName - Field name used in error messages
 * @param maxLength - Maximum allowed length (default 10 000)
 * @returns Trimmed string or undefined
 */
export function validateOptionalString(
  value: unknown,
  fieldName: string,
  maxLength = 10_000,
): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return validateString(value, fieldName, maxLength);
}

// =====================================================
// Enum validator
// =====================================================

/**
 * Validates a value against a fixed set of allowed strings.
 *
 * @param value - The raw value from the request body
 * @param fieldName - Field name used in error messages
 * @param allowed - Array of permitted values
 * @returns The validated value cast to T
 * @throws Error if value is not in the allowed set
 */
export function validateEnum<T extends string>(
  value: unknown,
  fieldName: string,
  allowed: readonly T[],
): T {
  if (!allowed.includes(value as T)) {
    throw new Error(
      `${fieldName} must be one of: ${allowed.join(", ")}. Got: "${value}".`,
    );
  }
  return value as T;
}

// =====================================================
// Number validator
// =====================================================

/**
 * Validates a number within an inclusive range.
 *
 * @param value - The raw value (will be coerced via Number())
 * @param fieldName - Field name used in error messages
 * @param min - Minimum allowed value (inclusive)
 * @param max - Maximum allowed value (inclusive)
 * @returns Validated number
 * @throws Error if value is NaN or out of range
 */
export function validateNumber(
  value: unknown,
  fieldName: string,
  min: number,
  max: number,
): number {
  const n = Number(value);
  if (Number.isNaN(n) || n < min || n > max) {
    throw new Error(`${fieldName} must be a number between ${min} and ${max}.`);
  }
  return n;
}

// =====================================================
// JSON helpers
// =====================================================

/**
 * Safely parses a JSON string.
 * Returns the fallback value instead of throwing on malformed input.
 *
 * @param json - Raw JSON string (may be null/undefined/malformed)
 * @param fallback - Value to return when parsing fails
 * @returns Parsed value or fallback
 */
export function safeJsonParse<T>(
  json: string | null | undefined,
  fallback: T,
): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

/**
 * Validates that a value is an array of strings, returning an empty array on failure.
 *
 * @param value - Raw value to coerce
 * @returns Validated string array
 */
export function coerceStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}
