"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";
import PaginationControls from "@/components/PaginationControls";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { socket } from "@/lib/socket";
import ChatWindow from "@/components/ChatWindow";
import { formatCustomerDisplayName } from "@/lib/guest-display";
import { assignmentTypeLabels, type AssignmentType } from "@/lib/assignment";
import type { PaginatedResult } from "@/lib/pagination";

type Participant = {
  user: {
    email: string | null;
    name?: string | null;
    role: string;
    guestReferenceNumber?: number | null;
  };
};

type Agent = {
  id: string;
  email: string | null;
  name?: string | null;
};

type Conversation = {
  id: string;
  status: string;
  assignmentType?: AssignmentType;
  updatedAt: string;
  participants: Participant[];
  assignedAgent?: { id: string; email?: string | null } | null;
  unreadCount?: number;
};

const PAGE_SIZE = 10;

function listItemClasses(conversation: Conversation, selectedId: string | null) {
  const selected = conversation.id === selectedId;
  const archived = conversation.status === "CLOSED";

  if (selected) {
    return archived
      ? "border-slate-400 bg-slate-200 ring-2 ring-slate-300"
      : "border-blue-300 bg-blue-50 ring-2 ring-blue-200";
  }
  if (archived) {
    return "border-slate-300 bg-slate-100 hover:border-slate-400 hover:bg-slate-200/80";
  }
  return "border-slate-200 bg-slate-50 hover:border-blue-300 hover:bg-white";
}

function waitingCardClasses(_: Conversation) {
  return "rounded-3xl border border-slate-200 bg-slate-50 p-4 shadow-sm";
}

export default function AgentPage() {
  const router = useRouter();
  const { user, status } = useCurrentUser();
  const [assignedConversations, setAssignedConversations] = useState<Conversation[]>([]);
  const [waitingChats, setWaitingChats] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [transferAgentId, setTransferAgentId] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [closing, setClosing] = useState(false);
  const [inboxToast, setInboxToast] = useState<string | null>(null);
  const [assignedFilter, setAssignedFilter] = useState<"active" | "archived">("active");
  const [waitingPage, setWaitingPage] = useState(1);
  const [waitingTotal, setWaitingTotal] = useState(0);
  const [waitingTotalPages, setWaitingTotalPages] = useState(0);
  const [assignedPage, setAssignedPage] = useState(1);
  const [activeTotal, setActiveTotal] = useState(0);
  const [archivedTotal, setArchivedTotal] = useState(0);
  const [assignedTotalPages, setAssignedTotalPages] = useState(0);
  const selectedConversationIdRef = useRef<string | null>(null);
  const waitingPageRef = useRef(1);
  const assignedPageRef = useRef(1);
  const assignedFilterRef = useRef<"active" | "archived">("active");

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId;
  }, [selectedConversationId]);

  useEffect(() => {
    waitingPageRef.current = waitingPage;
  }, [waitingPage]);

  useEffect(() => {
    assignedPageRef.current = assignedPage;
  }, [assignedPage]);

  useEffect(() => {
    assignedFilterRef.current = assignedFilter;
  }, [assignedFilter]);

  useEffect(() => {
    if (status === "authenticated" && user?.role !== "AGENT" && user?.role !== "ADMIN") {
      router.replace("/");
    }
  }, [status, user?.role, router]);

  const formatCustomerLabel = useCallback((conversation: Conversation) => {
    const customer = conversation.participants.find((p) => p.user.role === "CUSTOMER");
    return customer ? formatCustomerDisplayName(customer.user) : "Guest customer";
  }, []);

  const loadWaiting = useCallback(async (page: number) => {
    const res = await fetch(
      `/api/conversation/waiting?page=${page}&pageSize=${PAGE_SIZE}`
    );
    if (!res.ok) return;
    const data = (await res.json()) as PaginatedResult<Conversation>;
    setWaitingChats(data.items);
    setWaitingPage(data.page);
    setWaitingTotal(data.total);
    setWaitingTotalPages(data.totalPages);
  }, []);

  const loadAssigned = useCallback(async (page: number, filter: "active" | "archived") => {
    const statusParam = filter === "active" ? "ACTIVE" : "CLOSED";
    const res = await fetch(
      `/api/conversation/conversations/agent?page=${page}&pageSize=${PAGE_SIZE}&status=${statusParam}`
    );
    if (!res.ok) return;
    const data = (await res.json()) as PaginatedResult<Conversation>;
    setAssignedConversations(data.items);
    setAssignedPage(data.page);
    setAssignedTotalPages(data.totalPages);
    if (filter === "active") {
      setActiveTotal(data.total);
    } else {
      setArchivedTotal(data.total);
    }
  }, []);

  const refreshAssignedTotals = useCallback(async () => {
    const [activeRes, archivedRes] = await Promise.all([
      fetch(`/api/conversation/conversations/agent?page=1&pageSize=1&status=ACTIVE`),
      fetch(`/api/conversation/conversations/agent?page=1&pageSize=1&status=CLOSED`),
    ]);
    if (activeRes.ok) {
      const data = (await activeRes.json()) as PaginatedResult<Conversation>;
      setActiveTotal(data.total);
    }
    if (archivedRes.ok) {
      const data = (await archivedRes.json()) as PaginatedResult<Conversation>;
      setArchivedTotal(data.total);
    }
  }, []);

  const reloadLists = useCallback(async () => {
    setListLoading(true);
    try {
      await Promise.all([
        loadWaiting(waitingPageRef.current),
        loadAssigned(assignedPageRef.current, assignedFilterRef.current),
        refreshAssignedTotals(),
      ]);
    } finally {
      setListLoading(false);
    }
  }, [loadAssigned, loadWaiting, refreshAssignedTotals]);

  useEffect(() => {
    const bootstrap = async () => {
      if (status === "loading") return;
      if (status !== "authenticated") {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        await Promise.all([
          loadWaiting(1),
          loadAssigned(1, "active"),
          refreshAssignedTotals(),
        ]);
        const agentsRes = await fetch("/api/agents");
        if (agentsRes.ok) {
          setAgents(await agentsRes.json());
        }
      } finally {
        setLoading(false);
      }
    };

    void bootstrap();
  }, [status, loadAssigned, loadWaiting, refreshAssignedTotals]);

  useEffect(() => {
    if (status !== "authenticated" || !user?.id) return;

    const joinAgentRooms = () => {
      socket.emit("join-agent-room");
      socket.emit("agent-online", { agentId: user.id, email: user.email });
    };

    const primeSocket = async () => {
      try {
        await fetch("/api/socket");
      } catch (error) {
        console.error("Failed to initialize socket server:", error);
      }

      if (!socket.connected) {
        socket.connect();
      } else {
        joinAgentRooms();
      }
    };

    void primeSocket();
    socket.on("connect", joinAgentRooms);

    const handleNewWaitingChat = () => {
      setInboxToast("New chat waiting to be claimed");
      window.setTimeout(() => setInboxToast(null), 5000);
      void reloadLists();
    };

    const handleReceiveMessage = (msg: {
      conversationId: string;
      sender?: { role?: string };
    }) => {
      if (msg.sender?.role !== "CUSTOMER") return;
      if (msg.conversationId === selectedConversationIdRef.current) return;
      setInboxToast("New customer message received");
      window.setTimeout(() => setInboxToast(null), 5000);
      void reloadLists();
    };

    const handleChatUpdated = (conversation: Conversation) => {
      if (conversation.id === selectedConversationIdRef.current) {
        setSelectedConversation(conversation);
      }
      void reloadLists();
    };

    socket.on("new-waiting-chat", handleNewWaitingChat);
    socket.on("chat-updated", handleChatUpdated);
    socket.on("receive-message", handleReceiveMessage);

    return () => {
      socket.off("connect", joinAgentRooms);
      socket.off("new-waiting-chat", handleNewWaitingChat);
      socket.off("chat-updated", handleChatUpdated);
      socket.off("receive-message", handleReceiveMessage);
    };
  }, [status, user?.id, user?.email, reloadLists]);

  useEffect(() => {
    if (!loading && !selectedConversationId && assignedConversations.length > 0) {
      const first = assignedConversations[0];
      setSelectedConversationId(first.id);
      setSelectedConversation(first);
    }
  }, [loading, assignedConversations, selectedConversationId]);

  const waitingUnreadTotal = waitingChats.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
  const assignedUnreadTotal = assignedConversations.reduce(
    (sum, c) => sum + (c.unreadCount ?? 0),
    0
  );
  const displayedAssignedTotal = assignedFilter === "active" ? activeTotal : archivedTotal;

  const acceptChat = async (conversationId: string) => {
    const response = await fetch(`/api/conversation/${conversationId}/accept`, {
      method: "POST",
    });

    if (!response.ok) return;

    const conversation = (await response.json()) as Conversation;
    setSelectedConversationId(conversation.id);
    setSelectedConversation(conversation);
    setAssignedFilter("active");
    setAssignedPage(1);
    assignedPageRef.current = 1;
    assignedFilterRef.current = "active";
    await reloadLists();
  };

  const closeConversation = async () => {
    if (!selectedConversationId) return;
    if (
      !window.confirm(
        "Close and archive this conversation? The customer will not be able to continue this chat thread."
      )
    ) {
      return;
    }

    setClosing(true);
    try {
      const response = await fetch(`/api/conversation/${selectedConversationId}/close`, {
        method: "POST",
      });
      if (!response.ok) return;
      const conversation = (await response.json()) as Conversation;
      setSelectedConversation(conversation);
      setAssignedFilter("archived");
      setAssignedPage(1);
      assignedPageRef.current = 1;
      assignedFilterRef.current = "archived";
      await reloadLists();
    } catch (error) {
      console.error("Failed to close conversation:", error);
    } finally {
      setClosing(false);
    }
  };

  const reopenConversation = async () => {
    if (!selectedConversationId) return;

    setClosing(true);
    try {
      const response = await fetch(`/api/conversation/${selectedConversationId}/reopen`, {
        method: "POST",
      });
      if (!response.ok) return;

      const conversation = (await response.json()) as Conversation;
      setSelectedConversation(conversation);
      setAssignedFilter("active");
      setAssignedPage(1);
      assignedPageRef.current = 1;
      assignedFilterRef.current = "active";
      await reloadLists();
    } catch (error) {
      console.error("Failed to reopen conversation:", error);
    } finally {
      setClosing(false);
    }
  };

  const transferChat = async () => {
    if (!selectedConversationId || !transferAgentId) return;

    setTransferring(true);
    try {
      const response = await fetch(`/api/conversation/${selectedConversationId}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: transferAgentId }),
      });

      if (!response.ok) return;

      const conversation = (await response.json()) as Conversation;

      if (conversation.assignedAgent?.id === user?.id) {
        setSelectedConversation(conversation);
      } else {
        setSelectedConversationId(null);
        setSelectedConversation(null);
      }

      setTransferAgentId("");
      await reloadLists();
    } catch (error) {
      console.error("Failed to transfer chat:", error);
    } finally {
      setTransferring(false);
    }
  };

  const selectConversation = async (conversation: Conversation) => {
    setSelectedConversationId(conversation.id);
    setSelectedConversation({ ...conversation, unreadCount: 0 });
    setAssignedConversations((list) =>
      list.map((c) => (c.id === conversation.id ? { ...c, unreadCount: 0 } : c))
    );
    try {
      await fetch(`/api/conversation/${conversation.id}/read`, { method: "PATCH" });
    } catch (error) {
      console.error("Failed to mark read:", error);
    }
  };

  const changeAssignedFilter = async (filter: "active" | "archived") => {
    setAssignedFilter(filter);
    setAssignedPage(1);
    assignedFilterRef.current = filter;
    assignedPageRef.current = 1;
    setListLoading(true);
    try {
      await loadAssigned(1, filter);
    } finally {
      setListLoading(false);
    }
  };

  const changeWaitingPage = async (page: number) => {
    setListLoading(true);
    try {
      await loadWaiting(page);
    } finally {
      setListLoading(false);
    }
  };

  const changeAssignedPage = async (page: number) => {
    setListLoading(true);
    try {
      await loadAssigned(page, assignedFilter);
    } finally {
      setListLoading(false);
    }
  };

  const transferAgents = useMemo(
    () => agents.filter((agent) => agent.id !== user?.id),
    [agents, user?.id]
  );

  return (
    <div className="min-h-screen bg-slate-100 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {inboxToast ? (
          <div
            role="status"
            className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm font-medium text-amber-900 shadow-sm"
          >
            {inboxToast}
          </div>
        ) : null}

        <header className="rounded-4xl bg-white px-6 py-8 shadow-xl border border-slate-200">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.28em] text-slate-500">Agent dashboard</p>
              <h1 className="mt-3 text-3xl font-semibold text-slate-900">Customer support desk</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Claim waiting chats, monitor your assigned queue, and respond to customers from a single support workspace.
              </p>
            </div>
            <LogoutButton />
          </div>
        </header>

        <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
          <aside className="space-y-6">
            <section className="rounded-4xl bg-white p-6 shadow-xl border border-slate-200">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">Waiting queue</h2>
                  <p className="text-sm text-slate-500">New customer chats ready to claim.</p>
                </div>
                <div className="flex items-center gap-2">
                  {waitingUnreadTotal > 0 ? (
                    <span className="rounded-full bg-amber-500 px-2.5 py-1 text-xs font-bold text-white">
                      {waitingUnreadTotal} new
                    </span>
                  ) : null}
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                    {waitingTotal}
                  </span>
                </div>
              </div>

              {loading ? (
                <p className="text-sm text-slate-500">Loading waiting chats…</p>
              ) : waitingChats.length === 0 ? (
                <p className="text-sm text-slate-500">No chats are waiting at the moment.</p>
              ) : (
                <div className="space-y-4">
                  {waitingChats.map((conversation) => (
                    <div
                      key={conversation.id}
                      className={waitingCardClasses(conversation)}
                    >
                      <div className="mb-3 flex items-start justify-between gap-4">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{formatCustomerLabel(conversation)}</div>
                          <div className="mt-1 text-xs text-slate-500">Updated {new Date(conversation.updatedAt).toLocaleString()}</div>
                        </div>
                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                          {conversation.status}
                        </span>
                      </div>
                      <button
                        onClick={() => acceptChat(conversation.id)}
                        className="w-full rounded-3xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                      >
                        Claim chat
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <PaginationControls
                page={waitingPage}
                totalPages={waitingTotalPages}
                total={waitingTotal}
                loading={loading || listLoading}
                label="waiting chats"
                onPageChange={(page) => {
                  void changeWaitingPage(page);
                }}
              />
            </section>

            <section className="rounded-4xl bg-white p-6 shadow-xl border border-slate-200">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">Assigned conversations</h2>
                  <p className="text-sm text-slate-500">Chats currently assigned to you.</p>
                </div>
                <div className="flex items-center gap-2">
                  {assignedUnreadTotal > 0 && assignedFilter === "active" ? (
                    <span className="rounded-full bg-amber-500 px-2.5 py-1 text-xs font-bold text-white">
                      {assignedUnreadTotal} unread
                    </span>
                  ) : null}
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600">
                    {displayedAssignedTotal}
                  </span>
                </div>
              </div>

              <div className="mb-4 flex gap-2 rounded-2xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    void changeAssignedFilter("active");
                  }}
                  className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    assignedFilter === "active"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Active ({activeTotal})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void changeAssignedFilter("archived");
                  }}
                  className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    assignedFilter === "archived"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Archived ({archivedTotal})
                </button>
              </div>

              {loading || listLoading ? (
                <p className="text-sm text-slate-500">Loading assigned chats…</p>
              ) : assignedConversations.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {assignedFilter === "active"
                    ? "You have no active chats yet."
                    : "No archived conversations."}
                </p>
              ) : (
                <div className="space-y-4">
                  {assignedConversations.map((conversation) => (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => selectConversation(conversation)}
                      className={`w-full rounded-3xl border px-4 py-4 text-left shadow-sm transition ${listItemClasses(
                        conversation,
                        selectedConversationId
                      )}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{formatCustomerLabel(conversation)}</div>
                          <div className="mt-1 text-xs text-slate-500">Updated {new Date(conversation.updatedAt).toLocaleString()}</div>
                        </div>
                        {conversation.status === "CLOSED" ? (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                            Archived
                          </span>
                        ) : null}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              <PaginationControls
                page={assignedPage}
                totalPages={assignedTotalPages}
                total={displayedAssignedTotal}
                loading={loading || listLoading}
                label={assignedFilter === "active" ? "active chats" : "archived chats"}
                onPageChange={(page) => {
                  void changeAssignedPage(page);
                }}
              />
            </section>
          </aside>

          <main className="rounded-4xl bg-white p-6 shadow-xl border border-slate-200">
            {selectedConversation ? (
              <div className="space-y-6">
                <div className="rounded-4xl border border-slate-200 bg-slate-50 p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Active chat</p>
                      <h2 className="mt-2 text-2xl font-semibold text-slate-900">{formatCustomerLabel(selectedConversation)}</h2>
                      <p className="mt-2 text-sm text-slate-600">
                        Assigned to you ·{" "}
                        {assignmentTypeLabels[selectedConversation.assignmentType ?? "UNASSIGNED"]} · Last updated{" "}
                        {new Date(selectedConversation.updatedAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="rounded-full bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">
                      {selectedConversation.status}
                    </span>
                  </div>
                </div>

                {selectedConversation.assignedAgent?.id === user?.id &&
                selectedConversation.status === "ACTIVE" ? (
                  <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-900">Transfer to another agent</p>
                    <p className="mt-1 text-xs text-slate-500">Hand off this chat to a teammate.</p>
                    <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                      <select
                        value={transferAgentId}
                        onChange={(event) => setTransferAgentId(event.target.value)}
                        className="flex-1 rounded-2xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
                      >
                        <option value="">Select agent</option>
                        {transferAgents.map((agent) => (
                          <option key={agent.id} value={agent.id}>
                            {agent.email || agent.name || "Agent"}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={transferChat}
                        disabled={!transferAgentId || transferring}
                        className="rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {transferring ? "Transferring…" : "Confirm transfer"}
                      </button>
                    </div>
                  </div>
                ) : null}

                {selectedConversation.assignedAgent?.id === user?.id ? (
                  <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-900">Conversation lifecycle</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedConversation.status === "CLOSED"
                        ? "This chat is archived. Reopen it to continue supporting the customer."
                        : "Close the chat when support is complete. It moves to your archived list."}
                    </p>
                    <div className="mt-3">
                      {selectedConversation.status === "CLOSED" ? (
                        <button
                          type="button"
                          onClick={reopenConversation}
                          disabled={closing}
                          className="rounded-2xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {closing ? "Reopening…" : "Reopen conversation"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={closeConversation}
                          disabled={closing}
                          className="rounded-2xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                        >
                          {closing ? "Closing…" : "Close & archive"}
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}

                <ChatWindow
                  conversationId={selectedConversation.id}
                  currentUserId={user?.id ?? ""}
                  headerTitle="Agent support"
                  showLogout={false}
                  readOnly={selectedConversation.status === "CLOSED"}
                />
              </div>
            ) : (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-4xl border border-dashed border-slate-300 bg-slate-50 px-8 py-12 text-center">
                <p className="text-sm uppercase tracking-[0.28em] text-slate-500">No chat selected</p>
                <h2 className="mt-4 text-2xl font-semibold text-slate-900">Choose a chat to begin helping customers</h2>
                <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
                  Accept a waiting conversation or open one from your assigned queue to view messages and reply directly.
                </p>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
