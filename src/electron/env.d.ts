/** Build-time values electron-vite puts in main from .env files (MAIN_VITE_ prefix). */
interface ImportMetaEnv {
  /** Google desktop client's secret (.env.local; never committed). */
  readonly MAIN_VITE_GOOGLE_CLIENT_SECRET?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
