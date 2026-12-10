# ConfNet

**Conference networking for attendees:** find people who share your interests, chat with them
privately or in one shared room, and organize evening meetups and session discussions.

It's a full-stack TypeScript app (React + Express + Prisma/SQLite). It runs locally with one
command and no external services, and it deploys to Vercel as a single project.

- [Features](#features)
- [Quick start](#quick-start)
- [Deploying to Vercel](#deploying-to-vercel)
- [How it works](#how-it-works)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Security](#security)

---

## Features

| | |
| --- | --- |
| **Attendees & profiles** | Sign-up with affiliation, bio and expertise tags. Editable profile and avatar color. Directory with search, tag filters, "shares my tags" and "online only" |
| **Private messages** | Live 1-on-1 chat with conversation list, unread badges, typing indicator and read receipts. Start a chat by searching a name or tag |
| **General chat** | One room for everyone: sender tags, typing indicators, online count, full history with "load earlier" |
| **Community posts** | *Meetups* (time, place, capacity, one-click RSVP, who's going) and *Session discussions* (session title, tags), with live comments, filters and search |

Everything updates live: over Socket.IO when the server runs as a normal process, and over HTTP
polling on Vercel. The UI is identical in both modes.

---

## Quick start

Requires **Node.js 20.19+** and npm 10+.

```bash
npm run setup   # creates server/.env with a random JWT secret, installs, migrates, seeds
npm run dev     # API on http://localhost:4000 + web app on http://localhost:5173
```

Open **http://localhost:5173** and click **Use it** next to the demo account, or sign in manually:

| Email | Password |
| --- | --- |
| `demo@conf.app` | `password123` |

Five more seeded attendees use the same password: `maya.chen@`, `lukas.weber@`, `priya.raman@`,
`tomas.alvarez@` and `amara.okafor@conf.app`. To watch the real-time features, sign in as a second
attendee in a private window.

### Scripts

Run them from the repository root.

| Command | What it does |
| --- | --- |
| `npm run setup` | First-time setup: `server/.env`, install, migrate, seed |
| `npm run dev` | Backend (tsx watch) and frontend (Vite) together; applies pending migrations first |
| `npm run build` | Builds `server/dist` and `client/dist` |
| `npm start` | Production server on :4000 that serves the API, Socket.IO and the built client |
| `npm run typecheck` | Type-checks the server, the Vercel function and the client |
| `npm run db:migrate` | Applies Prisma migrations (`prisma migrate deploy`) |
| `npm run db:seed` | Seeds demo data if the database is empty |
| `npm run db:reset` | Wipes all data and re-seeds |
| `npm run db:embed` | Re-embeds migrations for serverless schema setup. `build` runs it too |

The server also seeds an empty database on startup. Set `AUTO_SEED=false` to turn that off.

### Changing the database schema

```bash
cd server
npx prisma migrate dev --name describe_the_change   # writes prisma/migrations/<timestamp>_…/migration.sql
npm run db:embed                                    # so Vercel / Turso pick it up on next cold start
```

---

## Deploying to Vercel

One Vercel project runs everything. The React app is served as static files, and the Express API
runs as a serverless function. The repository already contains the setup:

- `vercel.json` builds the client, deploys `api/index.ts` as a function, and rewrites `/api/*` to
  that function **before** the SPA fallback to `index.html`.
- `api/index.ts` wraps the same Express app that runs locally.

### Option A: persistent database (recommended)

Use [Turso](https://turso.tech) (hosted SQLite, free tier). The schema stays exactly as it is.

1. **Create the database** with the [Turso CLI](https://docs.turso.tech/cli/introduction):
   ```bash
   turso db create confnet
   turso db show confnet --url        # libsql://confnet-<org>.turso.io
   turso db tokens create confnet     # auth token
   ```
2. **Add environment variables** in Vercel (Project → Settings → Environment Variables, all environments):

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `libsql://confnet-<org>.turso.io` |
   | `DATABASE_AUTH_TOKEN` | the token from step 1 |
   | `JWT_SECRET` | a long random string, e.g. the output of `openssl rand -hex 48` |

   Do **not** set `VITE_API_URL`. The app calls its own `/api`.
3. **Redeploy** (Deployments → ⋯ → Redeploy, or push a commit). The first request creates the tables
   and seeds the demo account.

Check it: `https://<your-app>.vercel.app/api/health` should return `{"ok":true,"realtime":"polling"}`.

### Option B: zero-config demo

Deploy with no environment variables at all. Each function instance then keeps its own SQLite file
in `/tmp`. The file is created, migrated and seeded on the instance's first request. This is fine
for showing the app around, with caveats:

- Data disappears when an instance is recycled, and instances running at the same time don't see
  each other's messages or posts.
- Sessions still work everywhere. Tokens are signed with a built-in fallback secret, and a user who
  registered on one instance is recreated from their signed token on another. Because that secret
  is public, tokens can be forged in this mode. Set `JWT_SECRET` (and ideally Option A) for anything
  beyond a demo.

### Option C: API somewhere else

You can host the API elsewhere (Render, Railway, Fly.io) and only the frontend on Vercel.

1. Build and start the API: `npm ci && npm run build -w server`, then `npm start`.
2. Set these variables on the API host:
   - `NODE_ENV=production`
   - `JWT_SECRET`
   - `CLIENT_ORIGIN=https://<frontend>`
   - `TRUST_PROXY=1`
3. Set `VITE_API_URL=https://<api-host>` on the Vercel project.

The client then uses Socket.IO for realtime.

---

## How it works

### Architecture

```
                    ┌──────────── local / npm start ───────────┐   ┌───────────── Vercel ─────────────┐
 Browser ── /api ──▶│ Express ── Prisma ── SQLite (dev.db)     │   │ api/index.ts → Express (function) │
         ◀─ WS ─────│ Socket.IO (push)                         │   │   Prisma ── Turso  or  /tmp file  │
                    └──────────────────────────────────────────┘   │ GET /api/realtime/poll (pull)    │
                                                                   └───────────────────────────────────┘
```

The same Express app (`server/src/app.ts`) runs in both places. `server/src/index.ts` adds
`listen()` and Socket.IO, and `server/src/serverless.ts` exports it as a request handler.

### Authentication

- **Login and register** return a signed JWT valid for 7 days. Its claims are the user id, email,
  name and affiliation.
- **The client** stores the token in `localStorage` before navigating anywhere. Every API request
  reads it fresh and sends `Authorization: Bearer <token>`.
- **The server** also sets an HTTP-only cookie as a same-origin fallback. The Bearer header always
  takes precedence, so a stale cookie from an older deployment can't override a valid token.
- **Signing out only happens on an explicit 401 from `/api/auth/me`.**
  - Server errors, network failures and timeouts never end a session.
  - A 401 from any other request first triggers a `/api/auth/me` check.
  - If you are sent to the login screen unexpectedly, it shows the reason and HTTP status.
- **The JWT secret** is `JWT_SECRET`. Without it, a random secret is generated once and stored in a
  shared database. On the `/tmp` demo it falls back to the built-in secret, the only value every
  instance agrees on.

### Database startup

There is no migration step to run on Vercel.

- Every `/api` request waits on one shared start-up promise per process. That promise:
  1. sets `PRAGMA busy_timeout = 5000`;
  2. applies the embedded migrations (`server/src/db/migrations.generated.ts`);
  3. resolves the secrets;
  4. seeds an empty database.
- Parallel requests on a cold instance all wait for the same run instead of racing it. If it fails,
  the request gets a retryable `503`, and the next request tries again.
- Seed data uses fixed ids (`seed-demo`, `seed-maya`, …), so the demo account has the same id in
  every database.
- Databases managed by `prisma migrate deploy` (local `dev.db`, `npm start`) are never touched by
  this mechanism, so the two can't conflict.

### Realtime

| | Socket.IO mode | Polling mode |
| --- | --- | --- |
| Used by | `npm run dev`, `npm start` | Vercel builds (`VERCEL=1` at build time) |
| Delivery | Server pushes to user rooms | Events are written to a `RealtimeEvent` table; the client calls `GET /api/realtime/poll` every 2.5 s (15 s in a background tab, immediately after sending) |
| Sending | Socket events with acknowledgements | Plain REST (`POST /api/general`, `POST /api/dm/with/:id`, `POST /api/realtime/typing`) |
| Presence | Connected sockets | `User.lastSeenAt` within the last 45 s |

On Vercel builds the Socket.IO client is never loaded. Polling cursors carry the id of the database
that issued them, so a poll that lands on another instance starts clean: no missed backlog flood
and no duplicates. Old events are pruned after 10 minutes.

---

## Configuration

Server variables live in `server/.env` (see `server/.env.example`) or in the Vercel dashboard.

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` locally; `/tmp/confnet.db` on Vercel | SQLite file (relative to `server/prisma/`) or `libsql://…` for Turso |
| `DATABASE_AUTH_TOKEN` | – | Turso auth token (`TURSO_AUTH_TOKEN` also works) |
| `JWT_SECRET` | generated by `npm run setup` | Token signing secret, at least 16 characters. See [Authentication](#authentication) for the fallback |
| `PORT` | `4000` | HTTP port for `npm run dev` / `npm start` |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origins, comma-separated. Only needed when the frontend is on another domain |
| `REALTIME_MODE` | `socket`; `polling` on Vercel | Realtime transport the server offers |
| `AUTO_SEED` | `true` | Seed demo data into an empty database |
| `COOKIE_SECURE` | `true` in production and on Vercel | `Secure` flag on the fallback cookie |
| `TRUST_PROXY` | `loopback`; `1` on Vercel | Proxy hops trusted for client IPs (login rate limiting) |

Client variables are set at build time (see `client/.env.example`):

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | empty (same origin) | Only for Option C, when the API is on another domain |
| `VITE_REALTIME_MODE` | `polling` on Vercel, otherwise `auto` | `auto` asks `/api/health`; `socket` or `polling` forces one |

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Sign-in on Vercel fails with **405** | `/api` requests reach the static site instead of the function. Make sure the deployed `vercel.json` has the `/api/(.*)` rewrite before the `index.html` one, and redeploy |
| **503** "server is starting up or the database is unreachable" | Database initialisation failed. Check the function logs (Vercel → Deployments → Logs) and the `DATABASE_URL` / `DATABASE_AUTH_TOKEN` values |
| Data disappears or differs between page loads on Vercel | You're on the `/tmp` demo database (Option B). Add Turso (Option A) |
| Login screen says **"Your session ended … (HTTP 401)"** | The token expired (7 days) or `JWT_SECRET` changed. Sign in again |
| **P3009** "migration … failed" on `npm run dev` | A migration was interrupted. If its changes are in fact present, run `cd server && npx prisma migrate resolve --applied <name>`. To start fresh, delete `server/prisma/dev.db` and run `npm run db:migrate` |
| **EPERM** … `query_engine-windows.dll.node` | Windows only: a running dev server locks Prisma's engine. Stop `npm run dev`, then run `npm install` or `npm run build` again |

---

## API reference

All routes except `/api/health` and `/api/auth/{register,login,logout}` require a session:
`Authorization: Bearer <token>`, or the session cookie.

| Method & path | Description |
| --- | --- |
| `GET /api/health` | `{ ok, realtime: "socket" \| "polling" }` |
| `POST /api/auth/register` · `POST /api/auth/login` | Returns `{ user, token }` (rate-limited) |
| `POST /api/auth/logout` · `GET /api/auth/me` | Clear the cookie / current user |
| `GET /api/users?q=&tag=` · `GET /api/users/tags` | Directory (tags match any) / tags in use with counts |
| `GET /api/users/:id` · `PATCH /api/users/me` | View a profile / update your own |
| `GET /api/dm/conversations` · `GET /api/dm/unread-count` | Conversations with previews and unread counts |
| `GET /api/dm/with/:userId?before=` · `POST /api/dm/with/:userId` · `POST /api/dm/with/:userId/read` | History (paged), send, mark as read |
| `GET /api/general?before=` · `POST /api/general` | General chat history (paged) / send |
| `GET /api/posts?type=&q=&tag=` · `POST /api/posts` · `GET` / `DELETE /api/posts/:id` | Feed, create, view, delete (author only) |
| `POST /api/posts/:id/rsvp` | Toggle a meetup sign-up (respects `maxSpots`) |
| `GET` / `POST /api/posts/:id/comments` · `DELETE /api/posts/:id/comments/:commentId` | Comments |
| `GET /api/realtime/poll?after=<cursor>` | Polling mode: `{ cursor, events, onlineUserIds, unreadCount }` |
| `POST /api/realtime/typing` | Polling mode: `{ scope: "general", isTyping }` or `{ scope: "dm", to, isTyping }` |

**Realtime events** have the same names in both modes:
- **Client → server:** `general:send` (ack), `general:typing`, `dm:send` (ack), `dm:typing`, `dm:read`.
- **Server → client:**
  - chat: `general:message`, `general:typing`, `dm:message`, `dm:read`, `dm:typing`, `dm:unread`
  - presence and profiles: `presence:update`, `user:updated`
  - posts: `post:upsert`, `post:deleted`, `post:comment`, `post:comment-deleted`

---

## Project structure

```
├── api/index.ts                  Vercel function entry → server/src/serverless.ts
├── vercel.json                   build, function and rewrites (/api before the SPA fallback)
├── scripts/setup.mjs             creates server/.env with a random JWT_SECRET
├── server/
│   ├── prisma/
│   │   ├── schema.prisma         data model
│   │   └── migrations/           SQL migrations (source of truth)
│   ├── scripts/embed-migrations.mjs   embeds migrations into TS for serverless startup
│   └── src/
│       ├── app.ts                Express app: middleware, routes, DB-ready gate
│       ├── index.ts              local / npm start: listen() + Socket.IO
│       ├── serverless.ts         Vercel handler
│       ├── bootstrap.ts          one-time DB init: busy timeout, schema, secrets, seed
│       ├── config.ts             environment → typed config
│       ├── prisma.ts             Prisma client (SQLite file or Turso via libSQL adapter)
│       ├── secrets.ts            JWT secret resolution, database id
│       ├── auth.ts               tokens, requireAuth, user resolution
│       ├── realtime.ts           emit helpers (Socket.IO rooms or RealtimeEvent rows)
│       ├── socket.ts             Socket.IO auth and handlers
│       ├── db/schema.ts          applies embedded migrations
│       ├── routes/               auth, users, dm, general, posts, realtime
│       ├── services/messages.ts  shared chat logic for REST and sockets
│       ├── serializers.ts        rows → API objects (never password hashes)
│       ├── validation.ts         Zod schemas for every input
│       └── seed.ts               demo data with fixed ids
└── client/
    ├── vite.config.ts            dev proxy, build-time realtime mode
    └── src/
        ├── App.tsx               routes and auth guards
        ├── context/              Auth (session, notices), Realtime (transport, presence, unread)
        ├── lib/                  API client, token store, realtime transports, types, helpers
        ├── components/           Layout, Avatar, TagPill, Modal, chat parts, PostCard, …
        └── pages/                Login, Register, People, Profile, Messages, GeneralChat, Community
```

### Data model

| Model | Fields |
| --- | --- |
| `User` | id, name, email (unique), passwordHash, affiliation, bio, tags, avatarColor, lastSeenAt, timestamps |
| `DirectMessage` | id, sender → User, receiver → User, content, isRead, createdAt |
| `GeneralMessage` | id, sender → User, content, createdAt |
| `Post` | id, author → User, type (`MEETUP` \| `DISCUSSION`), title, content, eventTime?, location?, maxSpots?, sessionTitle?, tags, timestamps |
| `PostParticipant` | post → Post, user → User, **unique (post, user)** |
| `Comment` | id, post → Post, author → User, content, createdAt |
| `RealtimeEvent` | audience (user id or `*`), type, payload: the polling-mode event log |
| `AppSetting` | key/value: generated JWT secret, database id |

SQLite has no enum or array columns, so `Post.type` is a validated string and `tags` are
JSON-encoded string arrays. Relations cascade on delete.

---

## Security

- **Passwords** are hashed with bcrypt (12 rounds). Unknown emails go through the same comparison,
  so response timing doesn't reveal which accounts exist.
- **Authentication** covers every REST route and every Socket.IO handshake. A user missing from a
  persistent database is rejected. Users are recreated from token claims only on the ephemeral
  `/tmp` demo database.
- **Responses** contain public profile fields only. Email is returned only to its owner, and
  password hashes never leave the server.
- **Input** is validated with Zod: lengths, at most 12 tags of 32 characters each, and types. JSON
  bodies are capped at 100 KB.
- **Abuse limits:** login and register are rate-limited per IP (exactly one trusted proxy hop on
  Vercel), and chat sends are throttled.
- **Session tokens** live in `localStorage` so they work on any host. The trade-off is that any XSS
  could read them. React escapes all rendered content, and the app renders no user HTML.
- **For production:** set `JWT_SECRET`, use a persistent database, and serve over HTTPS.

## Tech stack

React 18 · Vite 6 · TypeScript · Tailwind CSS 4 · React Router 7 · lucide-react · Express 5 ·
Socket.IO 4 · Zod 4 · Prisma 6 · SQLite / Turso (libSQL) · bcryptjs · jsonwebtoken
