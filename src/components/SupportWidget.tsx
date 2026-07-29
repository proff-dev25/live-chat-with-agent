"use client"

import { useEffect, useRef, useState } from "react"
import { useCurrentUser } from "@/hooks/useCurrentUser"
import ChatWindow from "@/components/ChatWindow"

const SESSION_KEY = "support-browser-session-id"
const GUEST_USER_KEY = "support-guest-user-id"
const GUEST_REF_KEY = "support-guest-reference-number"
const GUEST_NAME_KEY = "support-guest-name"
const GUEST_EMAIL_KEY = "support-guest-email"
const GUEST_PHONE_KEY = "support-guest-phone"
const CONVERSATION_KEY = "support-conversation-id"

const safeStorage = {
  getItem(key: string) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      // ignore storage failures in private mode
    }
  },
}

export default function SupportWidget() {
  const { user, status } = useCurrentUser()
  const [isMounted, setIsMounted] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [browserSessionId, setBrowserSessionId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null
    let session = safeStorage.getItem(SESSION_KEY)
    if (!session) {
      session = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`
      safeStorage.setItem(SESSION_KEY, session)
    }
    return session
  })
  const [guestUserId, setGuestUserId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null
    return safeStorage.getItem(GUEST_USER_KEY)
  })
  const [guestReferenceNumber, setGuestReferenceNumber] = useState<number | null>(() => {
    if (typeof window === "undefined") return null
    const storedRef = safeStorage.getItem(GUEST_REF_KEY)
    return storedRef ? Number(storedRef) : null
  })
  const [guestName, setGuestName] = useState<string>(() => {
    if (typeof window === "undefined") return ""
    return safeStorage.getItem(GUEST_NAME_KEY) ?? ""
  })
  const [guestEmail, setGuestEmail] = useState<string>(() => {
    if (typeof window === "undefined") return ""
    return safeStorage.getItem(GUEST_EMAIL_KEY) ?? ""
  })
  const [guestPhone, setGuestPhone] = useState<string>(() => {
    if (typeof window === "undefined") return ""
    return safeStorage.getItem(GUEST_PHONE_KEY) ?? ""
  })
  // Never restore conversationId from localStorage on first paint — stale IDs
  // (after DB reset) cause ChatWindow to GET/POST 404 before server sync.
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const creatingRef = useRef(false)
  const handleInvalidConversationRef = useRef<() => void>(() => {})

  useEffect(() => {
    setIsMounted(true)
    // Drop any leftover conversation id from a previous DB/session so ChatWindow
    // never mounts against a deleted conversation on first paint.
    try {
      localStorage.removeItem(CONVERSATION_KEY)
    } catch {
      // ignore
    }
  }, [])

  const authenticatedCustomer = isMounted && status === "authenticated" && user?.role === "CUSTOMER"
  const guestInfoComplete = authenticatedCustomer || (
    guestName.trim().length > 0 &&
    guestEmail.trim().length > 0 &&
    guestPhone.trim().length > 0
  )

  // Hide widget for agents and admins - only check after hydration
  const isAgentOrAdmin = isMounted && status === "authenticated" && (user?.role === "AGENT" || user?.role === "ADMIN")

  const generateSessionId = () =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`

  const ensureBrowserSessionId = () => {
    if (browserSessionId) return browserSessionId

    if (typeof window === "undefined") return null

    let session = safeStorage.getItem(SESSION_KEY)
    if (!session) {
      session = generateSessionId()
      safeStorage.setItem(SESSION_KEY, session)
    }

    setBrowserSessionId(session)
    return session
  }

  const clearConversation = () => {
    try {
      localStorage.removeItem(CONVERSATION_KEY)
    } catch {
      // ignore
    }
    setConversationId(null)
  }

  const createConversation = async () => {
    if (creatingRef.current) return

    const sessionId = ensureBrowserSessionId()
    if (!sessionId) {
      setError("Unable to initialize chat session.")
      return
    }

    creatingRef.current = true
    setBrowserSessionId(sessionId)
    setLoading(true)
    setError(null)
    // Hide ChatWindow until API returns a valid conversation id.
    setConversationId(null)

    try {
      const payload: {
        browserSessionId: string
        guestUserId?: string
        name?: string
        email?: string
        phoneNumber?: string
      } = {
        browserSessionId: sessionId,
      }
      if (guestUserId) {
        payload.guestUserId = guestUserId
      }
      if (guestName.trim()) {
        payload.name = guestName.trim()
      }
      if (guestEmail.trim()) {
        payload.email = guestEmail.trim()
      }
      if (guestPhone.trim()) {
        payload.phoneNumber = guestPhone.trim()
      }

      const response = await fetch("/api/conversation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const body = await response.json().catch(() => null)
        const serverError = typeof body?.error === "string"
          ? body.error
          : body?.error ? JSON.stringify(body.error) : null

        setError(serverError || "Unable to start chat")
        return
      }

      const data = await response.json()
      const nextGuestUserId = data.guestUserId
      const nextRef = data.guestReferenceNumber as number | undefined
      const nextConversationId = data.conversation?.id

      if (nextGuestUserId) {
        safeStorage.setItem(GUEST_USER_KEY, nextGuestUserId)
        setGuestUserId(nextGuestUserId)
      }
      if (nextRef != null) {
        safeStorage.setItem(GUEST_REF_KEY, String(nextRef))
        setGuestReferenceNumber(nextRef)
      }
      if (guestName.trim()) {
        safeStorage.setItem(GUEST_NAME_KEY, guestName.trim())
      }
      if (guestEmail.trim()) {
        safeStorage.setItem(GUEST_EMAIL_KEY, guestEmail.trim())
      }
      if (guestPhone.trim()) {
        safeStorage.setItem(GUEST_PHONE_KEY, guestPhone.trim())
      }
      if (nextConversationId) {
        safeStorage.setItem(CONVERSATION_KEY, nextConversationId)
        setConversationId(nextConversationId)
      }
    } catch (error) {
      setError("Unable to start chat")
      console.error(error)
    } finally {
      creatingRef.current = false
      setLoading(false)
    }
  }

  const openChat = async () => {
    setIsOpen(true)
    // Always sync with server so stale localStorage conversation IDs
    // (from DB resets / other accounts) are replaced with a valid one.
    if (guestInfoComplete) {
      await createConversation()
    }
  }

  useEffect(() => {
    handleInvalidConversationRef.current = () => {
      clearConversation()
      if (guestInfoComplete) {
        void createConversation()
      }
    }
  })

  // Don't render widget for agents/admins or before client hydration
  if (!isMounted || isAgentOrAdmin) {
    return null
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
      {isOpen ? (
        <div className="flex h-[calc(100vh-120px)] w-[420px] flex-col overflow-hidden rounded-[2rem] bg-white shadow-2xl ring-1 ring-slate-200">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">Customer support</p>
              <p className="text-xs text-slate-500">Start a chat with our support team.</p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <span className="sr-only">Close chat</span>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path fillRule="evenodd" d="M4.28 4.28a.75.75 0 011.06 0L10 8.94l4.66-4.66a.75.75 0 111.06 1.06L11.06 10l4.66 4.66a.75.75 0 11-1.06 1.06L10 11.06l-4.66 4.66a.75.75 0 11-1.06-1.06L8.94 10 4.28 5.34a.75.75 0 010-1.06z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-1 py-5">
            {error ? <div className="mb-4 rounded-3xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
            
            {conversationId && guestInfoComplete ? (
              <ChatWindow 
              setIsOpen={setIsOpen}
                conversationId={conversationId}
                currentUserId={user?.id ?? guestUserId ?? ""}

                guestUserId={
                  authenticatedCustomer
                    ? undefined
                    : guestUserId || undefined
                }
                guestReferenceNumber={guestReferenceNumber}
                headerTitle="Customer support"
                showLogout={false}
                variant="modal"
                onConversationInvalid={() => handleInvalidConversationRef.current()}
              />
            ) : loading ? (
              <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
                Starting chat…
              </div>
            ) : (
              <div className="space-y-4 bg-slate-50 p-5 border border-slate-200 rounded-3xl">
                <p className="text-sm text-slate-600">
                  {authenticatedCustomer
                    ? "You are signed in. Start a conversation with support."
                    : "To start chatting with support, please enter your name, email, and phone number."}
                </p>
                {!authenticatedCustomer ? (
                  <div className="space-y-4 rounded-3xl bg-slate-50 p-4 shadow-sm">
                    <label className="block text-sm font-medium text-slate-700">
                      Name
                      <input
                        type="text"
                        value={guestName}
                        onChange={(event) => setGuestName(event.target.value)}
                        placeholder="Your name"
                        className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
                      />
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      Email
                      <input
                        type="email"
                        value={guestEmail}
                        onChange={(event) => setGuestEmail(event.target.value)}
                        placeholder="you@example.com"
                        className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
                      />
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      Phone
                      <input
                        type="tel"
                        value={guestPhone}
                        onChange={(event) => setGuestPhone(event.target.value)}
                        placeholder="(123) 456-7890"
                        className="mt-2 w-full rounded-3xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
                      />
                    </label>
                  </div>
                ) : null}
                <button
                  onClick={createConversation}
                  disabled={loading || !guestInfoComplete}
                  className="w-full rounded-3xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Starting chat…" : "Start chat"}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <button
          onClick={openChat}
          data-chat-button
          className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-600 text-white shadow-2xl transition hover:bg-blue-700"
        >
          Chat
        </button>
      )}
    </div>
  )
}
