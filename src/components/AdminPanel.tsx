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

  useEffect(() => {
    void loadUsers(1)
  }, [loadUsers])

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

  return (
    <div className="space-y-6">

      <div className="rounded-4xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-900">Admin panel</h2>
        <p className="mt-2 text-sm text-slate-600">
          Manage signed-in user roles. Chat assignment and transfers are handled on the agent dashboard.
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <section className="overflow-hidden rounded-4xl border border-slate-200 bg-white shadow-xl">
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
