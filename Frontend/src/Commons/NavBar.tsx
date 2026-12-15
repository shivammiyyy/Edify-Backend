import logo from "../assets/image.png"

interface NavBarProps {
  onSignIn: () => void
  loading?: boolean
}

const NavBar = ({ onSignIn, loading = false }: NavBarProps) => {
  return (
    <nav className="sticky top-0 z-50 border-b border-slate-200/60 bg-slate-50/90 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-3">
            <img src={logo} alt="" className="h-9 w-9 object-contain" />
            <div>
              <span className="text-xl font-bold tracking-wide text-slate-900">EDIFY</span>
              <p className="-mt-0.5 text-[11px] uppercase tracking-[0.12em] text-slate-500">Knowledge OS</p>
            </div>
          </a>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="hidden rounded-lg border border-slate-300/80 bg-slate-100/30 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-teal-400 hover:text-teal-600 disabled:opacity-60 sm:block"
            >
              {loading ? "Loading…" : "Sign in"}
            </button>
            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="rounded-lg bg-pink-500 px-4 py-2 text-sm font-semibold text-on-accent shadow-md shadow-pink-900/30 transition hover:-translate-y-0.5 hover:bg-pink-600 disabled:opacity-60"
            >
              Get started
            </button>
          </div>
        </div>
      </div>
    </nav>
  )
}

export default NavBar
