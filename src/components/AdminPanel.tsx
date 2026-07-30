"use client"

import { useCallback, useEffect, useState } from "react"
import PaginationControls from "@/components/PaginationControls"
import type { PaginatedResult } from "@/lib/pagination"

type User = {
  id: string
  email: string | null
  name?: string | null
  role: "ADMIN" | "AGENT" | "CUSTOMER"
}

type BotSettings = {
  autoReplyEnabled: boolean
  autoReplyMode: "WAITING_ONLY" | "UNTIL_CLAIMED"
  botDisplayName: string
}

const roleOptions = ["CUSTOMER", "AGENT", "ADMIN"] as const
const PAGE_SIZE = 20

type RoleOption = (typeof roleOptions)[number]

export default function AdminPanel() {
  const [users, setUsers] = useState<User[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [savingUserId, setSavingUserId] = useState<string | null>(null)
  const [pendingRoles, setPendingRoles] = useState<Record<string, RoleOption>>({})
  const [error, setError] = useState<string | null>(null)

  const [botSettings, setBotSettings] = useState<BotSettings | null>(null)
  const [botSettingsLoading, setBotSettingsLoading] = useState(true)
  const [botSettingsSaving, setBotSettingsSaving] = useState(false)
  const [botSettingsMessage, setBotSettingsMessage] = useState<string | null>(null)
  const [draftBotName, setDraftBotName] = useState("Support Bot")
  const [draftAutoReplyEnabled, setDraftAutoReplyEnabled] = useState(false)
  const [draftAutoReplyMode, setDraftAutoReplyMode] =
    useState<BotSettings["autoReplyMode"]>("WAITING_ONLY")

  const loadUsers = useCallback(async (nextPage: number) => {
    setLoading(true)
    setError(null)
    try {
      const usersRes = await fetch(
        `/api/admin/users?page=${nextPage}&pageSize=${PAGE_SIZE}`
      )

      if (!usersRes.ok) {
        throw new Error("Unable to load admin data")
      }

      const data = (await usersRes.json()) as PaginatedResult<User>
      setUsers(data.items)
      setPage(data.page)
      setTotal(data.total)
      setTotalPages(data.totalPages)
    } catch (err) {
      setError("Failed to load admin data. Please refresh.")
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadBotSettings = useCallback(async () => {
    setBotSettingsLoading(true)
    try {
      const res = await fetch("/api/admin/settings")
      if (!res.ok) {
        throw new Error("Unable to load bot settings")
      }
      const data = (await res.json()) as BotSettings
      setBotSettings(data)
      setDraftAutoReplyEnabled(data.autoReplyEnabled)
      setDraftAutoReplyMode(data.autoReplyMode)
      setDraftBotName(data.botDisplayName)
    } catch (err) {
      setError("Failed to load bot settings. Please refresh.")
      console.error(err)
    } finally {
      setBotSettingsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadUsers(1)
    void loadBotSettings()
  }, [loadUsers, loadBotSettings])

  const updateRole = async (userId: string, role: RoleOption) => {
    setError(null)
    setSavingUserId(userId)

    try {
      const res = await fetch("/api/admin/update-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role }),
      })

      if (!res.ok) {
        throw new Error("Unable to update role")
      }

      setUsers((current) =>
        current.map((user) =>
          user.id === userId ? { ...user, role } : user
        )
      )
      setPendingRoles((current) => {
        const next = { ...current }
        delete next[userId]
        return next
      })
    } catch (err) {
      setError("Failed to update role. Try again.")
      console.error(err)
    } finally {
      setSavingUserId(null)
    }
  }

  const saveBotSettings = async () => {
    setBotSettingsSaving(true)
    setBotSettingsMessage(null)
    setError(null)

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoReplyEnabled: draftAutoReplyEnabled,
          autoReplyMode: draftAutoReplyMode,
          botDisplayName: draftBotName,
        }),
      })

      if (!res.ok) {
        throw new Error("Unable to save bot settings")
      }

      const data = (await res.json()) as BotSettings
      setBotSettings(data)
      setDraftAutoReplyEnabled(data.autoReplyEnabled)
      setDraftAutoReplyMode(data.autoReplyMode)
      setDraftBotName(data.botDisplayName)
      setBotSettingsMessage(
        data.autoReplyEnabled
          ? "Auto-reply is ON. The bot will answer unassigned customer messages."
          : "Auto-reply is OFF. Agents answer manually (previous behavior)."
      )
    } catch (err) {
      setError("Failed to save bot settings. Try again.")
      console.error(err)
    } finally {
      setBotSettingsSaving(false)
    }
  }

  const botSettingsDirty =
    botSettings !== null &&
    (draftAutoReplyEnabled !== botSettings.autoReplyEnabled ||
      draftAutoReplyMode !== botSettings.autoReplyMode ||
      draftBotName.trim() !== botSettings.botDisplayName)

  return (
    <div className="space-y-6">

      <div className="rounded-4xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-900">Admin panel</h2>
        <p className="mt-2 text-sm text-slate-600">
          Manage bot auto-reply and signed-in user roles. Chat assignment and transfers are handled on the agent dashboard.
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <section className="rounded-4xl border border-slate-200 bg-white p-6 shadow-xl">
        <h3 className="text-lg font-semibold text-slate-900">Bot auto-reply</h3>
        <p className="mt-1 text-sm text-slate-600">
          When enabled, the support bot replies automatically after a customer message until a human agent claims the chat.
        </p>

        {botSettingsLoading ? (
          <div className="mt-6 text-sm text-slate-500">Loading bot settings…</div>
        ) : (
          <div className="mt-6 space-y-5">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={draftAutoReplyEnabled}
                onChange={(event) => setDraftAutoReplyEnabled(event.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>
                <span className="block text-sm font-medium text-slate-900">
                  Answer customer messages automatically
                </span>
                <span className="mt-0.5 block text-sm text-slate-500">
                  Off = manual agent replies only (same as before). On = bot replies until an agent claims the conversation.
                </span>
              </span>
            </label>

            <div>
              <label
                htmlFor="auto-reply-mode"
                className="block text-sm font-medium text-slate-900"
              >
                When to auto-reply
              </label>
              <select
                id="auto-reply-mode"
                value={draftAutoReplyMode}
                onChange={(event) =>
                  setDraftAutoReplyMode(
                    event.target.value as BotSettings["autoReplyMode"]
                  )
                }
                disabled={!draftAutoReplyEnabled}
                className="mt-2 w-full max-w-md rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200 disabled:opacity-50"
              >
                <option value="WAITING_ONLY">Only while chat is waiting (unassigned)</option>
                <option value="UNTIL_CLAIMED">Until a human agent claims the chat</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="bot-display-name"
                className="block text-sm font-medium text-slate-900"
              >
                Bot display name
              </label>
              <input
                id="bot-display-name"
                type="text"
                value={draftBotName}
                onChange={(event) => setDraftBotName(event.target.value)}
                maxLength={80}
                className="mt-2 w-full max-w-md rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void saveBotSettings()}
                disabled={botSettingsSaving || !botSettingsDirty || !draftBotName.trim()}
                className="rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                {botSettingsSaving ? "Saving…" : "Save bot settings"}
              </button>
              {botSettingsMessage ? (
                <span className="text-sm text-emerald-700">{botSettingsMessage}</span>
              ) : null}
            </div>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-4xl border border-slate-200 bg-white shadow-xl">
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
          <h3 className="text-lg font-semibold text-slate-900">User roles</h3>
        </div>
        <div className="grid grid-cols-[3fr_2fr_2fr_2fr] gap-4 border-b border-slate-200 bg-slate-100 px-6 py-4 text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">
          <div>User</div>
          <div>Email</div>
          <div>Role</div>
          <div className="text-right">Action</div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading users…</div>
        ) : users.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No signed-in users found.</div>
        ) : (
          users.map((user) => {
            const pendingRole = pendingRoles[user.id] ?? user.role
            const hasPendingChange = pendingRole !== user.role

            return (
              <div
                key={user.id}
                className="grid grid-cols-[3fr_2fr_2fr_2fr] gap-4 border-b border-slate-200 px-6 py-4 text-sm text-slate-700 last:border-none"
              >
                <div className="font-medium text-slate-900">{user.name || "No name"}</div>
                <div>{user.email || "-"}</div>
                <div>
                  <select
                    value={pendingRole}
                    onChange={(event) =>
                      setPendingRoles((current) => ({
                        ...current,
                        [user.id]: event.target.value as RoleOption,
                      }))
                    }
                    disabled={savingUserId === user.id}
                    className="w-full rounded-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
                  >
                    {roleOptions.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-end gap-2">
                  {hasPendingChange ? (
                    <button
                      type="button"
                      onClick={() => updateRole(user.id, pendingRole)}
                      disabled={savingUserId === user.id}
                      className="rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                    >
                      {savingUserId === user.id ? "Updating…" : "Confirm update"}
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">No changes</span>
                  )}
                </div>
              </div>
            )
          })
        )}

        <div className="px-6 pb-5">
          <PaginationControls
            page={page}
            totalPages={totalPages}
            total={total}
            loading={loading}
            label="users"
            onPageChange={(nextPage) => {
              void loadUsers(nextPage)
            }}
          />
        </div>
      </section>
    </div>
  )
}
