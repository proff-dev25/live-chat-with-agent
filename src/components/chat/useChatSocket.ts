"use client"

import { useEffect, useRef, useState } from "react"
import { socket } from "@/lib/socket"
import type { ChatMessage } from "@/components/chat/types"

type UseChatSocketArgs = {
  conversationId: string
  currentUserId: string
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>
  setPeerLastReadAt: React.Dispatch<React.SetStateAction<string | null>>
  markConversationRead: () => Promise<void>
}

export function useChatSocket({
  conversationId,
  currentUserId,
  setMessages,
  setPeerLastReadAt,
  markConversationRead,
}: UseChatSocketArgs) {
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({})
  const stopTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!conversationId) return

    const joinConversation = () => {
      socket.emit("join-conversation", conversationId)
    }

    if (socket.connected) {
      joinConversation()
    }

    socket.on("connect", joinConversation)

    const handleMessage = (msg: ChatMessage) => {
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
  }, [
    conversationId,
    currentUserId,
    markConversationRead,
    setMessages,
    setPeerLastReadAt,
  ])

  const handleTypingActivity = () => {
    if (!conversationId || !currentUserId) return
    socket.emit("typing", { conversationId, senderId: currentUserId })

    if (stopTypingTimeoutRef.current) clearTimeout(stopTypingTimeoutRef.current)
    stopTypingTimeoutRef.current = setTimeout(() => {
      socket.emit("stop-typing", { conversationId, senderId: currentUserId })
    }, 2000)
  }

  const emitStopTyping = () => {
    if (conversationId && currentUserId) {
      socket.emit("stop-typing", { conversationId, senderId: currentUserId })
    }
  }

  return {
    typingUsers,
    handleTypingActivity,
    emitStopTyping,
  }
}
