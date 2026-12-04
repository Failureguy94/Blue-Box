import { io, type Socket } from "socket.io-client";
import { getAccessToken, API_URL } from "./api";

let socket: Socket | null = null;

/** Connects the realtime socket (idempotent). */
export function connectSocket(): Socket {
  // Return the existing socket even while it is still connecting — checking
  // `.connected` here created a second, leaked socket on rapid calls.
  if (socket) return socket;

  const base = API_URL.replace(/\/api\/v1$/, "");
  socket = io(base, {
    // A callback is re-evaluated on every (re)connect, so reconnects use the
    // current access token rather than the one from first login, which
    // expires after 15 minutes and would get the socket rejected.
    auth: (cb) => cb({ token: getAccessToken() }),
    withCredentials: true
  });
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

export function getSocket(): Socket | null {
  return socket;
}
