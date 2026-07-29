"use client";

import { useParams } from "next/navigation";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import ChatWindow from "@/components/ChatWindow";

export default function CustomerChat() {
  const params = useParams();
  const conversationId = params?.conversationId
    ? Array.isArray(params.conversationId)
      ? params.conversationId[0]
      : params.conversationId
    : null;
  const { user, status } = useCurrentUser();

  if (!conversationId || status !== "authenticated") {
    return (
      <div className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-10 shadow-xl">
          <p className="text-center text-slate-600">Loading chat…</p>
        </div>
      </div>
    )
  }

  if (!conversationId || !user?.id) {
    return (
      <div className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-10 shadow-xl">
          <p className="text-center text-slate-600">Conversation not found.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100 p-6">
      <ChatWindow
        conversationId={conversationId}
        currentUserId={user.id}
        headerTitle="Customer Support"
      />
    </div>
  );
}
