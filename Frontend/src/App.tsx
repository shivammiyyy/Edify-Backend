import { LoaderCircle, RefreshCw } from "lucide-react"
import { Navigate, Route, Routes } from "react-router-dom"
import { useAuth } from "./app/providers/useAuth"
import { Index as LandingPage } from "./LandingPage/Index"
import Workspace from "./SearchPage/Index"
import "./App.css"

function App() {
  const { user, loading, error, loggingOut, signIn, signOut, reload } = useAuth()

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center gap-3 bg-canvas text-sm text-muted">
        <LoaderCircle className="animate-spin" size={19} /> Connecting to your workspace…
      </main>
    )
  }

  return (
    <>
      {error && (
        <div role="alert" className="fixed inset-x-4 top-4 z-[60] mx-auto flex max-w-2xl items-center justify-between gap-4 rounded-lg border border-danger/30 bg-surface px-4 py-3 text-sm text-danger shadow-lg">
          <span>{error}{!user ? " Make sure the backend is running, then try again." : ""}</span>
          <button type="button" onClick={() => void reload()} className="inline-flex shrink-0 items-center gap-2 font-medium">
            <RefreshCw size={15} />Retry
          </button>
        </div>
      )}
      <Routes>
        <Route path="/" element={user ? <Navigate to="/app" replace /> : <LandingPage onSignIn={signIn} />} />
        <Route path="/app/*" element={user
          ? <Workspace user={user} onLogout={() => void signOut()} loggingOut={loggingOut} />
          : <Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to={user ? "/app" : "/"} replace />} />
      </Routes>
    </>
  )
}

export default App
