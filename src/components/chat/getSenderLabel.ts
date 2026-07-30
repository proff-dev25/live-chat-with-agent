import type { ChatMessage } from "@/components/chat/types"

/** Display label above a message bubble (You / Bot / Support / Guest / contact). */
export function getSenderLabel(
  message: ChatMessage,
  isMe: boolean,
  viewerIsCustomer: boolean
): string {
  if (isMe && viewerIsCustomer) return "You"
  if (message.sender.role === "BOT") return message.sender.name || "Support Bot"
  if (message.sender.name && message.sender.email && message.sender.phoneNumber) {
    return `${message.sender.name} (${message.sender.email} · ${message.sender.phoneNumber})`
  }
  if (message.sender.name && message.sender.email) {
    return `${message.sender.name} (${message.sender.email})`
  }
  if (message.sender.name && message.sender.phoneNumber) {
    return `${message.sender.name} (${message.sender.phoneNumber})`
  }
  if (message.sender.name) return message.sender.name
  if (message.sender.email) return message.sender.email
  if (message.sender.role === "AGENT" || message.sender.role === "ADMIN") return "Support"
  return "Guest"
}
