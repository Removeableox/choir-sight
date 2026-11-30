import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured } from '../../config'
import { getSupabase, authRedirectTo } from '../supabase/client'
import {
  deleteAllUserData,
  fetchCloudProgress,
  upsertAttempts,
  upsertCloudProgress,
  upsertProfile,
} from '../supabase/progressApi'
import { mergeGuestIntoAccount } from './mergeProgress'
import { defaultProgress, loadProgress, saveProgress } from '../game/progress'
import type { PlayerProgress } from '../game/types'
import { emptyMastery, loadMastery, saveMastery } from '../mastery/engine'
import type { MasteryState } from '../mastery/types'
import {
  backoffMs,
  dedupeByClientId,
  enqueueAttempt,
  loadQueue,
  removeAttempts,
  saveQueue,
  type QueuedAttempt,
  type SyncStatus,
} from '../sync/queue'
import type { AttemptSample } from '../mastery/types'

declare global {
  interface Window {
    __choirSightAuthDemo?: {
      simulateSignedIn: (name?: string) => void
      simulateOffline: () => void
      clear: () => void
    }
  }
}

interface AuthContextValue {
  configured: boolean
  user: User | null
  session: Session | null
  displayName: string
  syncStatus: SyncStatus
  mastery: MasteryState
  setMastery: (m: MasteryState | ((prev: MasteryState) => MasteryState)) => void
  applyRemoteProgress: (p: PlayerProgress) => void
  onProgressMerged?: (p: PlayerProgress) => void
  signInWithPassword: (email: string, password: string) => Promise<string | null>
  signUpWithPassword: (email: string, password: string, name?: string) => Promise<string | null>
  signInWithMagicLink: (email: string) => Promise<string | null>
  signInWithGoogle: () => Promise<string | null>
  signOut: () => Promise<void>
  deleteAccount: () => Promise<string | null>
  queueAttempt: (sample: AttemptSample) => void
  flushSync: () => Promise<void>
  setProgressBridge: (fns: {
    getProgress: () => PlayerProgress
    replaceProgress: (p: PlayerProgress) => void
  }) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({
  children,
  onMergedProgress,
}: {
  children: ReactNode
  onMergedProgress?: (p: PlayerProgress) => void
}) {
  const configured = isSupabaseConfigured()
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [mastery, setMasteryState] = useState<MasteryState>(() =>
    typeof window !== 'undefined' ? loadMastery() : emptyMastery(),
  )
  const [queue, setQueue] = useState<QueuedAttempt[]>(() =>
    typeof window !== 'undefined' ? loadQueue() : [],
  )
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    configured ? (navigator.onLine ? 'synced' : 'offline') : 'guest',
  )
  const bridgeRef = useRef<{
    getProgress: () => PlayerProgress
    replaceProgress: (p: PlayerProgress) => void
  } | null>(null)
  const onMergedRef = useRef(onMergedProgress)
  onMergedRef.current = onMergedProgress
  const flushing = useRef(false)

  const setMastery = useCallback((m: MasteryState | ((prev: MasteryState) => MasteryState)) => {
    setMasteryState((prev) => {
      const next = typeof m === 'function' ? m(prev) : m
      saveMastery(next)
      return next
    })
  }, [])

  const setProgressBridge = useCallback(
    (fns: { getProgress: () => PlayerProgress; replaceProgress: (p: PlayerProgress) => void }) => {
      bridgeRef.current = fns
    },
    [],
  )

  const applyRemoteProgress = useCallback((p: PlayerProgress) => {
    bridgeRef.current?.replaceProgress(p)
    onMergedRef.current?.(p)
  }, [])

  const mergeOnSignIn = useCallback(
    async (uid: string) => {
      const guestProgress = bridgeRef.current?.getProgress() ?? loadProgress()
      const guestMastery = loadMastery()
      let cloud = null
      try {
        cloud = await fetchCloudProgress(uid)
      } catch {
        cloud = null
      }
      const account = cloud ?? {
        progress: defaultProgress(guestProgress.preferredPart),
        mastery: emptyMastery(),
      }
      const merged = mergeGuestIntoAccount(
        { progress: guestProgress, mastery: guestMastery },
        account,
      )
      saveProgress(merged.progress)
      saveMastery(merged.mastery)
      setMastery(merged.mastery)
      bridgeRef.current?.replaceProgress(merged.progress)
      onMergedRef.current?.(merged.progress)
      try {
        await upsertCloudProgress(uid, merged.progress, merged.mastery)
        await upsertProfile(uid, {
          display_name:
            merged.progress.preferredPart &&
            (session?.user.user_metadata?.full_name as string | undefined),
          voice_part: merged.progress.preferredPart,
          range_low: merged.progress.userRangeMinMidi,
          range_high: merged.progress.userRangeMaxMidi,
        })
      } catch {
        /* offline ok */
      }
    },
    [setMastery, session?.user.user_metadata?.full_name],
  )

  useEffect(() => {
    if (!configured) {
      setSyncStatus('guest')
      return
    }
    const sb = getSupabase()
    if (!sb) return
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setUser(data.session?.user ?? null)
      if (data.session?.user) void mergeOnSignIn(data.session.user.id)
    })
    const { data: sub } = sb.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setUser(next?.user ?? null)
      if (next?.user) void mergeOnSignIn(next.user.id)
    })
    return () => sub.subscription.unsubscribe()
  }, [configured, mergeOnSignIn])

  const flushSync = useCallback(async () => {
    if (!configured || !user) {
      setSyncStatus(configured ? (navigator.onLine ? 'synced' : 'offline') : 'guest')
      return
    }
    if (!navigator.onLine) {
      setSyncStatus('offline')
      return
    }
    if (flushing.current) return
    flushing.current = true
    setSyncStatus('syncing')
    try {
      const progress = bridgeRef.current?.getProgress() ?? loadProgress()
      await upsertCloudProgress(user.id, progress, mastery)
      const q = dedupeByClientId(loadQueue())
      if (q.length) {
        const ready = q.filter((item) => Date.now() >= item.createdAt + backoffMs(item.tries))
        if (ready.length) {
          const ids = await upsertAttempts(user.id, ready)
          const next = removeAttempts(q, ids)
          saveQueue(next)
          setQueue(next)
        }
      }
      setSyncStatus('synced')
    } catch {
      setSyncStatus(navigator.onLine ? 'synced' : 'offline')
    } finally {
      flushing.current = false
    }
  }, [configured, user, mastery])

  useEffect(() => {
    const onOnline = () => void flushSync()
    const onOffline = () => setSyncStatus(configured && user ? 'offline' : 'guest')
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [flushSync, configured, user])

  useEffect(() => {
    if (!user) return
    const t = window.setInterval(() => void flushSync(), 12_000)
    return () => window.clearInterval(t)
  }, [user, flushSync])

  const queueAttempt = useCallback(
    (sample: AttemptSample) => {
      setQueue((prev) => {
        const next = enqueueAttempt(prev, sample)
        saveQueue(next)
        return next
      })
      if (user && navigator.onLine) void flushSync()
    },
    [user, flushSync],
  )

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const sb = getSupabase()
    if (!sb) return 'Accounts are not configured yet — continue as guest.'
    const { error } = await sb.auth.signInWithPassword({ email, password })
    return error?.message ?? null
  }, [])

  const signUpWithPassword = useCallback(async (email: string, password: string, name?: string) => {
    const sb = getSupabase()
    if (!sb) return 'Accounts are not configured yet — continue as guest.'
    const { error } = await sb.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: authRedirectTo(),
        data: { full_name: name },
      },
    })
    return error?.message ?? null
  }, [])

  const signInWithMagicLink = useCallback(async (email: string) => {
    const sb = getSupabase()
    if (!sb) return 'Accounts are not configured yet — continue as guest.'
    const { error } = await sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: authRedirectTo() },
    })
    return error?.message ?? null
  }, [])

  const signInWithGoogle = useCallback(async () => {
    const sb = getSupabase()
    if (!sb) return 'Accounts are not configured yet — continue as guest.'
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: authRedirectTo() },
    })
    return error?.message ?? null
  }, [])

  const signOut = useCallback(async () => {
    const sb = getSupabase()
    await sb?.auth.signOut()
    setUser(null)
    setSession(null)
    setSyncStatus(configured ? 'synced' : 'guest')
  }, [configured])

  const deleteAccount = useCallback(async () => {
    if (!user) return 'Not signed in'
    try {
      await deleteAllUserData(user.id)
      // Client cannot always delete auth.users without a service role; wipe app data + sign out.
      localStorage.removeItem('choir-sight-progress-v1')
      localStorage.removeItem('choir-sight-mastery-v1')
      localStorage.removeItem('choir-sight-sync-queue-v1')
      await signOut()
      bridgeRef.current?.replaceProgress(defaultProgress())
      setMastery(emptyMastery())
      return null
    } catch (e) {
      return e instanceof Error ? e.message : 'Could not delete account data'
    }
  }, [user, signOut, setMastery])

  const [demoUserName, setDemoUserName] = useState<string | null>(null)
  const [demoSync, setDemoSync] = useState<SyncStatus | null>(null)

  useEffect(() => {
    window.__choirSightAuthDemo = {
      simulateSignedIn: (name = 'Caleb') => {
        setDemoUserName(name)
        setDemoSync('synced')
      },
      simulateOffline: () => setDemoSync('offline'),
      clear: () => {
        setDemoUserName(null)
        setDemoSync(null)
      },
    }
    return () => {
      delete window.__choirSightAuthDemo
    }
  }, [])

  const displayName =
    demoUserName ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split('@')[0] ||
    'Guest'

  const resolvedSync: SyncStatus =
    demoSync ?? (!configured ? 'guest' : !user ? 'guest' : syncStatus)

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      user: demoUserName
        ? ({
            id: 'demo',
            email: 'demo@choir.sight',
            user_metadata: { full_name: demoUserName },
            app_metadata: {},
            aud: 'authenticated',
            created_at: new Date().toISOString(),
          } as unknown as User)
        : user,
      session,
      displayName,
      syncStatus: resolvedSync,
      mastery,
      setMastery,
      applyRemoteProgress,
      signInWithPassword,
      signUpWithPassword,
      signInWithMagicLink,
      signInWithGoogle,
      signOut,
      deleteAccount,
      queueAttempt,
      flushSync,
      setProgressBridge,
    }),
    [
      configured,
      user,
      demoUserName,
      session,
      displayName,
      resolvedSync,
      mastery,
      setMastery,
      applyRemoteProgress,
      signInWithPassword,
      signUpWithPassword,
      signInWithMagicLink,
      signInWithGoogle,
      signOut,
      deleteAccount,
      queueAttempt,
      flushSync,
      setProgressBridge,
    ],
  )

  // silence unused queue lint in render — status uses queueSync
  void queue

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth requires AuthProvider')
  return ctx
}
