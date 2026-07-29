// pages/api/socket.ts
// This API route initializes and manages Socket.IO server for real-time communication
// in the live chat application. It handles WebSocket connections for agents, customers,
// and conversation messaging without requiring a separate HTTP server.

import type { NextApiRequest, NextApiResponse } from 'next';
import { Server as IOServer } from 'socket.io';
import { Server as HTTPServer } from 'http';

// Extend NextApiResponse to include the Socket.IO instance on the server
type NextApiResponseWithSocket = NextApiResponse & {
  socket: {
    server: HTTPServer & {
      io?: IOServer;
    };
  };
};

// Map to track online agents by socket ID
const onlineAgents = new Map<string, { agentId: string; email?: string | null }>();

function getInternalSocketSecret() {
  return (
    process.env.SOCKET_INTERNAL_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    ""
  );
}

export default function handler(req: NextApiRequest, res: NextApiResponseWithSocket) {
  // Initialize Socket.IO only once per server instance
  if (!res.socket.server.io) {
    console.log('Initializing Socket.IO...');

    const internalSecret = getInternalSocketSecret();

    // Create Socket.IO server with custom path matching the API route
    const io = new IOServer(res.socket.server, {
      path: '/api/socket',
    });

    io.use((socket, next) => {
      const token = socket.handshake.auth?.token;
      socket.data.isInternal = Boolean(internalSecret && token === internalSecret);
      next();
    });

    // Handle new client connections
    io.on("connection", (socket) => {
      console.log("User connected:", socket.id);

      const requireInternal = (callback?: unknown) => {
        if (socket.data.isInternal) return true;
        if (typeof callback === "function") callback({ error: "Forbidden" });
        return false;
      };

      // Agent joins the general agents room
      socket.on("join-agent-room", () => {
        socket.join("agents");
      });

      // Agent goes online and broadcasts status to other agents
      socket.on("agent-online", (payload: { agentId: string; email?: string | null }) => {
        if (!payload?.agentId) return;
        onlineAgents.set(socket.id, payload);
        socket.join("agents");
        io.to("agents").emit("agent-status", Array.from(onlineAgents.values()));
      });

      // User joins a specific conversation room
      socket.on("join-conversation", (conversationId: string) => {
        if (!conversationId) return;
        socket.join(`conversation:${conversationId}`);
      });

      const deliverMessage = (data: {
        id?: string;
        body?: string;
        message?: string;
        sender?: { role?: string };
        senderId: string;
        conversationId: string;
        createdAt?: string;
        attachmentStorageKey?:string
        attachmentName?:string
        attachmentSize?:string
        attachmentMime?:string
      }) => {
        const payload = {

          id: data.id,
          body: data.body ?? data.message,
          attachmentStorageKey: data.attachmentStorageKey,
          attachmentName: data.attachmentName,
          attachmentSize: data.attachmentSize,
          attachmentMime: data.attachmentMime,
          sender: data.sender,
          senderId: data.senderId,
          conversationId: data.conversationId,
          createdAt: data.createdAt ?? new Date().toISOString(),
        };

        io.to(`conversation:${data.conversationId}`).emit("receive-message", payload);
      };

      // Client-originated send-message is disabled — messages must go through the API.
      socket.on("send-message", (_data, callback) => {
        if (typeof callback === "function") callback({ error: "Use HTTP API" });
      });

      // Server/API-triggered message broadcast (internal secret required)
      socket.on("broadcast-message", (data, callback) => {
        if (!requireInternal(callback)) return;
        if (!data?.conversationId) {
          if (typeof callback === "function") callback();
          return;
        }
        deliverMessage(data);
        if (typeof callback === "function") callback();
      });

      // Handle typing indicators
      socket.on("typing", (data: { conversationId: string; senderId: string }) => {
        if (!data?.conversationId) return;
        socket.to(`conversation:${data.conversationId}`).emit("typing", data);
      });

      socket.on("stop-typing", (data: { conversationId: string; senderId: string }) => {
        if (!data?.conversationId) return;
        socket.to(`conversation:${data.conversationId}`).emit("stop-typing", data);
      });

      socket.on("leave-conversation", (conversationId: string) => {
        if (!conversationId) return;
        socket.leave(`conversation:${conversationId}`);
      });

      // Read receipt broadcast (also emitted from API via emitSocketEvent)
      socket.on(
        "conversation-read",
        (data: { conversationId: string; userId: string; readAt: string }, callback) => {
          if (!requireInternal(callback)) return;
          if (!data?.conversationId) {
            if (typeof callback === "function") callback();
            return;
          }
          io.to(`conversation:${data.conversationId}`).emit("conversation-read", data);
          if (typeof callback === "function") callback();
        }
      );

      // Notify agents of new waiting chats
      socket.on("new-waiting-chat", (conversation, callback) => {
        if (!requireInternal(callback)) return;
        io.to("agents").emit("new-waiting-chat", conversation);
        if (typeof callback === "function") callback();
      });

      // Broadcast chat updates to agents and conversation participants
      socket.on("chat-updated", (conversation, callback) => {
        if (!requireInternal(callback)) return;
        io.to("agents").emit("chat-updated", conversation);
        if (conversation?.id) {
          io.to(`conversation:${conversation.id}`).emit("chat-updated", conversation);
        }
        if (typeof callback === "function") callback();
      });

      // Handle client disconnection and update online agents
      socket.on("disconnect", () => {
        onlineAgents.delete(socket.id);
        io.to("agents").emit("agent-status", Array.from(onlineAgents.values()));
        console.log("Disconnected:", socket.id);
      });
    });

    // Store the IO instance on the server to prevent re-initialization
    res.socket.server.io = io;
  } else {
    console.log('Socket.IO already running');
  }

  // End the response as Socket.IO handles the WebSocket upgrade
  res.end();
}
