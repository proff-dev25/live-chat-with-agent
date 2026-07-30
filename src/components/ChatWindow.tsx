"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { socket } from "@/lib/socket"
import LogoutButton from "@/components/LogoutButton"
import DateTime from "./DateTime"
import TypingIndicator from "./TypingIndicator"
import MessageStatusIcon, { resolveMessageStatus } from "./MessageStatusIcon"
import { formatGuestRefText } from "@/lib/guest-display"

interface Message {
  id: string
  body: string
  senderId: string
  createdAt: string
  status?: string
  attachmentStorageKey?: string | null
  attachmentName?: string | null
  attachmentSize?: number | null
  attachmentMime?: string | null
  sender: {
    name: string | null
    role: string
    email?: string | null
    phoneNumber?: string | null
    guestReferenceNumber?: number | null
  }
}

type MessagesResponse = {
  messages: Message[]
  peerLastReadAt: string | null
}

export default function ChatWindow({
  conversationId,
  setIsOpen,
  currentUserId,
  guestUserId,
  guestReferenceNumber,
  headerTitle,
  showLogout = true,
  variant = "page",
  readOnly = false,
  onFirstMessageSent,
  onConversationInvalid,
}: {
  setIsOpen?: (open: boolean) => void
  conversationId: string
  currentUserId: string
  guestUserId?: string
  guestReferenceNumber?: number | null
  headerTitle: string
  showLogout?: boolean
  variant?: "page" | "modal"
  readOnly?: boolean
  onFirstMessageSent?: () => void
  onConversationInvalid?: () => void
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(null)
  const [messageText, setMessageText] = useState("")
  const [attachment, setAttachment] = useState<File | null>(null)
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({})
  const scrollRef = useRef<HTMLDivElement>(null)
  const stopTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onConversationInvalidRef = useRef(onConversationInvalid)
  const draftKey = `chat-draft:${conversationId}`
  const cacheKey = `chat-cache:${conversationId}`
  const viewerIsCustomer = Boolean(guestUserId)

  useEffect(() => {
    onConversationInvalidRef.current = onConversationInvalid
  }, [onConversationInvalid])

  const scrollToBottom = useCallback((force = false) => {
    const el = scrollRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (force || nearBottom || variant === "modal") {
      el.scrollTop = el.scrollHeight
    }
  }, [variant])

  const markConversationRead = useCallback(async () => {
    if (!conversationId || !currentUserId) return
    try {
      const body = guestUserId ? JSON.stringify({ guestUserId }) : "{}"
      await fetch(`/api/conversation/${conversationId}/read`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
      })
    } catch (error) {
      console.error("Failed to mark conversation read:", error)
    }
  }, [conversationId, currentUserId, guestUserId])

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!conversationId || typeof window === "undefined") return

    const savedDraft = localStorage.getItem(draftKey)
    if (savedDraft) setMessageText(savedDraft)

    const cached = localStorage.getItem(cacheKey)
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as MessagesResponse | Message[]
        if (Array.isArray(parsed)) {
          setMessages(parsed)
        } else {
          setMessages(parsed.messages ?? [])
          setPeerLastReadAt(parsed.peerLastReadAt ?? null)
        }
      } catch {
        // ignore invalid cache
      }
    }
  }, [conversationId, draftKey, cacheKey])
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!conversationId || typeof window === "undefined") return
    localStorage.setItem(draftKey, messageText)
  }, [conversationId, draftKey, messageText])

  useEffect(() => {
    if (!conversationId) return

    const loadMessages = async () => {
      setLoading(true)
      try {
        const query = guestUserId ? `?guestUserId=${encodeURIComponent(guestUserId)}` : ""
        const res = await fetch(`/api/messages/${conversationId}${query}`)
        if (res.status === 404) {
          if (typeof window !== "undefined") {
            localStorage.removeItem(cacheKey)
            localStorage.removeItem(draftKey)
            const storedId = localStorage.getItem("support-conversation-id")
            if (storedId === conversationId) {
              localStorage.removeItem("support-conversation-id")
            }
          }
          setMessages([])
          onConversationInvalidRef.current?.()
          return
        }
        if (!res.ok) return
        const data = (await res.json()) as MessagesResponse
        setMessages(data.messages)
        setPeerLastReadAt(data.peerLastReadAt)
        if (typeof window !== "undefined") {
          localStorage.setItem(cacheKey, JSON.stringify(data))
        }
        await markConversationRead()
      } catch (error) {
        console.error("Failed to load messages:", error)
      } finally {
        setLoading(false)
      }
    }

    loadMessages()
  }, [conversationId, cacheKey, draftKey, guestUserId, markConversationRead])

  useEffect(() => {
    if (!conversationId || typeof window === "undefined") return
    localStorage.setItem(cacheKey, JSON.stringify({ messages, peerLastReadAt }))
  }, [conversationId, cacheKey, messages, peerLastReadAt])

  useEffect(() => {
    if (!conversationId) return

    const joinConversation = () => {
      socket.emit("join-conversation", conversationId)
    }

    if (socket.connected) {
      joinConversation()
    }

    socket.on("connect", joinConversation)

    const handleMessage = (msg: Message) => {
      setMessages((prev) => {
        if (prev.some((item) => item.id === msg.id)) return prev
        return [...prev, msg]
      })
      if (msg.senderId !== currentUserId) {
        markConversationRead()
      }
    }

    const leaveConversation = () => {
      socket.emit("leave-conversation", conversationId)
    }

    const handleTyping = (payload: { senderId: string }) => {
      if (payload.senderId === currentUserId) return
      setTypingUsers((prev) => ({ ...prev, [payload.senderId]: true }))
      window.setTimeout(() => {
        setTypingUsers((prev) => {
          const next = { ...prev }
          delete next[payload.senderId]
          return next
        })
      }, 1500)
    }

    const handleStopTyping = (payload: { senderId: string }) => {
      setTypingUsers((prev) => {
        const next = { ...prev }
        delete next[payload.senderId]
        return next
      })
    }

    const handleConversationRead = (payload: {
      conversationId: string
      userId: string
      readAt: string
    }) => {
      if (payload.conversationId !== conversationId) return
      if (payload.userId === currentUserId) return
      setPeerLastReadAt(payload.readAt)
    }

    socket.on("receive-message", handleMessage)
    socket.on("typing", handleTyping)
    socket.on("stop-typing", handleStopTyping)
    socket.on("conversation-read", handleConversationRead)

    return () => {
      socket.off("connect", joinConversation)
      socket.off("receive-message", handleMessage)
      socket.off("typing", handleTyping)
      socket.off("stop-typing", handleStopTyping)
      socket.off("conversation-read", handleConversationRead)
      leaveConversation()
    }
  }, [conversationId, currentUserId, markConversationRead])

  useEffect(() => {
    scrollToBottom()
  }, [messages, typingUsers, scrollToBottom])

  const getSenderLabel = (message: Message, isMe: boolean) => {
    if (isMe && viewerIsCustomer) return "You"
    if (message.sender.role === "BOT") return message.sender.name || "Support Bot"
    if (message.sender.name && message.sender.email && message.sender.phoneNumber)
      return `${message.sender.name} (${message.sender.email} · ${message.sender.phoneNumber})`
    if (message.sender.name && message.sender.email) return `${message.sender.name} (${message.sender.email})`
    if (message.sender.name && message.sender.phoneNumber) return `${message.sender.name} (${message.sender.phoneNumber})`
    if (message.sender.name) return message.sender.name
    if (message.sender.email) return message.sender.email
    if (message.sender.role === "AGENT" || message.sender.role === "ADMIN") return "Support"
    return "Guest"
  }

  const handleTypingActivity = () => {
    if (!conversationId || !currentUserId) return
    socket.emit("typing", { conversationId, senderId: currentUserId })

    if (stopTypingTimeoutRef.current) clearTimeout(stopTypingTimeoutRef.current)
    stopTypingTimeoutRef.current = setTimeout(() => {
      socket.emit("stop-typing", { conversationId, senderId: currentUserId })
    }, 2000)
  }

  const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024

  const handleFileSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    setAttachmentError(null)
    const file = event.target.files?.[0] ?? null

    if (file && file.size > MAX_ATTACHMENT_BYTES) {
      setAttachment(null)
      setAttachmentError("Selected file is too large. Maximum 100 MB.")
      return
    }

    setAttachment(file)
  }

  const handleRemoveAttachment = () => {
    setAttachment(null)
    setAttachmentError(null)
  }

  const sendMessage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = messageText.trim()
    if ((!trimmed && !attachment) || !conversationId || !currentUserId) return

    setSending(true)
    setMessageText("")
    setAttachment(null)
    setAttachmentError(null)
    localStorage.removeItem(draftKey)

    const optimisticId = `pending-${Date.now()}`
    const optimisticMessage: Message = {
      id: optimisticId,
      body: trimmed,
      senderId: currentUserId,
      createdAt: new Date().toISOString(),
      status: "SENT",
      attachmentName: attachment?.name ?? null,
      attachmentSize: attachment?.size ?? null,
      attachmentMime: attachment?.type ?? null,
      sender: { name: viewerIsCustomer ? null : "You", role: "CUSTOMER" },
    }

    setMessages((prev) => [...prev, optimisticMessage])

    try {
      const bodyData = new FormData()
      bodyData.append("conversationId", conversationId)
      bodyData.append("body", trimmed)
      if (guestUserId) {
        bodyData.append("guestUserId", guestUserId)
      }
      if (attachment) {
        bodyData.append("attachment", attachment)
      }

      const res = await fetch("/api/messages", {
        method: "POST",
        body: bodyData,
      })

      if (!res.ok) {
        if (res.status === 404) {
          onConversationInvalidRef.current?.()
        }
        setMessages((prev) =>
          prev.map((m) => (m.id === optimisticId ? { ...m, status: "FAILED" } : m))
        )
        return
      }

      const savedMessage = (await res.json()) as Message
      const firstMessage = messages.length === 0
      setMessages((prev) => {
        const next = prev.map((m) => (m.id === optimisticId ? savedMessage : m))
        return next.filter((message, index) =>
          next.findIndex((item) => item.id === message.id) === index
        )
      })
      if (firstMessage) {
        onFirstMessageSent?.()
      }
    } catch (error) {
      console.error("Failed to send message:", error)
      setMessages((prev) =>
        prev.map((m) => (m.id === optimisticId ? { ...m, status: "FAILED" } : m))
      )
    } finally {
      setSending(false)
    }
  }

  const scrollAreaClass =
    variant === "modal"
      ? "min-h-[200px] flex-1 overflow-y-auto px-5 py-4 space-y-4"
      : "min-h-[297px] max-h-[calc(100vh-860px)] overflow-y-auto px-5 py-4 space-y-4"

  const rootClass =
    variant === "modal"
      ? "mx-auto flex max-w-4xl flex-1 flex-col min-h-0 rounded-4xl border border-slate-200 bg-[#eef3f7] shadow-xl"
      : "mx-auto flex max-w-4xl flex-col rounded-4xl border border-slate-200 bg-[#eef3f7] shadow-xl"

  return (
    <div className={rootClass}>
      {/* Header: render only when not embedded in an external modal header */}
      {!(variant === "modal" && setIsOpen) ? (
        <div className="rounded-t-[32px] bg-white px-5 py-4 border-b border-slate-200">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs uppercase tracking-[0.28em] text-slate-500">{headerTitle}</div>
              {viewerIsCustomer ? (
                <>
                  <h2 className="mt-2 text-lg font-semibold text-slate-900">You</h2>
                  {guestReferenceNumber != null ? (
                    <p className="text-xs text-slate-400">{formatGuestRefText(guestReferenceNumber)}</p>
                  ) : null}
                </>
              ) : (
                <h2 className="mt-2 text-lg font-semibold text-slate-900">Live support chat</h2>
              )}
              <p className="text-sm text-slate-500">Messages are saved automatically and will stay on reload.</p>
            </div>
            <div className="flex items-center gap-3">
              {showLogout ? <LogoutButton /> : null}
            </div>
          </div>
        </div>
      ) : null}

      <div ref={scrollRef} className={scrollAreaClass}>
        {loading ? (
          <div className="text-center text-sm text-slate-500">Loading messages…</div>
        ) : messages.length === 0 ? (
          <div className="rounded-3xl bg-white p-6 text-center text-slate-600 shadow-sm">
            No messages yet. Start the conversation with your first message.
          </div>
        ) : (
          messages.map((message) => {
            const isMe = message.senderId === currentUserId
            const alignEnd = viewerIsCustomer
              ? isMe
              : message.sender.role !== "CUSTOMER"
            const status = resolveMessageStatus({
              deliveryStatus: message.status,
              createdAt: message.createdAt,
              peerLastReadAt,
              isOwnMessage: isMe,
              viewerIsCustomer,
            })
            return (
              <div key={message?.id} className={`flex ${alignEnd ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-[24px] border p-4 shadow-sm ${alignEnd
                      ? "bg-[#dcf8c6] text-slate-900 border-[#cbe7b6]"
                      : "bg-white text-slate-900 border-slate-200"
                    }`}
                >
                  <div className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    {getSenderLabel(message, isMe)} • {message.sender.role}
                  </div>
                  {message.body ? (
                    <div className="whitespace-pre-wrap text-sm leading-7">{message.body}</div>
                  ) : null}
                  {message.attachmentName ? (
                    <div className="mt-3 rounded-3xl bg-slate-100 p-3 text-sm text-slate-900">
                      <div className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                        Attachment
                      </div>
                      <a
                        href={`/api/files/${encodeURIComponent(message.attachmentStorageKey ?? "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-blue-600 underline"
                      >
                        {message.attachmentName}
                      </a>
                      {message.attachmentSize ? (
                        <div className="mt-1 text-xs text-slate-500">
                          {(message.attachmentSize / 1024).toFixed(1)} KB
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] uppercase tracking-[0.16em] text-slate-500">
                    <DateTime date={message.createdAt} showDate={false} />
                    {status ? <MessageStatusIcon status={status} /> : null}
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {Object.keys(typingUsers).length > 0 ? (
        <div className="px-5 pb-2">
          <TypingIndicator />
        </div>
      ) : null}

      {readOnly ? (
        <div className="rounded-b-[32px] border-t border-slate-200 bg-slate-50 px-5 py-4 text-center text-sm text-slate-600">
          This conversation is archived. Reopen it to send new messages.
        </div>
      ) : (
        <form
          onSubmit={sendMessage}
          className="flex flex-col gap-3 rounded-b-[32px] bg-white px-5 py-4 border-t border-slate-200 shadow-inner"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-blue-400 hover:text-blue-700">
              Attach file
              <input
                type="file"
                onChange={handleFileSelection}
                className="hidden"
              />
            </label>
            <input
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={handleTypingActivity}
              onBlur={() => {
                if (conversationId && currentUserId) {
                  socket.emit("stop-typing", { conversationId, senderId: currentUserId })
                }
              }}
              placeholder="Type a message..."
              className="flex-1 rounded-full border border-slate-300 bg-white px-5 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
            />
            <button
              type="submit"
              disabled={sending || (!messageText.trim() && !attachment)}
              className="inline-flex items-center justify-center rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {sending ? "Sending…" : viewerIsCustomer && messages.length === 0 ? "Request Agent" : "Send"}
            </button>
          </div>
          {attachment ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <div>
                <div className="font-semibold">Attached file</div>
                <div>{attachment.name}</div>
                <div className="text-xs text-slate-500">{(attachment.size / 1024).toFixed(1)} KB</div>
              </div>
              <button
                type="button"
                onClick={handleRemoveAttachment}
                className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-red-600 ring-1 ring-red-100 transition hover:bg-red-50"
              >
                Remove
              </button>
            </div>
          ) : null}
          {attachmentError ? (
            <div className="rounded-3xl bg-red-50 px-4 py-3 text-sm text-red-700">{attachmentError}</div>
          ) : null}
          <p className="text-xs text-slate-500">Drafts are saved locally while you type.</p>
        </form>
      )}
    </div>
  )
}

