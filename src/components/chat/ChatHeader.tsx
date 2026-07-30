"use client"

import LogoutButton from "@/components/LogoutButton"
import { formatGuestRefText } from "@/lib/guest-display"

type ChatHeaderProps = {
  headerTitle: string
  viewerIsCustomer: boolean
  guestReferenceNumber?: number | null
  showLogout: boolean
}

export default function ChatHeader({
  headerTitle,
  viewerIsCustomer,
  guestReferenceNumber,
  showLogout,
}: ChatHeaderProps) {
  return (
    <div className="rounded-t-[32px] bg-white px-5 py-4 border-b border-slate-200">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs uppercase tracking-[0.28em] text-slate-500">
            {headerTitle}
          </div>
          {viewerIsCustomer ? (
            <>
              <h2 className="mt-2 text-lg font-semibold text-slate-900">You</h2>
              {guestReferenceNumber != null ? (
                <p className="text-xs text-slate-400">
                  {formatGuestRefText(guestReferenceNumber)}
                </p>
              ) : null}
            </>
          ) : (
            <h2 className="mt-2 text-lg font-semibold text-slate-900">
              Live support chat
            </h2>
          )}
          <p className="text-sm text-slate-500">
            Messages are saved automatically and will stay on reload.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {showLogout ? <LogoutButton /> : null}
        </div>
      </div>
    </div>
  )
}
