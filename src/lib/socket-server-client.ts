import { io } from "socket.io-client";

const DEFAULT_SOCKET_SERVER_URL =
  process.env.SOCKET_SERVER_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.NEXTAUTH_URL ||
  "http://localhost:3000";

function getInternalSocketSecret() {
  return (
    process.env.SOCKET_INTERNAL_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    ""
  );
}

/**
 * Resolve the Socket.IO HTTP origin for server-side emits.
 * Never trusts X-Forwarded-* (SSRF).
 * In development, prefer the current request's loopback origin so port
 * mismatches (3000 vs 3001) do not break realtime. In production, env wins.
 */
export function resolveSocketServerUrl(req?: Request) {
  if (process.env.NODE_ENV !== "production" && req) {
    try {
      const origin = new URL(req.url).origin;
      const host = new URL(origin).hostname;
      if (host === "localhost" || host === "127.0.0.1") {
        return origin;
      }
    } catch {
      // ignore
    }
  }

  const fromEnv =
    process.env.SOCKET_SERVER_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXTAUTH_URL;

  if (fromEnv) {
    return fromEnv.replace(/\/$/, "").replace(/^"|"$/g, "");
  }

  return DEFAULT_SOCKET_SERVER_URL.replace(/\/$/, "");
}

/** @deprecated Use resolveSocketServerUrl — kept as alias for existing imports. */
export function getRequestOrigin(req: Request) {
  return resolveSocketServerUrl(req);
}

type EmitSocketEventOptions = {
  serverUrl?: string;
};

export async function emitSocketEvent(
  event: string,
  payload: unknown,
  options?: EmitSocketEventOptions
) {
  const socketServerUrl = (options?.serverUrl ?? resolveSocketServerUrl()).replace(/\/$/, "");
  const internalSecret = getInternalSocketSecret();

  try {
    // Ensure the Socket.IO server route is initialized in Next dev.
    await fetch(`${socketServerUrl}/api/socket`).catch(() => null);

    const socket = io(socketServerUrl, {
      path: "/api/socket",
      transports: ["polling", "websocket"],
      forceNew: true,
      autoConnect: false,
      reconnection: false,
      timeout: 8000,
      auth: internalSecret ? { token: internalSecret } : undefined,
    });

    await new Promise<void>((resolve, reject) => {
      let ackTimeout: ReturnType<typeof setTimeout> | null = null;
      let settled = false;

      const cleanup = () => {
        if (ackTimeout) clearTimeout(ackTimeout);
        socket.off("connect", handleConnect);
        socket.off("connect_error", handleError);
        socket.off("error", handleError);
      };

      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        cleanup();
        socket.disconnect();
        fn();
      };

      const handleConnect = () => {
        socket.emit(event, payload, () => {
          finish(() => resolve());
        });

        // Allow enough time for ack under Next dev; fail closed on timeout
        // so callers can log delivery issues instead of silent success.
        ackTimeout = setTimeout(() => {
          finish(() => reject(new Error(`emitSocketEvent ack timeout for ${event}`)));
        }, 4000);
      };

      const handleError = (error: Error) => {
        finish(() => reject(error));
      };

      socket.once("connect", handleConnect);
      socket.once("connect_error", handleError);
      socket.once("error", handleError);
      socket.connect();
    });
  } catch (error) {
    console.error("emitSocketEvent error:", error);
  }
}
