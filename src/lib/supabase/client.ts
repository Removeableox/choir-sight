import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabaseConfig, siteConfig } from '../../config'

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null
  if (!client) {
    client = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  }
  return client
}

export function authRedirectTo(): string {
  if (typeof window === 'undefined') return siteConfig.redirectUrl
  // Prefer current origin + path so Pages subpath and localhost both work.
  const url = new URL(window.location.href)
  url.hash = ''
  url.search = ''
  // Strip trailing index.html if present
  if (url.pathname.endsWith('index.html')) {
    url.pathname = url.pathname.slice(0, -'index.html'.length)
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url.toString()
}
