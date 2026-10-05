# AQENIX Health Companion AI — Architecture & Developer Guide

## System Overview & Design Principles

AQENIX Health is built with a strictly decoupled, modular architecture adhering to zero-breaking-change principles:

1. **Database as the Single Source of Truth**: UI never assumes mutations succeed without database confirmation.
2. **True Real-Time Reactivity**: Changes in PostgreSQL are broadcast via Supabase Realtime WebSocket channels to connected clients without manual page refresh.
3. **Resilient Network Handling**: Handles offline state, slow networks, automatic reconnection with exponential backoff, and full resynchronization upon reconnect.
4. **Defense-in-Depth Security**: Row Level Security (RLS) is enforced at the database layer; server functions enforce authenticated `userId` and input validation with Zod. Private API keys and service roles remain exclusively on the server.
5. **User-Friendly Error Masking**: Technical database syntax errors, 500 status codes, and stack traces are translated to reassuring messages (`formatUserError`), while full diagnostics are preserved in server logs.

---

## Architecture Layers & Directory Structure

```
├── public/                     # Static assets (favicons, robots.txt)
├── supabase/
│   └── migrations/             # Incremental, non-destructive PostgreSQL migrations
│       ├── 20261004000001_initial_schema.sql
│       ├── 20261004000002_add_vitals_medications_symptoms_notifications.sql
│       └── 20261004000003_performance_and_consistency.sql
├── src/
│   ├── components/             # Reusable UI presentation layer
│   │   ├── ui/                 # Accessible Radix UI / shadcn primitives (Buttons, Dialogs, etc.)
│   │   ├── AppShell.tsx        # Responsive navigation shell with live notifications & status
│   │   ├── ConnectionStatusBar.tsx  # Online/Offline/Reconnecting visual indicators
│   │   ├── Disclaimer.tsx      # Medical safety disclaimers
│   │   └── MarkdownAnswer.tsx  # Streaming Markdown formatter for AI answers
│   ├── hooks/                  # Client-side reactivity hooks
│   │   ├── useRealtimeUpdates.ts    # Reconnection manager, backoff, and live query invalidation
│   │   └── useVoiceInput.ts    # Browser Speech Recognition hook
│   ├── integrations/
│   │   └── supabase/           # Database clients & auth middleware
│   │       ├── client.ts       # Browser Supabase client (Anon key, RLS enforced)
│   │       ├── client.server.ts # Server Supabase client (Service role, server-only)
│   │       ├── auth-middleware.ts # TanStack Start request session authenticator
│   │       └── types.ts        # Database type definitions
│   ├── lib/                    # Business logic & server functions
│   │   ├── ai-gateway.server.ts     # Multi-provider AI (Gemini, OpenAI, Lovable) with timeouts
│   │   ├── health-check.server.ts   # System uptime & health endpoint (/health)
│   │   ├── format-error.ts     # User-friendly error sanitization
│   │   ├── vitals-meds.functions.ts # Vitals, medications, symptoms, and notifications RPCs
│   │   ├── doctors.functions.ts     # Doctors directory & appointments RPCs
│   │   ├── health.functions.ts      # Health profiles & AI conversations RPCs
│   │   ├── reports.functions.ts     # Medical reports & lab analysis RPCs
│   │   └── vault.functions.ts       # Health vault documents RPCs
│   ├── routes/                 # File-based TanStack Router & SSR Pages
│   │   ├── __root.tsx          # Root route with TanStack Query provider
│   │   ├── index.tsx           # Public landing page
│   │   ├── auth.tsx            # Sign in / Sign up page
│   │   ├── _authenticated/     # Authenticated layout route
│   │   │   ├── dashboard.tsx   # Health Home (Biometrics, Medications, Activity)
│   │   │   ├── chat.tsx        # AI Health Assistant conversation
│   │   │   ├── reports.tsx     # Lab Reports & Document extraction
│   │   │   ├── vault.tsx       # Health Vault document storage
│   │   │   ├── appointments.tsx# Consultation requests & tracking
│   │   │   ├── doctors.tsx     # Verified doctor directory
│   │   │   ├── timeline.tsx    # Health history timeline
│   │   │   └── profile.tsx     # Personal medical profile & emergency contacts
│   │   └── api/                # API endpoints
│   │       └── chat.ts         # Server-side AI chat completions endpoint
│   ├── server.ts               # SSR entry point with graceful shutdown & /health routing
│   └── client.tsx              # Hydration entry point
```

---

## Data Mutation & Real-Time Flow

```
[User Form Action]
       │
       ▼
[TanStack Start Server Function] (e.g. logVital, addMedication)
  ├── 1. Validates schema via Zod
  ├── 2. Authenticates session via requireSupabaseAuth (attaches userId)
  └── 3. Executes parameterized SQL query against PostgreSQL / Supabase
       │
       ▼
[PostgreSQL Database (Source of Truth)]
  ├── RLS policies verify row ownership
  ├── Indexes optimize insertion & query performance
  └── Database triggers change event on supabase_realtime publication
       │
       ▼
[Supabase Realtime WebSocket]
       │
       ▼
[useRealtimeUpdates Hook on Connected Clients]
  ├── Receives INSERT/UPDATE/DELETE payload
  ├── Invalidates related TanStack Query caches
  └── Triggers immediate UI update & toast notifications without page refresh
```

---

## Connection Resilience & Reconnection Protocol

1. **Browser Offline Detection**:
   - Monitors `window.addEventListener('offline')` and `navigator.onLine`.
   - Switches `ConnectionStatusBar` to offline notice.
   - Cleans up existing WebSocket channels to prevent memory leaks and duplicate connections.

2. **Reconnection with Controlled Exponential Backoff**:
   - If a channel disconnects or encounters `CHANNEL_ERROR` or `TIMED_OUT`, delays reconnection:
     $$\text{delay} = \min(1500 \times 1.5^{\text{attempts}-1}, 15000)\text{ ms}$$
   - Shows reconnecting indicator in the UI.

3. **Data Resynchronization**:
   - Upon `SUBSCRIBED` or returning `online`, runs `resyncAll()`.
   - Invalidates all cached datasets:
     `appointments`, `notifications`, `vitals`, `medications`, `symptoms`, `health-profile`, `reports`, `vault`, `timeline`.
   - Guarantees any changes made by doctors, other devices, or background tasks during disconnect are refreshed instantly.

---

## Health Monitoring & Graceful Server Operation

- Endpoint: `GET /health` or `GET /api/health`
- Response:
  ```json
  {
    "status": "healthy",
    "timestamp": "2026-10-04T05:41:05.123Z",
    "uptime_seconds": 1284,
    "environment": "production",
    "services": {
      "server": "operational",
      "database": "connected",
      "realtime": "enabled",
      "ai_gateway": "ready"
    },
    "version": "1.0.0"
  }
  ```
- Graceful shutdown handles `SIGTERM` and `SIGINT` cleanly.
