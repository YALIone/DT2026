/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API / Socket.IO server, without a trailing slash. Empty = same origin. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Injected by vite.config.ts: VITE_REALTIME_MODE, or "polling" on Vercel builds, else "auto". */
declare const __CONFNET_REALTIME_MODE__: 'auto' | 'socket' | 'polling';
