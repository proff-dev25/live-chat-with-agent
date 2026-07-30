"use client"

type ChatComposerProps = {
  messageText: string
  onMessageTextChange: (value: string) => void
  attachment: File | null
  attachmentError: string | null
  sending: boolean
  messageCount: number
  viewerIsCustomer: boolean
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
  onFileSelection: (event: React.ChangeEvent<HTMLInputElement>) => void
  onRemoveAttachment: () => void
  onTypingActivity: () => void
  onStopTyping: () => void
}

export default function ChatComposer({
  messageText,
  onMessageTextChange,
  attachment,
  attachmentError,
  sending,
  messageCount,
  viewerIsCustomer,
  onSubmit,
  onFileSelection,
  onRemoveAttachment,
  onTypingActivity,
  onStopTyping,
}: ChatComposerProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-3 rounded-b-[32px] bg-white px-5 py-4 border-t border-slate-200 shadow-inner"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-blue-400 hover:text-blue-700">
          Attach file
          <input type="file" onChange={onFileSelection} className="hidden" />
        </label>
        <input
          value={messageText}
          onChange={(e) => onMessageTextChange(e.target.value)}
          onKeyDown={onTypingActivity}
          onBlur={onStopTyping}
          placeholder="Type a message..."
          className="flex-1 rounded-full border border-slate-300 bg-white px-5 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
        />
        <button
          type="submit"
          disabled={sending || (!messageText.trim() && !attachment)}
          className="inline-flex items-center justify-center rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {sending
            ? "Sending…"
            : viewerIsCustomer && messageCount === 0
              ? "Request Agent"
              : "Send"}
        </button>
      </div>
      {attachment ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <div>
            <div className="font-semibold">Attached file</div>
            <div>{attachment.name}</div>
            <div className="text-xs text-slate-500">
              {(attachment.size / 1024).toFixed(1)} KB
            </div>
          </div>
          <button
            type="button"
            onClick={onRemoveAttachment}
            className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-red-600 ring-1 ring-red-100 transition hover:bg-red-50"
          >
            Remove
          </button>
        </div>
      ) : null}
      {attachmentError ? (
        <div className="rounded-3xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {attachmentError}
        </div>
      ) : null}
      <p className="text-xs text-slate-500">Drafts are saved locally while you type.</p>
    </form>
  )
}
