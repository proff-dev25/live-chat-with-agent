"use client"

import LoginButton from "@/components/Login/LoginButton"
import SupportWidget from "@/components/SupportWidget"
import { useCurrentUser } from "@/hooks/useCurrentUser"
import { signOut } from "next-auth/react"
import { useRouter } from "next/navigation"

export default function HomePage() {
  const { user, status } = useCurrentUser()
  const router = useRouter();
  const handleChatClick = () => {
    const chatButton = document.querySelector('[data-chat-button]') as HTMLButtonElement
    chatButton?.click()
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50">
      {/* Hero Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 right-0 w-96 h-96 bg-white rounded-full -mr-48 -mt-48"></div>
          <div className="absolute bottom-0 left-0 w-72 h-72 bg-white rounded-full -ml-36 -mb-36"></div>
        </div>
        <div className="relative mx-auto max-w-7xl px-6 py-20 sm:py-24 lg:py-32">
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-8 items-center">
            <div className="space-y-8">
              <div className="space-y-4">
                <p className="text-sm font-semibold uppercase tracking-wider text-blue-200">Find Your Agent</p>
                <h1 className="text-5xl sm:text-6xl font-bold leading-tight">
                  Connect with Expert Agents
                </h1>
                <p className="text-xl text-blue-100 leading-relaxed max-w-lg">
                  Get personalized support from experienced Agents who understand your needs. Real conversations, real solutions.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <button
                  onClick={handleChatClick}
                  className="rounded-lg bg-white px-8 py-4 text-base font-semibold text-blue-600 shadow-lg transition hover:bg-blue-50"
                >
                  Start a Conversation
                </button>
                {status === "authenticated" ? null : (
                 <button
      onClick={() => router.push("/login")}
      className="rounded-lg border-2 border-white px-8 py-4 text-base font-semibold text-white transition cursor-pointer"
    >
      Sign in
    </button>
                )}
              </div>
            </div>
            <div className="hidden lg:block">
              <div className="aspect-square rounded-2xl bg-gradient-to-br from-blue-400 to-indigo-400 shadow-2xl flex items-center justify-center">
                <div className="text-center text-white">
                  <p className="text-6xl mb-4">💬</p>
                  <p className="text-xl font-semibold">Live Support</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20 lg:py-24">
        <section className="rounded-2xl bg-white p-8 sm:p-12 shadow-lg border border-slate-200">
          <div className="grid gap-12 lg:grid-cols-2">
            <div className="space-y-8">
              <div>
                <p className="text-sm uppercase tracking-[0.28em] text-slate-500 font-semibold">How It Works</p>
                <h2 className="mt-3 text-3xl font-bold text-slate-900">Get Connected with an Agent</h2>
              </div>
              <div className="space-y-6">
                <div className="flex gap-4">
                  <div className="flex-shrink-0">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-100 text-blue-600 font-bold">1</div>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Start a Chat</h3>
                    <p className="mt-1 text-slate-600">Click the chat button below and describe what you need.</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <div className="flex-shrink-0">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 font-bold">2</div>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Get Matched</h3>
                    <p className="mt-1 text-slate-600">Our Agents will see your request and claim your chat when ready.</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <div className="flex-shrink-0">
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-purple-100 text-purple-600 font-bold">3</div>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Get Support</h3>
                    <p className="mt-1 text-slate-600">Chat in real time with your Agent for personalized help.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-4xl border border-slate-200 bg-gradient-to-br from-slate-50 to-blue-50 p-8 shadow-sm">
              {status === "loading" ? (
                <div className="flex items-center justify-center py-8">
                  <div className="text-slate-500">Loading...</div>
                </div>
              ) : status === "authenticated" && user ? (
                <div className="space-y-6">
                  <div>
                    <p className="text-sm uppercase tracking-[0.24em] text-slate-500 font-semibold">Signed in as</p>
                    <div className="mt-4 rounded-3xl bg-white p-6 shadow-sm border border-slate-200">
                      <p className="font-bold text-slate-900 text-lg">{user.name ?? user.email ?? "User"}</p>
                      <p className="text-sm text-slate-600 mt-1">{user.email}</p>
                      <div className="mt-4 inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700 uppercase tracking-wider">
                        {user.role}
                      </div>
                    </div>
                  </div>
                  {user.role === "AGENT" || user.role === "ADMIN" ? (
                    <button
                      onClick={() => (user.role === "ADMIN" ? window.location.href = "/admin" : window.location.href = "/agent")}
                      className="w-full rounded-lg bg-green-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-green-700"
                    >
                      Go to Dashboard
                    </button>
                  ) : null}
                  <button
                    onClick={() => signOut({ callbackUrl: "/" })}
                    className="w-full cursor-pointer rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-red-700"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <div>
                    <p className="text-sm uppercase tracking-[0.24em] text-slate-500 font-semibold">For Agents</p>
                    <p className="mt-2 text-slate-700 leading-relaxed">
                      Are you an experienced Agent? Sign in to access the dashboard and help customers.
                    </p>
                  </div>
                  <LoginButton/>
                  <p className="text-xs text-slate-600 text-center">
                    Agent access only. Your role will be assigned by admins.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      <SupportWidget />
    </main>
  )
}

