"use client"

import { useCallback, useEffect, useRef } from "react"
import TypingIndicator from "@/components/TypingIndicator"
import ChatComposer from "@/components/chat/ChatComposer"
import ChatHeader from "@/components/chat/ChatHeader"
import MessageBubble from "@/components/chat/MessageBubble"
import type { ChatWindowVariant } from "@/components/chat/types"
import { useChatMessages } from "@/components/chat/useChatMessages"
import { useChatSocket } from "@/components/chat/useChatSocket"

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
  variant?: ChatWindowVariant
  readOnly?: boolean
  onFirstMessageSent?: () => void
  onConversationInvalid?: () => void
}) {
  const viewerIsCustomer = Boolean(guestUserId)
  const scrollRef = useRef<HTMLDivElement>(null)

  const {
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
  } = useChatMessages({
    conversationId,
    currentUserId,
    guestUserId,
    viewerIsCustomer,
    onFirstMessageSent,
    onConversationInvalid,
  })

  const { typingUsers, handleTypingActivity, emitStopTyping } = useChatSocket({
    conversationId,
    currentUserId,
    setMessages,
    setPeerLastReadAt,
    markConversationRead,
  })

  const scrollToBottom = useCallback(
    (force = false) => {
      const el = scrollRef.current
      if (!el) return
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
      if (force || nearBottom || variant === "modal") {
        el.scrollTop = el.scrollHeight
      }
    },
    [variant]
  )

  useEffect(() => {
    scrollToBottom()
  }, [messages, typingUsers, scrollToBottom])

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
        <ChatHeader
          headerTitle={headerTitle}
          viewerIsCustomer={viewerIsCustomer}
          guestReferenceNumber={guestReferenceNumber}
          showLogout={showLogout}
        />
      ) : null}

      <div ref={scrollRef} className={scrollAreaClass}>
        {loading ? (
          <div className="text-center text-sm text-slate-500">Loading messages…</div>
        ) : messages.length === 0 ? (
          <div className="rounded-3xl bg-white p-6 text-center text-slate-600 shadow-sm">
            No messages yet. Start the conversation with your first message.
          </div>
        ) : (
          messages.map((message) => (
            <MessageBubble
              key={message?.id}
              message={message}
              currentUserId={currentUserId}
              viewerIsCustomer={viewerIsCustomer}
              peerLastReadAt={peerLastReadAt}
            />
          ))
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
        <ChatComposer
          messageText={messageText}
          onMessageTextChange={setMessageText}
          attachment={attachment}
          attachmentError={attachmentError}
          sending={sending}
          messageCount={messages.length}
          viewerIsCustomer={viewerIsCustomer}
          onSubmit={sendMessage}
          onFileSelection={handleFileSelection}
          onRemoveAttachment={handleRemoveAttachment}
          onTypingActivity={handleTypingActivity}
          onStopTyping={emitStopTyping}
        />
      )}
    </div>
  )
}
