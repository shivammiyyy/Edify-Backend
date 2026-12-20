import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { ApiError, api, signInUrl, type CurrentUser } from "../../api"
import { AuthContext } from "./authContext"

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [loggingOut, setLoggingOut] = useState(false)

  const fetchSession = useCallback(async () => {
    try {
      return { user: await api.me(), error: "" }
    } catch (cause) {
      if (!(cause instanceof ApiError && cause.status === 401)) {
        return {
          user: null,
          error: cause instanceof Error ? cause.message : "Could not connect to the service.",
        }
      }
      return { user: null, error: "" }
    }
  }, [])

  const reload = useCallback(async () => {
    setLoading(true)
    setError("")
    const result = await fetchSession()
    setUser(result.user)
    setError(result.error)
    setLoading(false)
  }, [fetchSession])

  useEffect(() => {
    let active = true
    void fetchSession().then((result) => {
      if (!active) return
      setUser(result.user)
      setError(result.error)
      setLoading(false)
    })
    return () => { active = false }
  }, [fetchSession])

  const signIn = useCallback(() => window.location.assign(signInUrl), [])

  const signOut = useCallback(async () => {
    setLoggingOut(true)
    setError("")
    try {
      await api.logout()
      setUser(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.")
    } finally {
      setLoggingOut(false)
    }
  }, [])

  const value = useMemo(() => ({
    user, loading, error, loggingOut, signIn, signOut, reload,
  }), [user, loading, error, loggingOut, signIn, signOut, reload])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
