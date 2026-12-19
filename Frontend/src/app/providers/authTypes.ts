import type { CurrentUser } from "../../api"

export interface AuthContextValue {
  user: CurrentUser | null
  loading: boolean
  error: string
  loggingOut: boolean
  signIn: () => void
  signOut: () => Promise<void>
  reload: () => Promise<void>
}
