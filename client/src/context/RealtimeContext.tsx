import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_URL, tokenStore } from '../lib/config';
import { useLatest } from '../lib/hooks';
import { useAuth } from './AuthContext';

interface RealtimeValue {
  socket: Socket | null;
  connected: boolean;
  onlineUserIds: Set<string>;
  unreadDmCount: number;
  isOnline: (userId: string) => boolean;
}

const RealtimeContext = createContext<RealtimeValue | null>(null);

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const userId = user?.id;
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [unreadDmCount, setUnreadDmCount] = useState(0);
  const logoutRef = useLatest(logout);

  useEffect(() => {
    if (!userId) return;
    // Same origin: the session cookie rides along with the handshake. Separate API host: send the token.
    const options = {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      auth: (cb: (data: { token?: string }) => void) => cb({ token: tokenStore.get() ?? undefined }),
    };
    const s = API_URL ? io(API_URL, options) : io(options);
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', (err) => {
      setConnected(false);
      if (err.message === 'unauthorized') void logoutRef.current();
    });
    s.on('presence:update', ({ onlineUserIds }: { onlineUserIds: string[] }) => {
      setOnlineUserIds(new Set(onlineUserIds));
    });
    s.on('dm:unread', ({ count }: { count: number }) => setUnreadDmCount(count));
    setSocket(s);
    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [userId, logoutRef]);

  const isOnline = useCallback((id: string) => onlineUserIds.has(id), [onlineUserIds]);

  const value = useMemo(
    () => ({ socket, connected, onlineUserIds, unreadDmCount, isOnline }),
    [socket, connected, onlineUserIds, unreadDmCount, isOnline],
  );
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeValue {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used inside <RealtimeProvider>');
  return ctx;
}

/** Subscribes to a Socket.IO event for the lifetime of the component; the handler may change freely. */
export function useSocketEvent<T>(event: string, handler: (payload: T) => void): void {
  const { socket } = useRealtime();
  const handlerRef = useLatest(handler);
  useEffect(() => {
    if (!socket) return;
    const listener = (payload: T) => handlerRef.current(payload);
    socket.on(event, listener);
    return () => {
      socket.off(event, listener);
    };
  }, [socket, event, handlerRef]);
}

/** Emits an event and waits for the server's acknowledgement. */
export async function emitWithAck<T>(socket: Socket | null, event: string, payload: unknown): Promise<T> {
  if (!socket || !socket.connected) throw new Error('You are offline. Reconnecting…');
  try {
    return (await socket.timeout(8000).emitWithAck(event, payload)) as T;
  } catch {
    throw new Error('The server did not respond in time. Please try again.');
  }
}
