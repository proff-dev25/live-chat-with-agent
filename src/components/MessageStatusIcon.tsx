"use client";

import { chatConfig } from "@/config/chat";

export type MessageStatus = "failed" | "sent" | "viewed";

type Props = {
  status: MessageStatus;
  className?: string;
};

/** Delivery/read icon shown on the sender's own message bubbles. */
export default function MessageStatusIcon({ status, className = "" }: Props) {
  if (status === "failed") {
    return (
      <span
        className={`inline-flex text-red-500 ${className}`}
        title="Failed to send"
        aria-label="Failed to send"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4M12 16h.01" />
        </svg>
      </span>
    );
  }

  if (status === "viewed") {
    return (
      <span className={`inline-flex text-blue-600 ${className}`} title="Viewed" aria-label="Viewed">
        <svg width="16" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M20 6L9 17l-5-5" />
          <path d="M15 6l-3 3" />
        </svg>
      </span>
    );
  }

  return (
    <span className={`inline-flex text-slate-400 ${className}`} title="Sent" aria-label="Sent">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M20 6L9 17l-5-5" />
      </svg>
    </span>
  );
}

/** Resolve display status for an outbound message. */
export function resolveMessageStatus({
  deliveryStatus,
  createdAt,
  peerLastReadAt,
  isOwnMessage,
  viewerIsCustomer,
}: {
  deliveryStatus?: string;
  createdAt: string;
  peerLastReadAt?: string | null;
  isOwnMessage: boolean;
  viewerIsCustomer: boolean;
}): MessageStatus | null {
  if (!isOwnMessage) return null;
  if (deliveryStatus === "FAILED") return "failed";

  if (
    chatConfig.clientTreatOwnMessagesAsViewed &&
    viewerIsCustomer
  ) {
    return "viewed";
  }

  if (peerLastReadAt && new Date(peerLastReadAt) >= new Date(createdAt)) {
    return "viewed";
  }

  return "sent";
}
