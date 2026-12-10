/**
 * Backend location. Empty (the default) means same origin: in development the Vite proxy forwards
 * /api and /socket.io to localhost:4000, and on Vercel the API is a function under /api.
 * Set VITE_API_URL (e.g. https://confnet-api.onrender.com) only when the API is hosted elsewhere.
 */
export const API_URL = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '');

/**
 * Realtime transport, fixed at build time:
 *  - "polling": HTTP polling only; Socket.IO is never loaded (Vercel builds default to this)
 *  - "socket":  Socket.IO only
 *  - "auto":    ask GET /api/health which one the server supports (local dev, self-hosting)
 */
export const REALTIME_MODE: 'auto' | 'socket' | 'polling' = __CONFNET_REALTIME_MODE__;

const TOKEN_KEY = 'confnet.session';

/**
 * The session token lives in localStorage and is sent as `Authorization: Bearer` on every request.
 * That works the same on any host, unlike cookies (proxies, SameSite rules, stale cookies from older
 * deployments). Reads always go to localStorage, so a token written at login is used immediately.
 */
export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null; // storage disabled (privacy mode): fall back to the cookie
    }
  },
  set(token: string | undefined): void {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage disabled: the HTTP-only cookie still carries the session on same-origin hosts */
    }
  },
  clear(): void {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};
