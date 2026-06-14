/**
 * =====================================================
 * FILE: web-search.ts
 * PURPOSE: Web search with Tavily → Brave → DDG Lite → Wikipedia fallback chain
 * MODULE: Search
 * =====================================================
 *
 * Provider priority:
 *   1. Tavily      — TAVILY_API_KEY   (1 000 free searches/month, best for research)
 *   2. Brave       — BRAVE_SEARCH_API_KEY / SEARCH_API_KEY (2 000 free/month)
 *   3. DDG Lite    — no key, scrapes lite.duckduckgo.com (reliable, no bot-block)
 *   4. Wikipedia   — no key, MediaWiki search API (factual / entity queries)
 *   5. DDG Instant — no key, entity/abstract summaries (last resort)
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { logger } from "@/lib/logger";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface SearchResponse {
  provider: string;
  query: string;
  results: SearchResult[];
  /** Pre-formatted text for the LLM tool context message. */
  text: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function formatResults(provider: string, query: string, results: SearchResult[]): string {
  const lines = results.map(
    (r, i) => `${i + 1}. **${r.title}**\n   ${r.url}\n   ${r.snippet}`,
  );
  return `${provider} results for "${query}":\n\n${lines.join("\n\n")}`;
}

const TIMEOUT_MS = 12_000;

// ── Provider: Tavily ──────────────────────────────────────────────────────────

async function searchTavily(query: string, count: number): Promise<SearchResult[] | null> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return null;

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: key, query, max_results: count, search_depth: "basic" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      results?: Array<{ title: string; url: string; content: string }>;
    };
    const items = data.results ?? [];
    if (!items.length) return null;

    return items.map((r) => ({ title: r.title, url: r.url, snippet: r.content.slice(0, 300) }));
  } catch (err) {
    logger.warn("web-search:tavily", "Request failed", { error: String(err) });
    return null;
  }
}

// ── Provider: Brave Search ────────────────────────────────────────────────────

async function searchBrave(query: string, count: number): Promise<SearchResult[] | null> {
  const key = process.env.BRAVE_SEARCH_API_KEY ?? process.env.SEARCH_API_KEY;
  if (!key) return null;

  try {
    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", String(count));

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json", "X-Subscription-Token": key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      web?: { results?: Array<{ title: string; url: string; description: string }> };
    };
    const items = data.web?.results ?? [];
    if (!items.length) return null;

    return items.map((r) => ({ title: r.title, url: r.url, snippet: r.description }));
  } catch (err) {
    logger.warn("web-search:brave", "Request failed", { error: String(err) });
    return null;
  }
}

// ── Provider: DuckDuckGo Lite (no key, reliable) ─────────────────────────────

// Ad/tracking hosts to skip in DDG Lite results
const DDG_AD_PATTERNS = ["duckduckgo.com/y.js", "bing.com/aclick", "bing.com/ck/"];

async function searchDDGLite(query: string, count: number): Promise<SearchResult[] | null> {
  try {
    const params = new URLSearchParams({ q: query });
    const res = await fetch(`https://lite.duckduckgo.com/lite/?${params}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const html = await res.text();

    // Two-pass extraction:
    // Pass 1 — find all <a class='result-link'> tags, then extract uddg= URL from each
    const anchorRe = /<a\s[^>]*class='result-link'[^>]*>([^<]+)<\/a>/g;
    const uddgRe   = /[?&]uddg=([^&"']+)/;

    const links: Array<{ url: string; title: string }> = [];

    for (const m of html.matchAll(anchorRe)) {
      const fullTag = m[0];
      const title   = decodeEntities(m[1].trim());
      const uddgMatch = fullTag.match(uddgRe);
      if (!uddgMatch) continue;
      try {
        const url = decodeURIComponent(uddgMatch[1]);
        if (!url.startsWith("http")) continue;
        if (DDG_AD_PATTERNS.some((p) => url.includes(p))) continue;
        links.push({ url, title });
      } catch { /* skip malformed URLs */ }
    }

    // Pass 2 — extract snippets by position (pairs with links 1-to-1)
    const snippetRe = /<td class='result-snippet'>\s*([\s\S]*?)\s*<\/td>/g;
    const snippets: string[] = [];
    for (const m of html.matchAll(snippetRe)) {
      snippets.push(decodeEntities(stripHtml(m[1])));
    }

    const results: SearchResult[] = links.slice(0, count).map((l, i) => ({
      title: l.title,
      url: l.url,
      snippet: snippets[i] ?? "",
    }));

    return results.length > 0 ? results : null;
  } catch (err) {
    logger.warn("web-search:ddg-lite", "Request failed", { error: String(err) });
    return null;
  }
}

// ── Provider: Wikipedia Search API ───────────────────────────────────────────

async function searchWikipedia(query: string, count: number): Promise<SearchResult[] | null> {
  try {
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("list", "search");
    url.searchParams.set("srsearch", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("srlimit", String(count));
    url.searchParams.set("srprop", "snippet|titlesnippet");

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "JarvisAI/1.0 (research agent)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      query?: { search?: Array<{ title: string; snippet: string }> };
    };
    const items = data.query?.search ?? [];
    if (!items.length) return null;

    return items.map((r) => ({
      title: r.title,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, "_"))}`,
      snippet: decodeEntities(stripHtml(r.snippet)),
    }));
  } catch (err) {
    logger.warn("web-search:wikipedia", "Request failed", { error: String(err) });
    return null;
  }
}

// ── Provider: DuckDuckGo Instant Answers ─────────────────────────────────────

async function searchDDGInstant(query: string, count: number): Promise<SearchResult[] | null> {
  try {
    const url = new URL("https://api.duckduckgo.com/");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "json");
    url.searchParams.set("no_html", "1");
    url.searchParams.set("skip_disambig", "1");

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };

    const results: SearchResult[] = [];

    if (data.AbstractText) {
      results.push({ title: "Summary", url: data.AbstractURL ?? "", snippet: data.AbstractText });
    }

    (data.RelatedTopics ?? [])
      .filter((t) => t.Text)
      .slice(0, count - results.length)
      .forEach((t) => {
        results.push({ title: t.Text!.slice(0, 80), url: t.FirstURL ?? "", snippet: t.Text! });
      });

    return results.length > 0 ? results : null;
  } catch (err) {
    logger.warn("web-search:ddg-instant", "Request failed", { error: String(err) });
    return null;
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Waterfall: Tavily → Brave → DDG Lite → Wikipedia → DDG Instant
 * Always returns a SearchResponse; results array is empty only if all fail.
 */
export async function webSearch(query: string, count = 5): Promise<SearchResponse> {
  const n = Math.min(Math.max(1, count), 10);

  const providers = [
    { name: "Tavily",       fn: () => searchTavily(query, n)    },
    { name: "Brave Search", fn: () => searchBrave(query, n)     },
    { name: "DuckDuckGo",   fn: () => searchDDGLite(query, n)   },
    { name: "Wikipedia",    fn: () => searchWikipedia(query, n) },
    { name: "DDG Instant",  fn: () => searchDDGInstant(query, n)},
  ];

  for (const { name, fn } of providers) {
    const results = await fn();
    if (results && results.length > 0) {
      logger.info("web-search", `${name}: ${results.length} result(s)`, { query });
      return { provider: name, query, results, text: formatResults(name, query, results) };
    }
  }

  logger.warn("web-search", "All providers exhausted", { query });
  return {
    provider: "none",
    query,
    results: [],
    text: `No live search results found for "${query}". Please answer from your training knowledge, making clear which parts are from your knowledge base rather than live search.`,
  };
}
