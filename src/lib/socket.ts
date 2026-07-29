import { io } from "socket.io-client";

// Connect to the Next.js server with Socket.IO path
const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;

export const socket = io(socketUrl ?? undefined, {
  path: "/api/socket",
  transports: ["websocket", "polling"],
});