import type { Socket } from 'socket.io-client';
import { api, errorMessage } from './api';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Listener = (payload: any) => void;

/**
 * What the UI needs from a realtime connection. Two implementations share the same event names:
 * Socket.IO (long-running server) and HTTP polling (serverless hosting such as Vercel).
 * Lifecycle events: "connect", "disconnect", "connect_error".
 */
export interface RealtimeTransport {
  readonly mode: 'socket' | 'polling';
  readonly connected: boolean;
  on(event: string, listener: Listener): void;
  off(event: string, listener: Listener): void;
  /** Fire-and-forget event (typing indicators, read receipts). */
  emit(event: string, payload?: unknown): void;
  /** Event with a server acknowledgement (sending messages). */
  request<T>(event: string, payload: unknown): Promise<T>;
  close(): void;
}

export class SocketTransport implements RealtimeTransport {
  readonly mode = 'socket' as const;

  constructor(private readonly socket: Socket) {}

  get connected(): boolean {
    return this.socket.connected;
  }
  on(event: string, listener: Listener): void {
    this.socket.on(event, listener);
  }
  off(event: string, listener: Listener): void {
    this.socket.off(event, listener);
  }
  emit(event: string, payload?: unknown): void {
    this.socket.emit(event, payload);
  }
  async request<T>(event: string, payload: unknown): Promise<T> {
    if (!this.socket.connected) throw new Error('You are offline. Reconnecting…');
    try {
      return (await this.socket.timeout(8000).emitWithAck(event, payload)) as T;
    } catch {
      throw new Error('The server did not respond in time. Please try again.');
    }
  }
  close(): void {
    this.socket.disconnect();
  }
}

const VISIBLE_INTERVAL_MS = 2500;
const HIDDEN_INTERVAL_MS = 15000;

/**
 * Polls GET /api/realtime/poll for new events, presence and the unread count, and turns client
 * events into REST calls. Polls quickly while the tab is visible, slowly when hidden, immediately
 * after sending, and backs off on errors.
 */
export class PollingTransport implements RealtimeTransport {
  readonly mode = 'polling' as const;
  connected = false;

  private listeners = new Map<string, Set<Listener>>();
  private cursor: string | undefined;
  private timer: number | undefined;
  private inFlight = false;
  private pollAgain = false;
  private closed = false;
  private failures = 0;
  private lastPresence = '';
  private lastUnread = -1;

  constructor() {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.schedule(0);
  }

  on(event: string, listener: Listener): void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
  }
  off(event: string, listener: Listener): void {
    this.listeners.get(event)?.delete(listener);
  }
  private dispatch(event: string, payload?: unknown): void {
    this.listeners.get(event)?.forEach((listener) => listener(payload));
  }

  emit(event: string, payload?: unknown): void {
    const ignore = () => undefined;
    if (event === 'general:typing') {
      api.sendTyping({ scope: 'general', isTyping: payload === true }).catch(ignore);
    } else if (event === 'dm:typing') {
      const { to, isTyping } = payload as { to: string; isTyping: boolean };
      api.sendTyping({ scope: 'dm', to, isTyping }).catch(ignore);
    } else if (event === 'dm:read') {
      api.markRead((payload as { partnerId: string }).partnerId).catch(ignore);
    }
  }

  async request<T>(event: string, payload: unknown): Promise<T> {
    try {
      let message: unknown;
      if (event === 'general:send') {
        ({ message } = await api.sendGeneral((payload as { content: string }).content));
      } else if (event === 'dm:send') {
        const { to, content } = payload as { to: string; content: string };
        ({ message } = await api.sendDirect(to, content));
      } else {
        throw new Error(`Unsupported realtime request: ${event}`);
      }
      this.pollSoon();
      return { ok: true, message } as T;
    } catch (err) {
      return { ok: false, error: errorMessage(err) } as T;
    }
  }

  close(): void {
    this.closed = true;
    window.clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onVisibilityChange = () => {
    if (document.visibilityState === 'visible') this.pollSoon();
  };

  private pollSoon(): void {
    if (this.inFlight) this.pollAgain = true;
    else this.schedule(100);
  }

  private schedule(delay: number): void {
    window.clearTimeout(this.timer);
    if (!this.closed) this.timer = window.setTimeout(() => void this.poll(), delay);
  }

  private nextDelay(): number {
    if (this.failures > 0) return Math.min(30_000, 2000 * 2 ** this.failures);
    return document.visibilityState === 'visible' ? VISIBLE_INTERVAL_MS : HIDDEN_INTERVAL_MS;
  }

  private async poll(): Promise<void> {
    if (this.inFlight || this.closed) return;
    this.inFlight = true;
    try {
      const data = await api.realtimePoll(this.cursor);
      if (this.closed) return;
      this.failures = 0;
      if (!this.connected) {
        this.connected = true;
        this.dispatch('connect');
      }
      this.cursor = data.cursor;
      for (const event of data.events) this.dispatch(event.type, event.payload);

      const presence = [...data.onlineUserIds].sort().join(',');
      if (presence !== this.lastPresence) {
        this.lastPresence = presence;
        this.dispatch('presence:update', { onlineUserIds: data.onlineUserIds });
      }
      if (data.unreadCount !== this.lastUnread) {
        this.lastUnread = data.unreadCount;
        this.dispatch('dm:unread', { count: data.unreadCount });
      }
    } catch (err) {
      // Any failure, including 401, only backs off. The API client reports 401s to the auth layer,
      // which confirms with /auth/me before signing out (and that unmounts this transport).
      this.failures += 1;
      if (this.connected) {
        this.connected = false;
        this.dispatch('disconnect');
      }
    } finally {
      this.inFlight = false;
      const again = this.pollAgain;
      this.pollAgain = false;
      this.schedule(again ? 0 : this.nextDelay());
    }
  }
}
