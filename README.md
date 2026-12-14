# PulseWatch — API & Endpoint Uptime Monitor

PulseWatch is a mini observability tool that watches your APIs and web endpoints around the clock. Create a monitor for any URL, and PulseWatch probes it on a schedule (every 30s, 60s, or 5m), classifies each result as **UP**, **DEGRADED**, or **DOWN**, records every check, and opens/resolves incidents automatically when a service goes down and recovers. A React dashboard shows live status counts, 24h uptime, per-monitor latency charts (24h / 7d), check logs, and incident history.

> **Quick start with the demo account:** run the seed (see [Setup & Usage](#6-setup--usage)), then use the one-click **"Try Demo Account"** button on the login page — or log in with `demo@pulsewatch.dev` / `demo1234`. The seed creates four monitors against the built-in mock endpoints (healthy, slow, down, flaky) with 24h of backfilled history, so the dashboard has real data on first login.

## Screenshots & demo

![PulseWatch demo dashboard](docs/screenshots/02-dashboard.png)

Real screenshots of the seeded demo account and a ~90-second walkthrough of the main flows:

- [Watch the demo video (MP4, ~1.7 MB)](docs/demo/pulsewatch-demo.mp4)
- [Browse the screenshot gallery (login, dashboard, monitor detail, incidents, forms)](docs/README.md)

---

## Table of Contents

## Table of Contents

1. [Overview](#1-overview)
2. [Features](#2-features)
3. [Tech Stack](#3-tech-stack)
4. [Architecture](#4-architecture)
5. [Folder Structure](#5-folder-structure)
6. [Setup & Usage](#6-setup--usage)
7. [API Reference](#7-api-reference)
8. [Testing](#8-testing)
9. [Known Limitations & Code0 Usage](#9-known-limitations--code0-usage)

---

## 1. Overview

`Production-grade API and endpoint uptime monitor` — PulseWatch answers three questions for every URL you care about: *Is it up? Is it slow? When did it break, and for how long?*

**What it does**

- **Register / log in** (JWT auth, bcrypt password hashing) and optionally jump straight in as a seeded demo user.
- **Create monitors** for any `http://` / `https://` URL with method (GET/HEAD/POST), expected status, timeout, latency threshold, check interval, and failure threshold — every monitor is private to its owner.
- **Probes on a schedule**: a background worker (`tick()` every 5s by default) finds due, unpaused monitors and probes them with a bounded pool (10 concurrent). You can also trigger an immediate probe with *Check now*.
- **Classifies every probe**: `UP` (expected status, fast enough), `DEGRADED` (expected status but slower than `latencyThresholdMs`), or `DOWN` (network error, timeout, or status mismatch). Below `failureThreshold` consecutive failures the status doesn't flip yet; at the threshold the monitor goes `DOWN` and exactly one `OPEN` incident is created. The next `UP`/`DEGRADED` probe resets the failure streak and auto-resolves the incident with its duration.
- **Visualises** health: dashboard KPI cards (total / up / degraded / down / active incidents), overall 24h uptime %, searchable/filterable monitor table, Recharts latency time-series per monitor (bucketed averages + max), raw check logs, and an incidents page with OPEN/RESOLVED filters.
- **Self-tests its probes** with built-in mock endpoints (`/api/mock/healthy|slow|down|flaky`) so the whole UP → DEGRADED → DOWN story can be demoed offline.

**Who it's for:** developers and small teams who want a self-hosted, dependency-light uptime checker with an API, rather than a heavyweight monitoring platform. It runs locally with Docker Compose or plain Node + MongoDB.

> **Note on this document's structure:** this README uses a conventional nine-section layout. The project's master build prompt Section 7 could not be located when this README was written, so the exact headings of that document are not reproduced here; every factual claim below (routes, env vars, defaults, commands, limitations) is taken from the code in this repository.

---

## 2. Features

**Auth & accounts**

- Register / login with email + password (bcryptjs hashing, salt rounds configurable); duplicate email → `409`.
- Bearer JWT sessions (`JWT_EXPIRES_IN`, default `24h`); `GET /api/auth/me` restores the profile; any `401` clears the stored token client-side and bounces to Login.
- One-click **demo login** (`POST /api/auth/demo`) that only ever signs into the seeded demo account — it cannot mint sessions for arbitrary users.

**Monitors**

- Full owner-scoped CRUD: create, list (status filter, name/URL search, pagination), read, update, delete — another user's monitor returns `404`, never data.
- Pause / resume (resuming re-schedules an immediate check) and **Check now** for an on-demand probe.
- Sane defaults with validation: `method GET`, `expectedStatus 200`, `timeoutMs 5000` (500–15000), `latencyThresholdMs 1000`, `intervalSec 60` (30 | 60 | 300), `failureThreshold 2` (1–10).

**Probing, state machine & incidents**

- Real HTTP probes via axios with an `AbortController` timeout honouring `timeoutMs`, up to 5 redirects, `User-Agent: PulseWatch/1.0`.
- Classification `UP` / `DEGRADED` / `DOWN` as described in [Overview](#1-overview); every probe writes a `CheckLog` (`status`, `httpStatus`, `responseTimeMs`, `errorMessage`, `checkedAt`) and advances `nextCheckAt` by `intervalSec`.
- Incidents: opened once per outage (repeats while `OPEN` only bump `failedChecksCount`), auto-resolved on recovery with `resolvedAt` + `durationSec`, with a human-readable `rootCause` (e.g. *"Expected HTTP 200, got 503"* or the timeout/DNS error).
- **Scheduler guarantees:** ticks never overlap (a run-lock skips a tick while the previous one runs), at most 10 probes in flight, at most 200 due monitors per tick, oldest-due first. The scheduler **never auto-starts under `NODE_ENV=test`** (tests drive `tick()`/`probeMonitor()` directly, keeping the suite deterministic).

**Security**

- SSRF guard on every monitor create/update and before every probe: only `http:`/`https:`, no embedded credentials, and the hostname is resolved with **every** returned address checked — loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`, incl. cloud metadata), RFC1918 (`10/8`, `172.16/12`, `192.168/16`), CGNAT, `0.0.0.0/8`, multicast/reserved and IPv4-mapped IPv6 are blocked. A blocked URL fails validation, or (at probe time) is recorded as a `DOWN` check with the reason — it never crashes the tick.
- Zod validation on every body/query/params schema; uniform error envelope `{ success: false, error: { code, message, details } }`; `helmet`, CORS, 1MB JSON limit; 5xx details hidden in production; all queries scoped by `userId`.

**Analytics & UI**

- Dashboard summary KPI counts + overall 24h uptime ((UP+DEGRADED)/total checks); per-monitor 24h/7d uptime %, status counts, and bucketed latency series (15-min buckets for 24h, hourly for 7d) feeding Recharts.
- React SPA with protected routes: Login (incl. demo button), Register, Dashboard (KPI cards, search/filter, monitor table with actions), Monitor detail (latency chart, 24h/7d toggle, logs, incident history), Incidents (OPEN/RESOLVED filter); MonitorForm modal with inline field errors; skeletons and empty states.
- **Mock targets** built in for demos/tests: `/api/mock/healthy` (200 fast), `/slow` (200 after 1500ms), `/down` (503), `/flaky` (random 200/500).

**Ops**

- Idempotent seeder (`npm run seed`): safe to re-run — one demo user, four mock monitors, 24h backfilled history, one OPEN incident (down monitor) and one resolved historical incident (flaky monitor).
- `docker-compose.yml` (MongoDB 7 + API + client), Zod-validated env config at boot, pino logging, graceful `SIGTERM`/`SIGINT` shutdown.
- Automated tests: Jest + supertest + mongodb-memory-server (backend), Vitest + Testing Library (frontend) — see [Testing](#8-testing).

---

## 3. Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js (ES modules), Express 4, Mongoose 8 / MongoDB 7 |
| Validation & security | Zod 3, helmet, cors, bcryptjs, jsonwebtoken |
| Probing & scheduling | axios (AbortController timeouts), in-process interval worker with concurrency cap + overlap lock |
| Logging / config | pino (+ pino-pretty in development), dotenv, Zod env schema, `node --watch` dev server |
| Frontend | React 18, Vite 5, react-router-dom 6, Tailwind CSS 3, Recharts 2, lucide-react, axios |
| Tests | Jest 29 + supertest + mongodb-memory-server (server, `--runInBand`, coverage over `src/**` excl. entrypoint/scripts); Vitest 1 + Testing Library + jsdom (client) |
| Infra | Docker Compose (mongo:7 healthcheck-gated API, Vite client on :5173) |

Monorepo layout: npm workspaces (`server`, `client`) with root convenience scripts (`dev`, `test`, `start:server`, `start:client`).

---

## 4. Architecture

```mermaid
flowchart LR
    subgraph Client["React SPA (client, :5173)"]
        UI["Pages: Login · Register<br/>Dashboard · MonitorDetail · Incidents"]
        API["api/ axios modules<br/>Bearer JWT interceptor"]
        UI --> API
    end

    subgraph Server["Express API (server, :4000)"]
        MW["helmet · cors · JSON · pino logging"]
        R["Routers<br/>auth · monitors · incidents<br/>health · mock"]
        SVC["Services<br/>auth · monitor · probe<br/>incident · analytics"]
        SCH["Scheduler worker<br/>tick every 5s · ≤10 concurrent<br/>overlap lock"]
        MW --> R --> SVC
        SCH --> SVC
    end

    subgraph Data["MongoDB"]
        COL[("User · Monitor<br/>CheckLog (TTL 7d) · Incident")]
    end

    SVC --> COL
    SVC -->|HTTP probe| EXT["Monitored URLs<br/>incl. /api/mock/* targets"]
    SEED["seed.js (idempotent)"] -->|demo user + 4 monitors<br/>24h backfilled logs| COL
    API -->|REST /api/*| MW
```

**How a check flows:** the scheduler's `tick()` queries `{ isPaused: false, nextCheckAt: ≤ now }` (indexed, oldest first, max 200), then `probeMonitor()` runs the SSRF guard, performs the HTTP probe, classifies UP/DEGRADED/DOWN, writes a `CheckLog`, updates `consecutiveFailures` / `currentStatus` / `nextCheckAt`, and opens or resolves incidents via the incident service. Controllers stay thin — all business logic lives in `server/src/services/`. `src/app.js` builds the Express app without binding a port (so supertest can import it); `src/index.js` is the only entrypoint that listens, connects the DB, and starts the scheduler (never under `NODE_ENV=test`).

**Key indexes:** `CheckLog {monitorId: 1, checkedAt: -1}` plus a TTL index `{checkedAt: 1}` expiring logs after 7 days (604800s); `Monitor.userId`, `Monitor.nextCheckAt`, compound `{userId, currentStatus}` and `{nextCheckAt, currentStatus}`; `Incident.monitorId` / `userId`; `User.email` unique.

---

## 5. Folder Structure

```text
pulsewatch/
├── docker-compose.yml          # mongo:7 + api (:4000) + client (:5173)
├── .env.example                # every environment variable, documented
├── package.json                # npm-workspaces root (dev / test scripts)
├── server/
│   ├── src/
│   │   ├── index.js            # entrypoint: env, DB connect, listen, scheduler, graceful shutdown
│   │   ├── app.js              # createApp() — side-effect-free app (helmet/cors/routes/errors)
│   │   ├── config/             # env.js (Zod schema) · envFile.js (.env loader) · db.js · logger.js
│   │   ├── models/             # User · Monitor · CheckLog (TTL) · Incident
│   │   ├── routes/             # auth · monitor · incident · health · mock
│   │   ├── controllers/        # thin handlers delegating to services
│   │   ├── services/           # auth · monitor · probe (state machine) · incident · analytics
│   │   ├── middlewares/        # auth (Bearer JWT) · validate (Zod) · error (envelope)
│   │   ├── workers/            # scheduler.js — tick(), overlap lock, ≤10 concurrency
│   │   ├── utils/              # AppError · ssrfGuard · validators (Zod schemas)
│   │   └── scripts/            # seed.js — idempotent demo data
│   └── tests/
│       ├── unit/               # ssrfGuard · probe classify · scheduler
│       └── integration/        # auth API · monitors API · probe state machine · incidents · seed
└── client/
    ├── vite.config.js          # dev server :5173, /api proxy to VITE_API_URL
    ├── tailwind.config.js
    └── src/
        ├── main.jsx · App.jsx  # router, protected routes, layout
        ├── api/                # client.js (interceptors) · auth · monitors · incidents
        ├── context/            # AuthContext.jsx
        ├── pages/              # Login · Register · Dashboard · MonitorDetail · Incidents
        ├── components/         # charts/LatencyChart · modals/MonitorForm · ui/* (StatusBadge, …)
        └── tests/              # Login · Register · MonitorForm · StatusBadge · Dashboard · AuthContext
```

---

## 6. Setup & Usage

**Prerequisites:** Node.js 18+ and npm. For local (non-Docker) runs you also need a reachable MongoDB. Docker is optional.

### Option A — Docker Compose (recommended)

```bash
cp .env.example .env          # then set a strong JWT_SECRET (min 16 characters)
docker compose up --build     # mongo (:27017) → api (:4000) → client (:5173)
```

Open <http://localhost:5173>. Seed the demo data once the API is up:

```bash
docker compose exec api npm run seed
```

Then log in with the one-click demo button, or `demo@pulsewatch.dev` / `demo1234`.

> ⚠️ The seeded monitors point at `http://localhost:4000/api/mock/*`. For the live scheduler to probe them, the API container needs `ALLOW_PRIVATE_URLS=true` (set it in `.env` **for local demo only** — it disables SSRF protection). Seed history is backfilled directly, so the dashboard looks alive even before the first live probe.

### Option B — Local development

```bash
# 1. MongoDB: either `docker compose up -d mongo`, or your own mongod.
cp .env.example .env          # set JWT_SECRET (≥16 chars); MONGODB_URI defaults to mongodb://localhost:27017/pulsewatch
                               # set ALLOW_PRIVATE_URLS=true for the local demo (see warning above)

npm install                   # root install: server + client workspaces
npm run seed                  # alias: cd server && npm run seed  (idempotent demo data)
npm run dev                   # concurrently: API (node --watch, :4000) + client (Vite, :5173)
```

Day-to-day commands:

| Where | Command | What it does |
|---|---|---|
| Root | `npm run dev` | API + client together (concurrently) |
| Root | `npm test` | both workspaces' suites |
| Server | `npm run dev` / `npm start` | `node --watch src/index.js` / `node src/index.js` |
| Server | `npm run seed` | idempotent demo seed |
| Server | `npm test` | Jest + coverage (`--runInBand`; scheduler never auto-starts in tests) |
| Client | `npm run dev` / `npm run build` | Vite dev server (:5173, `/api` proxied) / production build |
| Client | `npm test` | Vitest component tests |

### Environment variables

| Variable | Required | Default / example | Notes |
|---|---|---|---|
| `NODE_ENV` | no | `development` | `development` \| `production` \| `test`; scheduler disabled in `test` |
| `PORT` | no | `4000` | API port |
| `MONGODB_URI` | **yes** | `mongodb://localhost:27017/pulsewatch` | URL-validated at boot |
| `JWT_SECRET` | **yes** | — (min 16 chars) | signing secret; use a long random string |
| `JWT_EXPIRES_IN` | no | `24h` | token lifetime |
| `BCRYPT_SALT_ROUNDS` | no | `12` | 4–16 |
| `ALLOW_PRIVATE_URLS` | no | `true` in `.env.example` demo; `false` in Compose default | **Demo only:** bypasses SSRF checks so localhost mock targets probe live. Never enable in production |
| `LOG_LEVEL` | no | `info` | pino level |
| `VITE_API_URL` | client: no | `http://localhost:4000` | API base URL + Vite proxy target |
| `FRONTEND_ORIGIN` | no | reflects any origin | CORS origin override when set |
| `SCHEDULER_TICK_MS` | no | `5000` | scheduler poll interval |

Invalid env fails fast at boot with a Zod error listing every offending variable.

**Where env files load from:** the repo-root `.env` is canonical (`cp .env.example .env`, set `JWT_SECRET` to at least 16 characters, `ALLOW_PRIVATE_URLS=true` only for the localhost demo). The server resolves it from the repo root regardless of working directory, so `npm run dev`, `npm run seed`, `cd server && npm run dev`, and `npm run start:server` all pick up the same root `.env`. Precedence: real process env > root `.env` > `server/.env` (backwards-compat fallback, loaded second without overriding). Loading is skipped under `NODE_ENV=test`, where the Jest harness is authoritative.

---

## 7. API Reference

Base URL: `http://localhost:4000`. All `/api/monitors/*` and `/api/incidents` routes require `Authorization: Bearer <JWT>`. The mock and health routes are public.

| Method & path | Auth | Description |
|---|---|---|
| `POST /api/auth/register` | — | Register `{name, email, password}` → `201 {user, token}`; duplicate email → `409` |
| `POST /api/auth/login` | — | Login `{email, password}` → `{user, token}`; bad credentials → `401` |
| `POST /api/auth/demo` | — | One-click demo login (seeded account only) → `{user, token, demo: true}` |
| `GET /api/auth/me` | ✔ | Current profile `{user}` |
| `GET /api/monitors/summary` | ✔ | Dashboard KPIs: total/up/degraded/down/pending, `uptime24hPct`, `activeIncidents` |
| `POST /api/monitors` | ✔ | Create monitor → `201 {monitor}` (defaults: GET, 200, 5000ms, 1000ms, 60s, threshold 2) |
| `GET /api/monitors?status=&search=&page=&limit=` | ✔ | Owner's monitors, paginated `{items, total, page, limit, totalPages}` |
| `GET /api/monitors/:id` | ✔ | One monitor (404 if not yours) |
| `PUT /api/monitors/:id` | ✔ | Partial update; URL changes re-run the SSRF guard and re-schedule |
| `DELETE /api/monitors/:id` | ✔ | Delete monitor → `{deleted: true}` |
| `POST /api/monitors/:id/pause` | ✔ | Pause probing (`isPaused: true`) |
| `POST /api/monitors/:id/resume` | ✔ | Resume; `nextCheckAt` reset to now |
| `POST /api/monitors/:id/check-now` | ✔ | Probe immediately → `{status, probe, monitor}` |
| `GET /api/monitors/:id/logs?page=&limit=` | ✔ | Paginated check history, newest first |
| `GET /api/monitors/:id/analytics?range=24h\|7d` | ✔ | Uptime %, status counts, bucketed latency `series`, recent logs, incidents |
| `GET /api/incidents?status=&monitorId=&page=&limit=` | ✔ | Owner's incidents (monitor name/URL populated), paginated |
| `GET /api/health` | — | `{success: true, status: "ok", timestamp}` |
| `GET /api/mock/healthy` | — | `200` fast — demo UP target |
| `GET /api/mock/slow` | — | `200` after 1500ms — demo DEGRADED target |
| `GET /api/mock/down` | — | `503` — demo DOWN target |
| `GET /api/mock/flaky` | — | Random `200`/`500` — demo flapping target |

**Responses:** success is `{ success: true, data: … }`; errors are always `{ success: false, error: { code, message, details? } }`. Codes: `400 VALIDATION_ERROR` (Zod params/body/query and Mongoose model validation — including SSRF-blocked monitor URLs, with a `url` detail — always with per-field `details`), `400 INVALID_ID` (only for Mongoose cast errors on raw ids), `401 UNAUTHORIZED` (bad/expired/missing token), `403 FORBIDDEN` (CORS origin denied), `404 NOT_FOUND`, `409 DUPLICATE_KEY` (e.g. duplicate email), `429 TOO_MANY_REQUESTS` (auth rate limit, outside tests), `500 INTERNAL_ERROR` (message hidden in production).

**Typical flow:** `POST /api/auth/login` → create monitors pointing at `/api/mock/*` → `POST /api/monitors/:id/check-now` → poll `GET /api/monitors/:id/analytics?range=24h` and `GET /api/incidents?status=OPEN`.

---

## 8. Testing

All tests pass. Run everything from the root, or per workspace:

```bash
npm test                  # server (Jest) + client (Vitest)
cd server && npm test     # Jest --coverage --runInBand (mongodb-memory-server + supertest)
cd client && npm test     # Vitest (Testing Library + jsdom; API mocked, no network)
```

**Server** (`server/tests/`): the harness boots an in-memory MongoDB, builds the app via `createApp()`, and clears the DB before each spec. *Unit:* `ssrfGuard` (scheme/credential/loopback/link-local/RFC1918/mapped-IPv6 blocks, public-host allow, private-bypass flag), probe `classify`, scheduler (never arms in test env; concurrent `tick()` returns `null`; only due unpaused monitors probed). *Integration:* auth API (register/duplicate-409/Zod-400/wrong-password-401/`/me`), monitors API (defaults, bad enum/timeout → 400, SSRF URL → 400, cross-user 404, pause/resume, bad ObjectId → 400), the **probe state machine end-to-end** against the mock endpoints (UP on healthy, DEGRADED on slow, failure-threshold → DOWN + exactly one OPEN incident, recovery resolves it and resets the streak, CheckLogs + `nextCheckAt` advancement), incidents API, mock endpoint shapes, and seed idempotency (twice → one demo user, four monitors).

**Client** (`client/src/tests/`): Login (valid submit stores token; 401 shows inline error; empty fields block submit), Register (mismatch/short-password errors), MonitorForm (defaults, submit payload, server 400 surfaced as field error), StatusBadge, Dashboard (KPI cards + empty state), AuthContext flow.

*Timing note:* `/api/mock/slow` waits 1500ms by design, so tests assert `responseTimeMs > latencyThresholdMs` rather than exact durations — no wall-clock flakiness. The first server run downloads a MongoDB binary for `mongodb-memory-server` (~100MB) and needs network access.

---

## 9. Known Limitations & Code0 Usage

### Known limitations

- **Single-instance scheduler.** Probing runs in-process (`setInterval`, default 5s tick, ≤10 concurrent probes, ≤200 due monitors per tick) with an overlap lock — but there is no distributed lock or queue, so running multiple API replicas would double-probe. Fine for single-host/demo use; scale-out needs an external scheduler/queue.
- **SSRF guard is check-time, not connect-time.** Hostnames are resolved and every address validated at monitor create/update and immediately before each probe, but the IP is not pinned to the connection (DNS-rebinding/TOCTOU remains possible), and redirect targets (up to 5) are not re-validated after the initial check. `ALLOW_PRIVATE_URLS=true` — required for the localhost demo mocks — disables the guard entirely and must never be set in production.
- **7-day data horizon.** `CheckLog`s expire via a MongoDB TTL index after 7 days, so uptime/latency analytics can never look back further than a week, however the UI is queried.
- **No alert delivery.** Incidents are recorded and shown in-app only — no email, Slack, or webhook notifications, and no retry/escalation policy.
- **Auth hardening gaps.** JWTs are stored in `localStorage` with a 24h lifetime and no refresh-token rotation or server-side revocation (logout is client-side). Auth endpoints *are* rate limited (20 req/15 min/IP, skipped under `NODE_ENV=test`) and CORS reflects only allowlisted origins (production without `FRONTEND_ORIGIN` denies cross-origin silently), but there is no per-account lockout, CAPTCHA, or email verification.
- **Delete is permanent and cascading.** Deleting a monitor also deletes its `CheckLog`s and `Incident`s (including any OPEN incident's history), so `activeIncidents` stays accurate — but that monitor's outage history is gone. There is no soft-delete/archive.
- **No live polling in the UI.** The dashboard/analytics load on navigation and actions — there is no websocket/SSE push or interval refresh, so newly recorded checks appear after a reload.
- **SQLite of scope:** probes follow redirects (≤5) and classify on the final status; there is no response-body assertion, DNS/tcp/ICMP checks, or multi-region probing.

### Built with Code0 — five factual tasks

PulseWatch Phases 1–4 were built as approved Code0 work items; Phase 5 (this README) was likewise planned and approved as a Code0 work item (plan: `~/.code0/plans/phase5-readme.md`). Five specific tasks from that history, each landed in this codebase:

1. **Phase 1 — “Create root package.json, .env.example, docker-compose.yml”** — produced the npm-workspaces root (`dev`/`test`/`start:*` scripts), the documented env template, and the `mongo:7` + API + client Compose stack with a healthcheck-gated API.
2. **Phase 2 — “Utilities: AppError, SSRF guard, logger”** — produced `server/src/utils/ssrfGuard.js` (protocol/credential checks, full DNS resolution with every returned IP range-checked), the operational-error type behind the uniform error envelope, and the pino logger wrapper.
3. **Phase 2 — “Probe service + non-overlapping scheduler”** — produced `probe.service.js` (timeout-honouring probes, UP/DEGRADED/DOWN classification, failure-threshold state machine, CheckLog + incident side-effects) and `scheduler.js` with the run-lock, 10-way concurrency cap, and the no-auto-start-under-`NODE_ENV=test` guarantee that keeps tests deterministic.
4. **Phase 4 — “Backend integration specs: auth, monitors, probe state machine, incidents, mock, seed”** — produced the supertest/mongodb-memory-server suites that prove the state machine end-to-end against `/api/mock/*` (threshold → DOWN + single OPEN incident → recovery auto-resolves), plus auth/monitor/incident/seed coverage.
5. **Phase 4 — “Build Phase 3 frontend UI”** — after recon found only the Phase 1 client scaffold, Code0 built the full React app inside Phase 4 per the recorded user decision: axios layer with 401 handling, `AuthContext`, Login/Register/Dashboard/MonitorDetail/Incidents pages, `MonitorForm` and `StatusBadge` components, and Recharts latency charts — the UI the component tests in §8 exercise.
