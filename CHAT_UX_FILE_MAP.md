# Chat UX — File Map (What Changed and Why)

Implementation date: 2026-05-15  
Scope: typing indicator, read receipts, guest reference IDs, agent unread counts, Redis cache coherency, edge-safe auth split.

---

## Task 1 & 2 — Typing indicator + scroll fix

| File | Lines | Why |
|------|-------|-----|
| `src/components/TypingIndicator.tsx` | **1–14** (new) | Animated three-dot indicator (no text); accessible `aria-label`. |
| `src/components/ChatWindow.tsx` | **7–8** | Imports `TypingIndicator` and `MessageStatusIcon`. |
| | **61–67** | `scrollToBottom()` — scrolls when near bottom or in modal variant. |
| | **199–201** | `useEffect` auto-scroll depends on `messages` and `typingUsers`. |
| | **211–218** | Debounced `stop-typing` emit after key activity. |
| | **279–287** | `variant` prop: modal uses flex layout; page keeps `max-h` calc. |
| | **358–362** | Typing indicator **above** the form, outside `scrollRef` (fixes client modal clipping). |
| | **373–377** | `onBlur` emits `stop-typing`. |
| `src/components/SupportWidget.tsx` | **163** | Modal shell height `h-[calc(100vh-120px)]`. |
| | **173** | Flex column so `ChatWindow` can fill space. |
| | **183–188** | Passes `variant="modal"` and `guestReferenceNumber`. |

---

## Task 3 & 3.5 — Message status icons + env config

| File | Lines | Why |
|------|-------|-----|
| `src/components/MessageStatusIcon.tsx` | **1–78** (new) | Icons for sent / viewed / failed; `resolveMessageStatus()` applies env flag for guests. |
| `src/config/chat.ts` | **1–16** (new) | Parses `NEXT_PUBLIC_CHAT_CLIENT_AUTO_VIEW_OWN_MESSAGES` (default `true`). |
| `.env.example` | **11–12** | Documents the client auto-viewed toggle. |
| `prisma/schema.prisma` | **109–110** | `Message.status` field. |
| | **125–128** | `MessageDeliveryStatus` enum (`SENT`, `FAILED`). |
| `prisma/migrations/20260515120000_chat_ux_read_receipts/migration.sql` | **1–22** (new) | DB migration for new columns + guest ref backfill. |
| `src/app/api/messages/route.ts` | **97** | Sets `status: SENT` on message create. |
| `src/app/api/messages/[conversationId]/route.ts` | **1–82** | Returns `{ messages, peerLastReadAt, participants }` for receipt UI. |
| `src/app/api/conversation/[conversationId]/read/route.ts` | **1–49** (new) | PATCH updates `lastReadAt`; emits `conversation-read` socket event. |
| `src/pages/api/socket.ts` | **81–85** | Relays `conversation-read` to `conversation:{id}` room. |
| `src/components/ChatWindow.tsx` | **48, 68–82** | `peerLastReadAt` state; `markConversationRead()` PATCH on load/receive. |
| | **126, 151, 175–184** | Load/sync read state; socket `conversation-read` handler. |
| | **327–349** | Status icons on own message bubbles via `resolveMessageStatus()`. |

**Env:** Add to `.env.local`:

```bash
NEXT_PUBLIC_CHAT_CLIENT_AUTO_VIEW_OWN_MESSAGES=true
```

Set to `false` to show real read state on the client. Restart dev server after changing.

---

## Task 4 — Guest reference ID (no nickname)

| File | Lines | Why |
|------|-------|-----|
| `prisma/schema.prisma` | **50** | `User.guestReferenceNumber Int? @unique`. |
| `src/lib/guest-display.ts` | **1–41** (new) | `getNextGuestReferenceNumber()`, `formatGuestLabelForAgent()`, `formatGuestRefText()`, `formatCustomerDisplayName()`. |
| `src/app/api/conversation/route.ts` | **1** | Imports guest ref helper. |
| | **49–75** | Assigns sequential ref on guest create (transaction). |
| | **68–75** | Backfills ref for legacy guests without one. |
| | **108–109, 133–134** | Returns `guestReferenceNumber` in API response. |
| `src/components/ChatWindow.tsx` | **34, 42** | `guestReferenceNumber` prop. |
| | **204–214** | Guest sender label uses **You**. |
| | **296–305** | Header shows **You** + small `Ref #N`. |
| `src/components/SupportWidget.tsx` | **6–9, 18** | Storage keys and state for guest ref. |
| | **72–74, 127–134** | Persist ref from API; restore on resume. |
| | **166–171** | Widget header: **You** + `Ref #N` in small text. |

**UI rules:**

- **Client (guest):** primary label **You**; reference in `text-xs text-slate-400`.
- **Agent:** **Guest #1042** via `formatCustomerDisplayName()`.

---

## Task 5 — Agent unread counts + Redis cache safety

| File | Lines | Why |
|------|-------|-----|
| `prisma/schema.prisma` | **95** | `ConversationParticipant.lastReadAt`. |
| `src/lib/unread-count.ts` | **1–44** (new) | `getUnreadCountForAgent()` uses uncached `prisma.message.count()`. |
| `src/lib/caching/prismaRedisCache.ts` | **55–75** | Registers `ConversationParticipant` in cache; invalidates related models on update (mark-read busts stale lists). |
| `src/lib/caching/index.ts` | **1** | `import "server-only"` guard. |
| `src/app/api/conversation/waiting/route.ts` | **1–48** | Adds `unreadCount` per waiting conversation. |
| `src/app/api/conversation/conversations/agent/route.ts` | **1–48** | Adds `unreadCount` per assigned conversation. |
| `src/app/agent/page.tsx` | **9, 21–35** | `formatCustomerDisplayName`; `UnreadBadge` component. |
| | **81–118** | Socket handlers: bump unread on `receive-message`, clear on `conversation-read`. |
| | **132–138** | Subscribes to `conversation-read`. |
| | **181–191** | `selectConversation()` — PATCH mark-read + zero local badge. |
| | **240, 292** | Unread badge in waiting queue and assigned list. |

**Cache strategy:** Unread counts always use `message.count()` (excluded from Redis middleware). Conversation list queries may be cached; counts are merged after fetch so badges stay accurate.

---

## Prior fix (Edge runtime — included in this branch)

| File | Lines | Why |
|------|-------|-----|
| `src/auth.config.ts` | **1–39** (new) | Edge-safe NextAuth config (JWT callbacks, no Prisma). |
| `src/auth.ts` | **1–16** | Full auth with `PrismaAdapter` + Google; spreads `authConfig`. |
| `src/middleware.ts` | **1–6** | Uses `NextAuth(authConfig)` only — avoids pulling Redis/Prisma into Edge bundle. |

---

## New files (summary)

| File | Purpose |
|------|---------|
| `src/components/TypingIndicator.tsx` | Animated typing dots |
| `src/components/MessageStatusIcon.tsx` | Sent / viewed / failed icons |
| `src/config/chat.ts` | Env-driven chat UI config |
| `src/lib/guest-display.ts` | Guest ref assignment and labels |
| `src/lib/unread-count.ts` | Uncached unread message counts |
| `src/app/api/conversation/[conversationId]/read/route.ts` | Mark conversation read API |
| `src/auth.config.ts` | Edge-safe auth config |
| `prisma/migrations/20260515120000_chat_ux_read_receipts/migration.sql` | Schema migration |
| `.env.example` | Env variable documentation |

---

## Verification

1. Client modal: agent types → dots visible above input without scrolling.
2. Guest header shows **You** + `Ref #N`; agent list shows **Guest #N**.
3. Own messages show status icons; env toggle changes client “viewed” behavior.
4. Agent unread badge increments on new customer messages; clears on open/mark-read.
5. `npm run build` succeeds.
