/** Build-time / runtime config. Missing Supabase keys → guest-only mode. */

const SITE_URL = 'https://removeableox.github.io/choir-sight/'

export const siteConfig = {
  siteUrl: SITE_URL,
  redirectUrl: SITE_URL,
  /** Auth redirect for magic links / OAuth on the Pages subpath. */
  authCallbackPath: './',
} as const

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''

/**
 * Publishable client defaults (safe in the browser with RLS).
 * Prefer GitHub Actions repo variables VITE_SUPABASE_* at build time;
 * these fallbacks keep Pages / single-file builds working when vars aren't set.
 * Never put a service_role key here.
 */
const FALLBACK_URL = 'https://rtjptsjwilxsilesadfv.supabase.co'
const FALLBACK_KEY = 'sb_publishable_QjGt034C41GH2bJ_6JH42A_pxhlg4qx'

export const supabaseConfig = {
  url: envUrl || FALLBACK_URL,
  anonKey: envKey || FALLBACK_KEY,
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseConfig.url && supabaseConfig.anonKey)
}
