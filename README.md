# ConfNet: Conference Networking & Community

A self-contained web app where conference attendees find each other, chat privately or in a shared
room, and organize evening meetups and session discussions. It runs locally with no external
services or API keys.

| Block | What it does |
| --- | --- |
| **1 · Attendees & Profile** | Onboarding with affiliation, bio and expertise tags; editable profile with avatar color; directory with search, tag filters, "shares my tags" and "online only" |
| **2 · Private Messages** | Real-time 1-on-1 chat, conversation list sorted by latest message, unread badges, typing indicator, read receipts, start a chat by searching name or tags |
| **3 · General Chat** | One live room for everyone, sender tags, typing indicators, online count, persistent history with "load earlier", smart auto-scroll |
| **4 · Community Posts** | *Evening Integration* meetups (time, place, capacity, one-click RSVP, who's going) and *Session Discussions* (session title, tags), with live comments, category filter, keyword and tag search |

## Quick start

Requires **Node.js 20.19+** and npm 10+.

```bash
npm run setup   # creates server/.env (random JWT secret), installs deps, migrates and seeds the DB
npm run dev     # API on :4000 + web app on :5173
```

Open **http://localhost:5173** and sign in with the demo account:

| Email | Password |
| --- | --- |
| `demo@conf.app` | `password123` |

The other seeded attendees (`maya.chen@conf.app`, `lukas.weber@conf.app`, `priya.raman@conf.app`,
`tomas.alvarez@conf.app`, `amara.okafor@conf.app`) use the same password. To see real-time features,
sign in as a second attendee in a private window.

### Scripts (run from the repo root)

| Command | Purpose |
| --- | --- |
| `npm run setup` | First-time setup: `.env`, install, migrate, seed |
| `npm run dev` | Start backend (tsx watch) and frontend (Vite) together |
| `npm run db:migrate` | Apply Prisma migrations (`prisma migrate deploy`) |
| `npm run db:seed` | Seed demo data if the database is empty |
| `npm run db:reset` | Wipe all data and re-seed the demo data |
| `npm run build` | Type-check and build server (`server/dist`) and client (`client/dist`) |
| `npm start` | Production mode: one server on :4000 serves API, Socket.IO and the built client |
| `npm run typecheck` | Type-check server, Vercel function and client |
| `npm run db:embed` | Re-embed Prisma migrations for runtime schema setup (after adding a migration) |

`npm run dev` and `npm start` apply pending migrations automatically. The server also seeds the demo
data on first start when the database has no users (disable with `AUTO_SEED=false`).

> **Windows note:** stop the dev server before running `npm install` or `npm run build`. A running
> server locks Prisma's query engine file, and `prisma generate` then fails with `EPERM`.

## Deploying to Vercel (full stack)

Everything runs on one Vercel project: the React app is served statically and the Express API runs
as a serverless function (`api/index.ts`). `vercel.json` rewrites `/api/*` to that function **before**
the SPA fallback to `index.html`. Without that rule, POST requests to `/api/...` hit the static
`index.html` and return 405.

| Concern | How it works on Vercel |
| --- | --- |
| API | `api/index.ts` → `server/src/serverless.ts`: the same Express app, without `listen()` |
| Database | `DATABASE_URL=libsql://…` (Turso) is persistent and shared. If unset, `/tmp/confnet.db` is used: ephemeral and per instance, for quick demos only |
| Schema & seed | Created at cold start from the embedded Prisma migrations (no CLI needed); an empty database gets the demo data |
| Realtime | WebSockets can't stay open in serverless functions, so the client polls `GET /api/realtime/poll` (every 2.5 s while visible). Chat, typing indicators, presence, unread counts and live posts all work. Locally, Socket.IO is still used |
| Auth | Same-origin HTTP-only `Secure` cookie. Without `JWT_SECRET`, a random secret is generated once and stored in the database |

**Steps**

1. Create a database (recommended): `turso db create confnet`, then `turso db show confnet --url` and
   `turso db tokens create confnet`.
2. In Vercel → Project → Settings → Environment Variables, add:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `libsql://confnet-<org>.turso.io` |
   | `DATABASE_AUTH_TOKEN` | the Turso token |
   | `JWT_SECRET` | a long random string (optional but recommended) |

   Leave `VITE_API_URL` unset. The app calls its own `/api`.
3. Redeploy. The first request creates the tables and seeds the demo data (`demo@conf.app` / `password123`).

Without step 1–2 the app still works for a demo on `/tmp`, but data resets on cold starts and can
differ between concurrently running instances.

**Hosting the API elsewhere** (Render, Railway, Fly.io) is also supported: run `npm ci && npm run build -w server`,
start with `npm start`, set `NODE_ENV=production`, `CLIENT_ORIGIN=<frontend URL>` and `TRUST_PROXY=1`, and set
`VITE_API_URL` on the frontend. The client then uses Bearer tokens and Socket.IO.

## Tech stack

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS v4, lucide-react, React Router 7, socket.io-client
- **Backend:** Node.js, Express 5, TypeScript, Socket.IO, Zod validation
- **Database:** SQLite via Prisma ORM (file at `server/prisma/dev.db`)
- **Auth:** bcrypt password hashing (`bcryptjs`, 12 rounds) and JWT in an HTTP-only, `SameSite=Lax` cookie

## Project structure

```
├── package.json              npm workspaces + root scripts
├── scripts/setup.mjs         creates server/.env with a random JWT secret
├── server/
│   ├── prisma/
│   │   ├── schema.prisma     data model
│   │   └── migrations/       SQL migrations
│   └── src/
│       ├── index.ts          Express app, Socket.IO server, static client in production
│       ├── config.ts         environment configuration
│       ├── auth.ts           JWT signing/verification, cookie helpers, requireAuth middleware
│       ├── socket.ts         authenticated socket handlers: presence, chat, typing, read receipts
│       ├── realtime.ts       helpers to emit to a user / everyone
│       ├── serializers.ts    DB rows → API DTOs (never includes password hashes)
│       ├── validation.ts     Zod schemas for every input
│       ├── tags.ts           tag normalization and search helpers
│       ├── seed.ts           demo data
│       ├── services/messages.ts
│       ├── routes/           auth, users, dm, general, posts
│       └── scripts/seed.ts   CLI for db:seed / db:reset
└── client/
    └── src/
        ├── App.tsx           routes and auth guards
        ├── context/          Auth, Realtime (socket, presence, unread count), profile modal
        ├── lib/              API client, types, formatting, tag helpers, hooks
        ├── components/       Layout, Avatar, TagPill, TagInput, Modal, chat parts, PostCard, …
        └── pages/            Login, Register, People, Profile, Messages, GeneralChat, Community
```

## Data model

| Model | Fields |
| --- | --- |
| `User` | id, name, email (unique), passwordHash, affiliation, bio, tags, avatarColor, createdAt, updatedAt |
| `DirectMessage` | id, senderId → User, receiverId → User, content, isRead, createdAt |
| `GeneralMessage` | id, senderId → User, content, createdAt |
| `Post` | id, authorId → User, type (`MEETUP` \| `DISCUSSION`), title, content, eventTime?, location?, maxSpots?, sessionTitle?, tags, createdAt, updatedAt |
| `PostParticipant` | id, postId → Post, userId → User, createdAt, **unique (postId, userId)** |
| `Comment` | id, postId → Post, authorId → User, content, createdAt |

SQLite in Prisma has no enum or array columns, so `Post.type` is a string validated by the API, and
`tags` are stored as JSON-encoded string arrays. All relations cascade on delete.

## API overview

All routes except register/login/logout require a valid session (cookie or `Authorization: Bearer`).

| Method & path | Description |
| --- | --- |
| `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` | Session management (rate-limited) |
| `GET /api/users?q=&tag=` | Attendee directory (tag filter matches any) |
| `GET /api/users/tags` | Tags in use, with counts |
| `GET /api/users/:id` · `PATCH /api/users/me` | View a profile / update your own |
| `GET /api/dm/conversations` · `GET /api/dm/unread-count` | Conversation list with previews and unread counts |
| `GET /api/dm/with/:userId?before=` · `POST /api/dm/with/:userId` · `POST /api/dm/with/:userId/read` | History (paged), send, mark read |
| `GET /api/general?before=` · `POST /api/general` | General chat history (paged) and send |
| `GET /api/posts?type=&q=&tag=` · `POST /api/posts` · `GET/DELETE /api/posts/:id` | Feed, create, view, delete (author only) |
| `POST /api/posts/:id/rsvp` | Toggle meetup sign-up (respects `maxSpots`) |
| `GET/POST /api/posts/:id/comments` · `DELETE /api/posts/:id/comments/:commentId` | Comments |

**Socket.IO events.** Client → server: `general:send` (ack), `general:typing`, `dm:send` (ack),
`dm:typing`, `dm:read`, `presence:get` (ack). Server → client: `general:message`, `general:typing`,
`dm:message`, `dm:read`, `dm:typing`, `dm:unread`, `presence:update`, `post:upsert`, `post:deleted`,
`post:comment`, `post:comment-deleted`, `user:updated`.

## Security notes

- Passwords are hashed with bcrypt. Login runs the same hash comparison for unknown emails, so
  response timing doesn't reveal whether an account exists.
- Sessions are JWTs in an HTTP-only cookie (`Secure` in production). Every REST route and every
  Socket.IO connection is authenticated; sockets are rejected during the handshake without a valid token.
- API responses only include public profile fields. Email is returned only to its owner, and password
  hashes are never returned.
- All input is validated with Zod (length limits, tag limits, types). JSON bodies are capped at 100 KB.
  Auth endpoints are rate-limited, and chat sends are throttled per socket.
- In production, set a strong `JWT_SECRET` (otherwise a random one is generated and kept in the database),
  serve over HTTPS, and set `CLIENT_ORIGIN` if the client is hosted on a different origin.

## Configuration (`server/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | SQLite file (relative to `server/prisma/`) or `libsql://…` for Turso |
| `JWT_SECRET` | random (setup) | Token signing secret; if unset, one is generated and stored in the database |
| `PORT` | `4000` | API / Socket.IO port |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `AUTO_SEED` | `true` | Seed demo data when the database is empty |
| `DATABASE_AUTH_TOKEN` | – | Auth token for a Turso / libSQL database |
| `REALTIME_MODE` | `socket` (`polling` on Vercel) | Realtime transport |
| `COOKIE_SECURE` | `true` in production / on Vercel | Mark the session cookie as `Secure` |
| `TRUST_PROXY` | `loopback` | Proxies trusted for client IPs (rate limiting); `1` behind Render/Railway |
