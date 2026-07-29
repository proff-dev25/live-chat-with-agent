"use client";

import { useEffect } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import LoginCredentialForm from "@/components/Login/LoginCredentialForm";

export default function LoginPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") {
      const redirectTo =
        session?.user?.role === "ADMIN"
          ? "/admin"
          : session?.user?.role === "AGENT"
            ? "/agent"
            : "/";
      router.replace(redirectTo);
    }
  }, [status, router, session?.user?.role]);

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="rounded-3xl border border-slate-200 bg-white px-8 py-6 shadow-lg text-slate-700">
          Loading…
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <div className="rounded-[2rem] bg-gradient-to-br from-slate-900 via-slate-800 to-slate-700 px-8 py-10 text-white shadow-2xl ring-1 ring-slate-900/10 sm:px-12">
          <div className="max-w-3xl">
            <p className="text-sm uppercase tracking-[0.24em] text-slate-400">Welcome back</p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
              Secure access to your support chat and history.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300">
              Log in with your email or Google account to continue an existing conversation, create a new one, and keep your support history in one place.
            </p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-4xl rounded-[2rem] bg-white shadow-2xl ring-1 ring-slate-200 overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr]">
            <div className="bg-slate-950 px-10 py-12 text-white md:px-12">
              <div className="max-w-sm space-y-6">
                <div>
                  <span className="inline-flex rounded-full bg-green-500/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-green-200">
                    Quick access
                  </span>
                </div>
                <h2 className="text-3xl font-semibold">Login or register</h2>
                <p className="text-slate-300">
                  Choose a fast sign-in method or use your existing email and password to access customer support instantly.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    signIn("google", {
                      callbackUrl: "/",
                    })
                  }
                  className="inline-flex w-full items-center justify-center gap-3 rounded-3xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg transition hover:bg-slate-100"
                >
                  <svg className="h-5 w-5" viewBox="0 0 533.5 544.3" fill="currentColor" aria-hidden="true">
                    <path d="M533.5 278.4c0-17.8-1.4-35-4.1-51.8H272v98.3h147.9c-6.4 34.7-25.7 64.2-54.8 84.1v69.9h88.5c51.8-47.8 81.9-118 81.9-200.5z" />
                    <path d="M272 544.3c73.6 0 135.4-24.4 180.6-66.4l-88.5-69.9c-24.6 16.5-56.3 26.3-92.1 26.3-70.9 0-131-47.8-152.4-112.4H30.4v70.6c45.4 90 138.5 151.8 241.6 151.8z" />
                    <path d="M119.6 324.9c-10.1-30.5-10.1-63.5 0-94l-70.6-70.6C16.4 199.7 0 235.9 0 272s16.4 72.3 49 111.7l70.6-59.8z" />
                    <path d="M272 107.7c39.9 0 75.8 13.7 104.1 40.6l78.1-78.1C406.9 25.9 345.1 0 272 0 168.9 0 75.8 61.8 30.4 151.8l70.6 70.6C141 155.5 201.1 107.7 272 107.7z" />
                  </svg>
                  Continue with Google
                </button>
                <p className="text-sm text-slate-400">
                  You can also sign in with your email and password on the right.
                </p>
              </div>
            </div>

            <div className="px-8 py-10 sm:px-10 sm:py-12">
              <div className="mb-8">
                <p className="text-sm uppercase tracking-[0.24em] text-slate-500">
                  Secure login
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                  Sign in to continue
                </h2>
              </div>
              <LoginCredentialForm />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
