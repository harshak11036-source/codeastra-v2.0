/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL for the backend API (full URL incl. /api in split-host deploys) */
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_APP_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
