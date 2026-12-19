import { useState, type ReactNode } from "react"
import { Menu, Sparkles } from "lucide-react"
import type { ConversationSummary, CurrentUser } from "../../api"
import type { WorkspaceView } from "../../SearchPage/components/SideBar"
import SideBar from "../../SearchPage/components/SideBar"

interface AppShellProps {
  user: CurrentUser
  view: WorkspaceView
  title: string
  subtitle: string
  conversations: ConversationSummary[]
  activeConversationId: string | null
  onNavigate: (view: WorkspaceView) => void
  onNewConversation: () => void
  onSelectConversation: (id: string) => void
  onLogout: () => void
  loggingOut: boolean
  children: ReactNode
}

export default function AppShell({
  user,
  view,
  title,
  subtitle,
  conversations,
  activeConversationId,
  onNavigate,
  onNewConversation,
  onSelectConversation,
  onLogout,
  loggingOut,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("edify.sidebar-collapsed") === "true")
  const [mobileOpen, setMobileOpen] = useState(false)

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      localStorage.setItem("edify.sidebar-collapsed", String(!current))
      return !current
    })
  }
  const closeMobile = () => setMobileOpen(false)

  return (
    <div className="relative flex h-dvh min-h-[560px] overflow-hidden bg-canvas text-fg">
      <SideBar
        user={user}
        view={view}
        conversations={conversations}
        activeConversationId={activeConversationId}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onNavigate={onNavigate}
        onToggleCollapsed={toggleCollapsed}
        onCloseMobile={closeMobile}
        onNewConversation={onNewConversation}
        onSelectConversation={onSelectConversation}
        onLogout={onLogout}
        loggingOut={loggingOut}
      />
      <main className="relative flex min-w-0 flex-1 flex-col bg-canvas">
        <header className="relative z-10 flex min-h-16 items-center gap-3 border-b border-line bg-canvas px-4 md:px-7">
          <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"
            className="rounded-md p-2 text-muted hover:bg-subtle md:hidden">
            <Menu size={19} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-fg">{title}</p>
            <p className="hidden truncate text-xs text-muted sm:block">{subtitle}</p>
          </div>
          {view === "chat" && (
            <div className="hidden items-center gap-2 rounded-full border border-accent/30 bg-accent-soft/35 px-3 py-1.5 text-xs font-medium text-accent-hover sm:flex">
              <Sparkles size={14} /> Private knowledge search
            </div>
          )}
        </header>
        {children}
      </main>
    </div>
  )
}
