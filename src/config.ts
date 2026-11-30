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

/** Placeholder fallbacks — never real secrets; used only so builds succeed without vars. */
const FALLBACK_URL = ''
const FALLBACK_KEY = ''

export const supabaseConfig = {
  url: envUrl || FALLBACK_URL,
  anonKey: envKey || FALLBACK_KEY,
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseConfig.url && supabaseConfig.anonKey)
}
