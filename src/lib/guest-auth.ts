import { createHmac, timingSafeEqual } from "crypto"

export const GUEST_SESSION_COOKIE = "support-guest-session"
const GUEST_SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30 // 30 days

type GuestSessionPayload = {
  guestUserId: string
  browserSessionId: string
  exp: number
}

function getSigningSecret() {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret) {
    throw new Error("AUTH_SECRET is required for guest session signing")
  }
  return secret
}

function signBody(body: string) {
  return createHmac("sha256", getSigningSecret()).update(body).digest("base64url")
}

export function createGuestSessionToken(guestUserId: string, browserSessionId: string) {
  const payload: GuestSessionPayload = {
    guestUserId,
    browserSessionId,
    exp: Math.floor(Date.now() / 1000) + GUEST_SESSION_MAX_AGE_SEC,
  }
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
  return `${body}.${signBody(body)}`
}

export function verifyGuestSessionToken(token: string | undefined | null): GuestSessionPayload | null {
  if (!token) return null
  const [body, signature] = token.split(".")
  if (!body || !signature) return null

  const expected = signBody(body)
  const sigBuf = Buffer.from(signature)
  const expectedBuf = Buffer.from(expected)
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null
  }

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as GuestSessionPayload
    if (!payload?.guestUserId || !payload?.browserSessionId || typeof payload.exp !== "number") {
      return null
    }
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      return null
    }
    return payload
  } catch {
    return null
  }
}

export function readCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null
  const parts = cookieHeader.split(";")
  for (const part of parts) {
    const idx = part.indexOf("=")
    if (idx === -1) continue
    const key = part.slice(0, idx).trim()
    if (key !== name) continue
    return decodeURIComponent(part.slice(idx + 1).trim())
  }
  return null
}

export function getGuestSessionFromRequest(req: Request): GuestSessionPayload | null {
  const raw = readCookieValue(req.headers.get("cookie"), GUEST_SESSION_COOKIE)
  return verifyGuestSessionToken(raw)
}

/**
 * Resolve a trusted guest user id for API auth.
 * The signed HttpOnly cookie is the source of truth; a client-supplied
 * guestUserId is ignored when it disagrees (prevents IDOR, avoids stale
 * localStorage breaking a valid cookie session).
 */
export function resolveTrustedGuestUserId(
  _req: Request,
  _claimedGuestUserId?: string | null
): string | null {
  const session = getGuestSessionFromRequest(_req)
  return session?.guestUserId ?? null
}

export function guestSessionCookieOptions(token: string) {
  return {
    name: GUEST_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_SESSION_MAX_AGE_SEC,
  }
}

export function applyGuestSessionCookie(
  response: Response,
  guestUserId: string,
  browserSessionId: string
) {
  const token = createGuestSessionToken(guestUserId, browserSessionId)
  const options = guestSessionCookieOptions(token)
  response.headers.append(
    "Set-Cookie",
    [
      `${options.name}=${encodeURIComponent(options.value)}`,
      `Path=${options.path}`,
      `Max-Age=${options.maxAge}`,
      `HttpOnly`,
      `SameSite=${options.sameSite}`,
      options.secure ? "Secure" : "",
    ]
      .filter(Boolean)
      .join("; ")
  )
  return response
}
