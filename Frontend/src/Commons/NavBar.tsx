interface NavBarProps {
  onSignIn: () => void
  loading?: boolean
}

const NavBar = ({ onSignIn, loading = false }: NavBarProps) => {
  return (
    <nav className="sticky top-0 z-50 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-fg text-sm font-semibold text-canvas">E</span>
            <span className="text-base font-semibold tracking-tight text-fg">Edify</span>
          </a>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-5 text-sm text-muted md:flex">
              <a href="#product" className="hover:text-fg">Product</a>
              <a href="#security" className="hover:text-fg">Security</a>
              <a href="#integrations" className="hover:text-fg">Integrations</a>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="hidden rounded-md px-3 py-2 text-sm font-medium text-fg hover:bg-subtle disabled:opacity-60 sm:block"
            >
              {loading ? "Loading…" : "Sign in"}
            </button>
            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-60"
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
