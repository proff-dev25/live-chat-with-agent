type FaqRule = {
  patterns: RegExp[]
  reply: string
}

const FAQ_RULES: FaqRule[] = [
  {
    patterns: [/\b(hi|hello|hey|good\s*(morning|afternoon|evening))\b/i],
    reply:
      "Hello! Thanks for reaching out. How can I help you today? An agent can also join this chat if you need a person.",
  },
  {
    patterns: [/\b(hours?|open|opening|close|closing|schedule)\b/i],
    reply:
      "Our support team is generally available during business hours. Leave a message anytime and an agent will follow up as soon as possible.",
  },
  {
    patterns: [/\b(price|pricing|cost|fee|subscription|plan)\b/i],
    reply:
      "I can help with general pricing questions. Share what you are looking for, or wait for an agent for account-specific details.",
  },
  {
    patterns: [/\b(human|agent|person|representative|support)\b/i],
    reply:
      "Sure — a human agent can take this chat. Please stay online; someone from the team will join shortly.",
  },
  {
    patterns: [/\b(thank|thanks|thx)\b/i],
    reply: "You're welcome! Let me know if there is anything else I can help with.",
  },
  {
    patterns: [/\b(bye|goodbye|see you)\b/i],
    reply: "Goodbye! Feel free to message us again anytime.",
  },
]

const DEFAULT_REPLY =
  "Thanks for your message. I'm the automated assistant. An agent can also join to help — feel free to share more details about what you need."

/**
 * Simple FAQ / canned replier. Swap this module later for an LLM without
 * changing the message pipeline.
 */
export function generateBotReply(customerText: string): string {
  const text = customerText.trim()
  if (!text) {
    return DEFAULT_REPLY
  }

  for (const rule of FAQ_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) {
      return rule.reply
    }
  }

  return DEFAULT_REPLY
}
