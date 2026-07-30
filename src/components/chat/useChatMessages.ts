"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { ChatMessage, MessagesResponse } from "@/components/chat/types"

const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024

type UseChatMessagesArgs = {
  conversationId: string
  currentUserId: string
  guestUserId?: string
  viewerIsCustomer: boolean
  onFirstMessageSent?: () => void
  onConversationInvalid?: () => void
}

export function useChatMessages({
  conversationId,
  currentUserId,
  guestUserId,
  viewerIsCustomer,
  onFirstMessageSent,
  onConversationInvalid,
}: UseChatMessagesArgs) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(null)
  const [messageText, setMessageText] = useState("")
  const [attachment, setAttachment] = useState<File | null>(null)
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)

  const onConversationInvalidRef = useRef(onConversationInvalid)
  const draftKey = `chat-draft:${conversationId}`
  const cacheKey = `chat-cache:${conversationId}`

  useEffect(() => {
    onConversationInvalidRef.current = onConversationInvalid
  }, [onConversationInvalid])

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
        const parsed = JSON.parse(cached) as MessagesResponse | ChatMessage[]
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
    const optimisticMessage: ChatMessage = {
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

      const savedMessage = (await res.json()) as ChatMessage
      const firstMessage = messages.length === 0
      setMessages((prev) => {
        const next = prev.map((m) => (m.id === optimisticId ? savedMessage : m))
        return next.filter(
          (message, index) => next.findIndex((item) => item.id === message.id) === index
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

  return {
    messages,
    setMessages,
    peerLastReadAt,
    setPeerLastReadAt,
    messageText,
    setMessageText,
    attachment,
    attachmentError,
    loading,
    sending,
    markConversationRead,
    handleFileSelection,
    handleRemoveAttachment,
    sendMessage,
  }
}
