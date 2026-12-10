import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { API_URL, REALTIME_MODE, tokenStore } from '../lib/config';
import { useLatest } from '../lib/hooks';
import { PollingTransport, SocketTransport, type RealtimeTransport } from '../lib/realtime';
import { useAuth } from './AuthContext';

interface RealtimeValue {
  /** The active realtime connection (Socket.IO or HTTP polling), or null while connecting. */
  socket: RealtimeTransport | null;
  connected: boolean;
  onlineUserIds: Set<string>;
  unreadDmCount: number;
  isOnline: (userId: string) => boolean;
}

const RealtimeContext = createContext<RealtimeValue | null>(null);

async function createSocketTransport(): Promise<RealtimeTransport> {
  // Loaded on demand, so polling-only builds (Vercel) never fetch or start Socket.IO.
  const { io } = await import('socket.io-client');
  const options = {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: (cb: (data: { token?: string }) => void) => cb({ token: tokenStore.get() ?? undefined }),
  };
  return new SocketTransport(API_URL ? io(API_URL, options) : io(options));
}

/** "auto" asks the server; if that fails, poll (never risk failing WebSocket handshakes). */
async function resolveMode(): Promise<'socket' | 'polling'> {
  if (REALTIME_MODE !== 'auto') return REALTIME_MODE;
  try {
    return (await api.health()).realtime;
  } catch {
    return 'polling';
  }
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, verifySession } = useAuth();
  const userId = user?.id;
  const [socket, setSocket] = useState<RealtimeTransport | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [unreadDmCount, setUnreadDmCount] = useState(0);
  const verifyRef = useLatest(verifySession);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let transport: RealtimeTransport | null = null;

    void (async () => {
      const mode = await resolveMode();
      if (cancelled) return;
      const t = mode === 'polling' ? new PollingTransport() : await createSocketTransport();
      if (cancelled) {
        t.close();
        return;
      }
      transport = t;
      t.on('connect', () => setConnected(true));
      t.on('disconnect', () => setConnected(false));
      t.on('connect_error', (err: Error) => {
        setConnected(false);
        // A rejected handshake is not proof the session is gone: confirm with /auth/me first.
        if (err.message === 'unauthorized') void verifyRef.current();
      });
      t.on('presence:update', ({ onlineUserIds }: { onlineUserIds: string[] }) => {
        setOnlineUserIds(new Set(onlineUserIds));
      });
      t.on('dm:unread', ({ count }: { count: number }) => setUnreadDmCount(count));
      setSocket(t);
    })();

    return () => {
      cancelled = true;
      transport?.close();
      setSocket(null);
      setConnected(false);
    };
  }, [userId, verifyRef]);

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

/** Subscribes to a realtime event for the lifetime of the component; the handler may change freely. */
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

/** Sends an event and waits for the server's acknowledgement. */
export async function emitWithAck<T>(socket: RealtimeTransport | null, event: string, payload: unknown): Promise<T> {
  if (!socket || !socket.connected) throw new Error('You are offline. Reconnecting…');
  return socket.request<T>(event, payload);
}
