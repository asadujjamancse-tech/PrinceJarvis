/**
 * =====================================================
 * FILE: make-request.ts
 * PURPOSE: Creates NextRequest objects for route handler unit tests.
 * =====================================================
 *
 * Next.js App Router route handlers receive a NextRequest.
 * This helper builds one without needing a running server.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";

export function makeRequest(
  method: string,
  url: string,
  body?: unknown,
  headers?: Record<string, string>,
): NextRequest {
  const fullUrl = url.startsWith("http") ? url : `http://localhost:3000${url}`;

  const init: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  };

  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  // Next.js RequestInit differs slightly from the global RequestInit (no null signal).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new NextRequest(fullUrl, init as any);
}

/**
 * Parse a Response as JSON. Throws with the status code on failure.
 */
export async function parseJson<T = Record<string, unknown>>(res: Response): Promise<T> {
  if (!res.headers.get("content-type")?.includes("application/json")) {
    const text = await res.text();
    throw new Error(`Expected JSON, got: ${text.slice(0, 200)} (status ${res.status})`);
  }
  return res.json() as Promise<T>;
}
