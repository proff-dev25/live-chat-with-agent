/** Parses boolean env flags used by client chat UI. */
function envFlag(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value === "") return defaultValue;
  return value === "true" || value === "1";
}

export const chatConfig = {
  /**
   * When true, guest/client UI shows own sent messages as "viewed" immediately.
   * Agent unread counts and DB read receipts are unaffected.
   */
  clientTreatOwnMessagesAsViewed: envFlag(
    process.env.NEXT_PUBLIC_CHAT_CLIENT_AUTO_VIEW_OWN_MESSAGES,
    true
  ),
} as const;
