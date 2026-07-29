/** Public User fields safe to return in API/socket payloads (never include password). */
export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  image: true,
  role: true,
  phoneNumber: true,
  guestReferenceNumber: true,
} as const

export const conversationParticipantInclude = {
  participants: {
    include: {
      user: { select: publicUserSelect },
    },
  },
  assignedAgent: { select: publicUserSelect },
} as const
