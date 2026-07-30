"use client"

import DateTime from "@/components/DateTime"
import MessageStatusIcon, { resolveMessageStatus } from "@/components/MessageStatusIcon"
import { getSenderLabel } from "@/components/chat/getSenderLabel"
import type { ChatMessage } from "@/components/chat/types"

type MessageBubbleProps = {
  message: ChatMessage
  currentUserId: string
  viewerIsCustomer: boolean
  peerLastReadAt: string | null
}

export default function MessageBubble({
  message,
  currentUserId,
  viewerIsCustomer,
  peerLastReadAt,
}: MessageBubbleProps) {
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
    <div className={`flex ${alignEnd ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-[24px] border p-4 shadow-sm ${
          alignEnd
            ? "bg-[#dcf8c6] text-slate-900 border-[#cbe7b6]"
            : "bg-white text-slate-900 border-slate-200"
        }`}
      >
        <div className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
          {getSenderLabel(message, isMe, viewerIsCustomer)} • {message.sender.role}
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
}
