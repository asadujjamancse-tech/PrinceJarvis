# ⚡ Prince Jarvis — Personal AI Operating System

A production-quality personal AI assistant inspired by Iron Man's J.A.R.V.I.S.

## Quick Start

```bash
# 1. Add your Anthropic API key to apps/web/.env.local
nano apps/web/.env.local   # add ANTHROPIC_API_KEY=sk-ant-...

# 2. Start Jarvis
./start.sh

# 3. Open browser
open http://localhost:3000
```

## What's Built

| Feature | Status | Notes |
|---|---|---|
| AI Chat (streaming) | ✅ | Claude Sonnet 4.6 with tool use |
| Dashboard | ✅ | Stats, quick actions, live clock |
| Long-term Memory | ✅ | SQLite-backed, searchable |
| File Explorer | ✅ | Browse, read, navigate filesystem |
| Job Assistant | ✅ | Resumes, tracker, cover letter gen |
| Study Assistant | ✅ | Summarize, study plans, flashcards |
| Research Agent | ✅ | Multi-step AI research + reports |
| Task Manager | ✅ | Full CRUD with priorities |
| Settings | ✅ | API keys, profile, configuration |
| Voice Input | 🔄 | UI ready, needs OpenAI key |
| Browser Agent | 🔄 | Install Playwright: `npm install playwright` |

## Directory Structure

```
prince-jarvis/
├── apps/web/              # Next.js 16 frontend + API
│   ├── app/               # Pages + API routes
│   ├── components/        # UI components
│   ├── lib/               # AI, DB, utilities
│   └── .env.local         # ← Add your API keys here
├── data/
│   ├── db/jarvis.db       # SQLite database (auto-created)
│   ├── uploads/           # File uploads
│   └── resumes/           # Resume storage
├── BLUEPRINT.md           # Full system architecture
└── start.sh               # Quick start script
```

## API Keys

| Key | Where | Cost |
|---|---|---|
| `ANTHROPIC_API_KEY` | console.anthropic.com | Required, free credits available |
| `OPENAI_API_KEY` | platform.openai.com | Optional, for voice |
| `SEARCH_API_KEY` | api.search.brave.com | Optional, for web search |

## Features in Detail

### Chat
- Full conversation history
- Streaming responses with live typing
- Tool use (read files, manage tasks, search memory)
- Markdown + code block rendering

### Job Assistant
- Store multiple resumes by category (IT, Warehouse, Tiling, etc.)
- Track all applications with status updates
- Generate tailored cover letters with AI

### Research Agent
- AI-powered multi-step research
- Structured markdown reports
- Export as .md file

### Study Assistant  
- Summarize documents and articles
- Generate study plans with timelines
- Create flashcards and quiz questions
- Deep concept explanations
# PrinceJarvis
# PrinceJarvis
