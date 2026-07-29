"use client";

/** Animated three-dot typing indicator (no text). */
export default function TypingIndicator() {
  return (
    <div className="flex justify-start" aria-label="Someone is typing" role="status">
      <div className="flex items-center gap-1.5 rounded-3xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:0ms]" />
        <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:150ms]" />
        <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:300ms]" />
      </div>
    </div>
  );
}
