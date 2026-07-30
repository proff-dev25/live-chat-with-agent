export type ChatMessage = {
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

export type MessagesResponse = {
  messages: ChatMessage[]
  peerLastReadAt: string | null
}

export type ChatWindowVariant = "page" | "modal"
