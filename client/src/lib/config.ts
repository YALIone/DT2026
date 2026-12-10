/**
 * Backend location. Empty (the default) means same origin: in development the Vite proxy forwards
 * /api and /socket.io to localhost:4000, and in production the API server can serve this app itself.
 * Set VITE_API_URL (e.g. https://confnet-api.onrender.com) when the frontend is hosted separately.
 */
export const API_URL = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '');

/**
 * A separately hosted API is a different site, so the HTTP-only session cookie is not reliably sent
 * (SameSite rules, third-party cookie blocking). In that mode the session token is kept in
 * localStorage and sent as a Bearer token instead.
 */
export const USE_BEARER_TOKEN = API_URL !== '';

const TOKEN_KEY = 'confnet.session';

export const tokenStore = {
  get(): string | null {
    return USE_BEARER_TOKEN ? localStorage.getItem(TOKEN_KEY) : null;
  },
  set(token: string | undefined): void {
    if (USE_BEARER_TOKEN && token) localStorage.setItem(TOKEN_KEY, token);
  },
  clear(): void {
    localStorage.removeItem(TOKEN_KEY);
  },
};
