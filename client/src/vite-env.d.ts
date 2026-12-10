/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API / Socket.IO server, without a trailing slash. Empty = same origin. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
