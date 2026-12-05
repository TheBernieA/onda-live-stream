/** Build-time values electron-vite puts in main from .env files (MAIN_VITE_ prefix). */
interface ImportMetaEnv {
  /** Google desktop client's secret (.env.local; never committed). */
  readonly MAIN_VITE_GOOGLE_CLIENT_SECRET?: string;
  /** Facebook app ID (Meta App Dashboard › App settings › Basic). Public. */
  readonly MAIN_VITE_FACEBOOK_APP_ID?: string;
  /** Facebook client token (App settings › Advanced › Client token). Meta: not a secret. */
  readonly MAIN_VITE_FACEBOOK_CLIENT_TOKEN?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
