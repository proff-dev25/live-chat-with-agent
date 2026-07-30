# Live-Chat — Problems Found & Fixes Applied

This document records issues discovered while getting the app working locally, what caused each one, what was changed, and which files were touched. All items below were **rechecked in the codebase** after the security hardening pass.

---

## Part A — Stability & feature fixes

### 1. Database / Redis unreachable

| | |
|---|---|
| **Symptom** | Prisma could not connect; Redis `EHOSTUNREACH`; migrate/seed failed |
| **Cause** | `.env` / `.env.local` pointed `DATABASE_URL` and `REDIS_HOST` at LAN IP `192.168.0.179`, while Docker Postgres/Redis run on `localhost` |
| **Fix** | Point both env files at `localhost` (`DATABASE_URL` → `localhost:5432`, `REDIS_HOST=localhost`) |
| **Files** | `.env`, `.env.local` |
| **Status** | Verified — both files use `localhost` |

---

### 2. Hydration warning on customer chat widget

| | |
|---|---|
| **Symptom** | React hydration mismatch on the support widget |
| **Cause** | SSR vs client rendered different trees (`typeof window` / early return) |
| **Fix** | Use `isMounted` (starts `false`) and set it in `useEffect` so server and first client paint match, then show the widget |
| **Files** | `src/components/SupportWidget.tsx` |
| **Status** | Verified — `isMounted` + mount effect present |

---

### 3. Realtime chat broken (agent missed live updates)

| | |
|---|---|
| **Symptom** | Messages saved in DB (`POST /api/messages` 200) but agent UI did not update live; emit timeouts |
| **Cause** | App often ran on port **3001** while sockets/emits targeted **3000**; fragile websocket-first server emits |
| **Fix** | Client socket uses current origin unless `NEXT_PUBLIC_SOCKET_URL` is set; server emits use `resolveSocketServerUrl` (dev prefers request loopback origin); polling-first + pre-init `GET /api/socket` |
| **Files** | `src/lib/socket.ts`, `src/lib/socket-server-client.ts`, `src/app/api/messages/route.ts`, `src/app/api/conversation/[conversationId]/{read,accept,close,reopen,transfer}/route.ts`, `src/app/api/admin/conversation/{close,reopen,transfer}/route.ts` |
| **Status** | Verified — `resolveSocketServerUrl`, polling-first emits, routes pass `{ serverUrl }` |

---

### 4. Could not stay logged in as agent

| | |
|---|---|
| **Symptom** | Google login as agent email still behaved like `CUSTOMER` |
| **Cause** | JWT kept stale role; seed email was hardcoded / not from env; account linking edge cases |
| **Fix** | Seed agent from `SEED_AGENT_EMAIL`; refresh role from DB on sign-in (and every 5 minutes); Google `allowDangerousEmailAccountLinking` for seeded staff emails; credential login redirects by role (`/`, `/agent`, `/admin`) |
| **Files** | `prisma/seed.ts`, `src/auth.ts`, `src/components/Login/LoginCredentialForm.tsx` |
| **Note** | A bad auto-redirect from home → `/agent` was tried then **reverted** so customers are not trapped on login |
| **Status** | Verified — seed uses env; JWT refreshes role; credential redirects by role |

---

### 5. Customer console 404 on old conversation

| | |
|---|---|
| **Symptom** | `GET /api/messages/cms5wb988…` → 404 while newer chats worked |
| **Cause** | After DB reset, `localStorage` still held a deleted conversation id; widget mounted `ChatWindow` on that id before server sync |
| **Fix** | Do not restore `conversationId` from localStorage on first paint; clear stale key on mount; open chat syncs via `POST /api/conversation` first; on 404 clear cache and recreate |
| **Files** | `src/components/SupportWidget.tsx`, `src/components/ChatWindow.tsx` |
| **Status** | Verified — `conversationId` starts `null`; 404 clears cache and calls `onConversationInvalid` |

---

### Part A result

Customer ↔ agent messaging works. Roles (`CUSTOMER`, `AGENT`, `ADMIN`) work. Admin has **no public register** — promote via Prisma Studio / DB or `/admin` after an admin exists.

---

## Part B — Security hardening (extra pass)

### 6. Guest IDOR (forged `guestUserId`)

| | |
|---|---|
| **Risk** | Anyone who knew a guest CUID could read/send as that guest |
| **Fix** | Signed HttpOnly cookie `support-guest-session` (HMAC with `AUTH_SECRET`). Message/read/file APIs trust the cookie via `resolveTrustedGuestUserId`, not a raw client id |
| **Files** | `src/lib/guest-auth.ts`, `src/app/api/conversation/route.ts`, `src/app/api/messages/route.ts`, `src/app/api/messages/[conversationId]/route.ts`, `src/app/api/conversation/[conversationId]/read/route.ts`, `src/app/api/files/[storageKey]/route.ts` |
| **Status** | Verified |

---

### 7. Conversation takeover via email

| | |
|---|---|
| **Risk** | `POST /api/conversation` could resolve identity by email alone and overwrite another user’s chat/profile |
| **Fix** | Resolve guest by session, signed cookie, or `browserSessionId` only — **never email alone**. Email updates skip if owned by another user; creating under a taken email returns `409` |
| **Files** | `src/app/api/conversation/route.ts` |
| **Status** | Verified |

---

### 8. Unauthenticated Socket.IO abuse

| | |
|---|---|
| **Risk** | Any client could forge `broadcast-message`, `chat-updated`, `new-waiting-chat`, etc. |
| **Fix** | Those events require internal auth token (`SOCKET_INTERNAL_SECRET` or `AUTH_SECRET`). Client `send-message` disabled — messages must go through HTTP API |
| **Files** | `src/pages/api/socket.ts`, `src/lib/socket-server-client.ts` |
| **Status** | Verified — `requireInternal` / `socket.data.isInternal` |

---

### 9. SSRF via emit URL

| | |
|---|---|
| **Risk** | Server emits used `X-Forwarded-Host` / Host → attacker could redirect outbound socket/fetch |
| **Fix** | Do not trust forwarded headers. Dev: use request loopback origin (fixes 3000 vs 3001). Production: prefer `SOCKET_SERVER_URL` / app URL env |
| **Files** | `src/lib/socket-server-client.ts` |
| **Status** | Verified |

---

### 10. Password hash leakage in API/socket payloads

| | |
|---|---|
| **Risk** | `include: { user: true }` / `assignedAgent: true` returned full User rows including `password` |
| **Fix** | Shared `publicUserSelect` + `conversationParticipantInclude` omitting `password` |
| **Files** | `src/lib/safe-user.ts` + conversation/message/admin API routes |
| **Status** | Verified — no remaining bare `user: true` / `assignedAgent: true` under `src/app/api` |

---

### 11. Open endpoints

| | |
|---|---|
| **Risk** | `/api/files/[storageKey]` and `/api/users/customers` had no auth |
| **Fix** | Files: session participant, trusted guest, or AGENT/ADMIN. Customers list: AGENT or ADMIN only |
| **Files** | `src/app/api/files/[storageKey]/route.ts`, `src/app/api/users/customers/route.ts` |
| **Status** | Verified |

---

### 12. Admin role updates

| | |
|---|---|
| **Risk** | Unguarded role string; last admin could demote themselves |
| **Fix** | Zod `z.enum(["CUSTOMER","AGENT","ADMIN"])`; block demoting the only admin |
| **Files** | `src/app/api/admin/update-role/route.ts` |
| **Status** | Verified |

---

### 13. JWT role drift

| | |
|---|---|
| **Risk** | After admin changes a role in DB, JWT kept old role until full re-login |
| **Fix** | Refresh role from DB on sign-in and about every 5 minutes (`roleCheckedAt`) |
| **Files** | `src/auth.ts` |
| **Status** | Verified |

---

### 14. Emit timeouts (reliability)

| | |
|---|---|
| **Risk** | 3s connect + 500ms ack that **resolved success** on timeout → silent missed realtime |
| **Fix** | Connect timeout 8s; ack timeout 4s; **fail closed** on ack timeout (log error, do not pretend success) |
| **Files** | `src/lib/socket-server-client.ts` |
| **Status** | Verified |

---

### 15. Agent inbox polish

| | |
|---|---|
| **Issues** | Unread helper imported but unused; loading could hang if not authenticated |
| **Fix** | Wire `getUnreadCountsForAgent` into agent conversations API; clear loading when unauthenticated |
| **Files** | `src/app/api/conversation/conversations/agent/route.ts`, `src/app/agent/page.tsx` |
| **Status** | Verified |

---

## How roles work (after fixes)

| Role | How to get it |
|------|----------------|
| **CUSTOMER** | Register / Google login (default) |
| **AGENT** | Set `SEED_AGENT_EMAIL`, run `pnpm db:seed`, Google-login that email (or promote in admin/DB) |
| **ADMIN** | No public signup — set `role = ADMIN` in DB (Prisma Studio) or via `/admin` once an admin exists |

---

## Suggested local test checklist

1. Restart `pnpm dev` after env/code changes  
2. Hard refresh customer + agent browsers  
3. Customer: open chat widget → send message  
4. Agent (Incognito): login seeded agent → accept waiting chat → reply  
5. Confirm no stale conversation 404s and agent gets live updates  
6. Confirm guest chat works after cookie is set (open widget once)  
7. Agent: with many chats, use **Previous / Next** on waiting and assigned lists  
8. Admin: use **Previous / Next** on the users table  

---

## Part C — List pagination (agent & admin)

### 16. No pagination on agent/admin lists

| | |
|---|---|
| **Symptom** | Agent waiting/assigned queues and admin users loaded **all rows in one request** — fine for a small MVP, slow with large data |
| **Cause** | APIs used unbounded `findMany`; UI had no page controls |
| **Fix** | Offset pagination with shared helpers; APIs return `{ items, page, pageSize, total, totalPages }`; UI Previous/Next controls |
| **Defaults** | Agent lists: **10** per page · Admin users: **20** per page · Max page size: **50** |
| **API** | `GET /api/conversation/waiting?page=&pageSize=` · `GET /api/conversation/conversations/agent?page=&pageSize=&status=ACTIVE\|CLOSED` · `GET /api/admin/users?page=&pageSize=` |
| **Files** | `src/lib/pagination.ts`, `src/components/PaginationControls.tsx`, `src/app/api/conversation/waiting/route.ts`, `src/app/api/conversation/conversations/agent/route.ts`, `src/app/api/admin/users/route.ts`, `src/app/agent/page.tsx`, `src/components/AdminPanel.tsx` |
| **Status** | Implemented |

---

## Part D — Extended features

### 17. Bot auto-reply (admin-controlled)

Short summary of what was added, how, and why:

1. **Data model** — Added `BOT` role, `AppSettings` (on/off, mode, bot display name), and a seeded bot user (`bot@system.local`).  
   **Why:** Bot needs a real `Message.senderId`, and admins need DB-backed settings (not only env).

2. **Bot module (`src/lib/bot/`)** — Settings read/write, bot user lookup, FAQ/canned replies, auto-reply orchestrator.  
   **Why:** Keep bot logic separate but in the **same** Next.js app (no second root project).

3. **Hook after customer send** — After `POST /api/messages` saves a customer message, if auto-reply is on → create a bot `Message` → same `broadcast-message` / `chat-updated` socket path as humans.  
   **Why:** One write path keeps widget + agent UI in sync.

4. **Stop when a human takes over** — Skip bot if chat is closed or has `assignedAgentId` (and respect `WAITING_ONLY` vs `UNTIL_CLAIMED`).  
   **Why:** Avoid bot and agent talking over each other after claim.

5. **Admin toggle** — `/admin` → Bot auto-reply section + `GET/PATCH /api/admin/settings`.  
   **Why:** Switch auto vs manual without code changes or redeploy. **Off** = previous manual-only behavior.

6. **UI polish** — Bot name/role in chat; agents see bot messages on the support side.  
   **Why:** Clear that the reply is from the bot, not the customer.

| | |
|---|---|
| **Default** | Auto-reply **off** (manual agents, same as before) |
| **Modes** | `WAITING_ONLY` · `UNTIL_CLAIMED` |
| **Replies** | FAQ/canned in `src/lib/bot/reply.ts` (swap later for LLM without changing the pipeline) |
| **Files** | `prisma/schema.prisma`, `prisma/seed.ts`, `prisma/migrations/20260730120000_bot_auto_reply/`, `src/lib/bot/*`, `src/app/api/messages/route.ts`, `src/app/api/admin/settings/route.ts`, `src/components/AdminPanel.tsx`, `src/components/ChatWindow.tsx` |
| **Status** | Implemented |

---

## Out of scope / known MVP limits

- Bot replies are **FAQ/canned**, not LLM/AI (module is structured so an LLM can replace `reply.ts` later)  
- Socket `join-conversation` / `join-agent-room` are still open to clients who know IDs (server-side forge events are gated; full JWT socket auth would be a further hardening step)  
- Message history inside a single chat is still loaded in full (only inbox/user **lists** are paginated)

---

*Generated from the Live-Chat debugging and security hardening session. Rechecked against the repository after implementation. Updated after list pagination and bot auto-reply were added.*
