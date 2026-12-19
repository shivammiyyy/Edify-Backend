import { useNavigate } from "react-router-dom"
import {
  FileText,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  ShieldCheck,
  Settings2,
  X,
} from "lucide-react"
import type { ConversationSummary, CurrentUser } from "../../api"

export type WorkspaceView = "dashboard" | "chat" | "documents" | "users" | "settings"

interface SideBarProps {
  user: CurrentUser
  view: WorkspaceView
  conversations: ConversationSummary[]
  activeConversationId: string | null
  collapsed: boolean
  mobileOpen: boolean
  onNavigate: (view: WorkspaceView) => void
  onToggleCollapsed: () => void
  onCloseMobile: () => void
  onNewConversation: () => void
  onSelectConversation: (id: string) => void
  onLogout: () => void
  loggingOut: boolean
}

const SideBar = ({
  user,
  view,
  conversations,
  activeConversationId,
  collapsed,
  mobileOpen,
  onNavigate,
  onToggleCollapsed,
  onCloseMobile,
  onNewConversation,
  onSelectConversation,
  onLogout,
  loggingOut,
}: SideBarProps) => {
  const navigate = useNavigate()
  const canManageUsers = user.role === "ADMIN" || user.role === "CUSTODIAN"
  const compact = collapsed && !mobileOpen

  const navItems: { id: WorkspaceView; label: string; icon: typeof Search; path: string }[] = [
    { id: "dashboard", label: "Overview", icon: LayoutDashboard, path: "/app" },
    { id: "chat", label: "Assistant", icon: MessageSquare, path: "/app/assistant" },
    { id: "documents", label: "Knowledge", icon: FileText, path: "/app/knowledge" },
  ]
  if (canManageUsers) navItems.push({ id: "users", label: "Access", icon: ShieldCheck, path: "/app/access" })

  return (
    <>
      {mobileOpen && <button type="button" aria-label="Close navigation" onClick={onCloseMobile}
        className="fixed inset-0 z-40 bg-black/60 md:hidden" />}
      <aside       className={`fixed inset-y-0 left-0 z-50 flex h-dvh shrink-0 flex-col border-r border-line bg-surface text-fg transition-all md:static md:z-auto md:h-full md:translate-x-0 ${
        mobileOpen ? "translate-x-0" : "-translate-x-full"
      } ${collapsed ? "w-64 md:w-[4.5rem]" : "w-64"} ${mobileOpen ? "md:translate-x-0" : ""}`}>
      <div className={`flex h-16 items-center border-b border-line ${compact ? "justify-center px-2" : "gap-3 px-5"}`}>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-fg text-sm font-semibold text-canvas">E</span>
        {!compact && <div className="min-w-0 flex-1">
          <p className="font-semibold tracking-wide">EDIFY</p>
          <p className="text-xs text-muted">Knowledge workspace</p>
        </div>}
        <button type="button" onClick={onCloseMobile} aria-label="Close navigation"
          className="rounded-lg p-2 text-muted hover:bg-line/70 md:hidden">
          <X size={17} />
        </button>
        {!compact && <button type="button" onClick={onToggleCollapsed} aria-label="Collapse sidebar"
          className="rounded-lg p-2 text-muted hover:bg-line/70"><PanelLeftClose size={16} /></button>}
        {compact && <button type="button" onClick={onToggleCollapsed} aria-label="Expand sidebar"
          className="rounded-lg p-2 text-muted hover:bg-line/70"><PanelLeftOpen size={16} /></button>}
        </div>

      <nav className="space-y-1 px-3 py-5" aria-label="Workspace">
        {navItems.map(({ id, label, icon: Icon, path }) => (
          <button
            key={id}
            type="button"
            onClick={() => { onNavigate(id); navigate(path); onCloseMobile() }}
            aria-current={view === id ? "page" : undefined}
            title={compact ? label : undefined}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-3 text-left text-sm transition ${compact ? "justify-center" : ""} ${
              view === id
                ? "bg-accent-soft font-medium text-accent"
                : "text-muted hover:bg-subtle hover:text-fg"
            }`}
          >
            <Icon size={18} />
            {!compact && label}
          </button>
        ))}
        <button type="button" onClick={() => { onNavigate("settings"); navigate("/app/settings"); onCloseMobile() }}
          aria-current={view === "settings" ? "page" : undefined}
          title={compact ? "Settings" : undefined}
          className={`flex w-full items-center gap-3 rounded-md px-3 py-3 text-left text-sm transition ${compact ? "justify-center" : ""} ${
            view === "settings" ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-subtle hover:text-fg"
          }`}>
          <Settings2 size={18} />{!compact && "Settings"}
        </button>
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-3">
        <button
          type="button"
          onClick={() => { onNewConversation(); navigate("/app/assistant"); onCloseMobile() }}
          title={compact ? "New conversation" : undefined}
          className={`mb-5 flex w-full items-center justify-center gap-2 rounded-md border border-line/70 bg-subtle/50 px-3 py-2.5 text-sm font-medium text-fg hover:border-accent hover:bg-accent-soft/30 ${compact ? "md:px-2" : ""}`}
        >
          <Plus size={16} />
          {!compact && "New conversation"}
        </button>
        {!compact && <div className="mb-3 flex items-center gap-2 px-3 text-xs font-semibold uppercase tracking-wider text-muted">
          <MessageSquare size={14} />
          Conversations
        </div>}
        {conversations.length ? (
          <div className="space-y-1">
            {conversations.slice(0, compact ? 8 : conversations.length).map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => { onSelectConversation(conversation.id); navigate(`/app/assistant/${conversation.id}`); onCloseMobile() }}
                title={conversation.title}
                aria-current={activeConversationId === conversation.id ? "true" : undefined}
                className={`w-full truncate rounded-lg px-3 py-2 text-left text-sm ${compact ? "md:flex md:justify-center" : ""} ${
                  activeConversationId === conversation.id
                    ? "bg-line/85 font-medium text-fg"
                    : "text-muted hover:bg-line/70"
                }`}
              >
                {compact ? <MessageSquare size={16} /> : conversation.title}
              </button>
            ))}
          </div>
        ) : !compact && (
          <p className="px-3 text-sm text-muted">Your conversations will appear here.</p>
        )}
      </div>

      <div className="border-t border-line/60 p-3">
        <div className={`flex items-center gap-3 rounded-md px-2 py-2 ${compact ? "justify-center" : ""}`}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent">
            {user.email.charAt(0).toUpperCase()}
          </div>
          {!compact && <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.email}</p>
            <p className="text-xs text-muted">{user.role}</p>
          </div>}
          {!compact && <button
            type="button"
            onClick={onLogout}
            disabled={loggingOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-muted hover:bg-line/70 hover:text-fg disabled:opacity-50"
          >
            <LogOut size={17} />
          </button>}
          <button
            type="button"
            onClick={onLogout}
            disabled={loggingOut}
            title="Sign out"
            aria-label="Sign out"
            className={`rounded-lg p-2 text-muted hover:bg-line/70 hover:text-fg disabled:opacity-50 ${compact ? "" : "hidden"}`}
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </aside>
    </>
  )
}

export default SideBar
