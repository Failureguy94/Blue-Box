import { io, type Socket } from 'socket.io-client';
import { getAccessToken, API_URL } from './api';

let socket: Socket | null = null;

/** Connects the realtime socket (idempotent). */
export function connectSocket(): Socket {
  if (socket?.connected) return socket;

  const base = API_URL.replace(/\/api\/v1$/, '');
  socket = io(base, {
    auth: { token: getAccessToken() },
    withCredentials: true,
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
