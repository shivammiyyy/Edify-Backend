import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowUp, BookOpen, LoaderCircle, RotateCcw, X } from "lucide-react"
import { useLocation, useNavigate } from "react-router-dom"
import {
  api,
  type ConversationDetail,
  type ConversationSummary,
  type CategoryItem,
  type CurrentUser,
  type RagAnswer,
  type SourceCitation,
} from "../api"
import DocumentPage from "../DocumentPage/Index"
import UserAdminPage from "../UserAdminPage"
import DashboardPage from "../DashboardPage"
import SettingsPage from "../SettingsPage"
import type { WorkspaceView } from "./components/SideBar"
import MarkdownAnswer from "./components/MarkdownAnswer"
import AppShell from "../components/layout/AppShell"
import { useTheme } from "../app/providers/useTheme"

interface Message {
  id: string
  userMessageId?: string
  question: string
  result?: RagAnswer
  streamedAnswer?: string
  streamedSources?: SourceCitation[]
  status?: string
  pending?: boolean
  error?: string
}

interface WorkspaceProps {
  user: CurrentUser
  onLogout: () => void
  loggingOut: boolean
}

const Index = ({ user, onLogout, loggingOut }: WorkspaceProps) => {
  const location = useLocation()
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
  const [view, setView] = useState<WorkspaceView>("dashboard")
  const [question, setQuestion] = useState("")
  const [messages, setMessages] = useState<Message[]>([])
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [categoryId, setCategoryId] = useState("")
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [requestError, setRequestError] = useState("")
  const [selectedSource, setSelectedSource] = useState<SourceCitation | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const nextId = useRef(0)

  useEffect(() => {
    const path = location.pathname.replace(/\/+$/, "") || "/"
    const conversationMatch = path.match(/^\/app\/assistant\/([^/]+)$/)
    const validPath = path === "/app"
      || path === "/app/assistant"
      || Boolean(conversationMatch)
      || /^\/app\/knowledge(?:\/[^/]+)?$/.test(path)
      || path === "/app/access"
      || path === "/app/settings"

    if (!validPath) {
      navigate("/app", { replace: true })
      return
    }
    if (path.startsWith("/app/assistant")) setView("chat")
    else if (path.startsWith("/app/knowledge")) setView("documents")
    else if (path === "/app/access") {
      if (user.role !== "ADMIN" && user.role !== "CUSTODIAN") {
        navigate("/app", { replace: true })
        return
      }
      setView("users")
    } else if (path === "/app/settings") setView("settings")
    else setView("dashboard")

    if (!conversationMatch && path === "/app/assistant") {
      setConversationId(null)
      setMessages([])
    }
  }, [location.pathname, navigate, user.role])

  useEffect(() => {
    const conversationMatch = location.pathname.replace(/\/+$/, "").match(/^\/app\/assistant\/([^/]+)$/)
    const requestedId = conversationMatch?.[1]
    if (!requestedId || requestedId === conversationId) return

    let active = true
    api.conversation(requestedId).then((detail) => {
      if (!active) return
      setConversationId(requestedId)
      setMessages(toMessages(detail))
      setRequestError("")
    }).catch((cause: unknown) => {
      if (active) setRequestError(cause instanceof Error ? cause.message : "Could not load this conversation.")
    })
    return () => { active = false }
  }, [location.pathname, conversationId])

  useEffect(() => {
    void api.conversations().then((items) => {
      setConversations(items)
    }).catch((error: unknown) => {
      setRequestError(error instanceof Error ? error.message : "Could not load conversations.")
    })
  }, [])

  useEffect(() => {
    void api.categories().then(setCategories).catch(() => setCategories([]))
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
  }, [messages])

  const sendQuestion = async (text: string, id: string, retryMessageId?: string) => {
    setMessages((current) => current.map((message) => message.id === id
      ? { ...message, pending: true, error: undefined, result: undefined, streamedAnswer: "", streamedSources: [], status: "searching" }
      : message))
    try {
      let targetConversationId = conversationId
      if (!targetConversationId) {
        const created = await api.createConversation()
        targetConversationId = created.id
        setConversationId(created.id)
        setConversations((current) => [created, ...current])
      }
      await api.streamConversationMessage(targetConversationId, text,
        categoryId ? { categoryId } : {}, (event) => {
        setMessages((current) => current.map((message) => {
          if (message.id !== id) return message
          if (event.type === "token") {
            return { ...message, streamedAnswer: (message.streamedAnswer ?? "") + event.token }
          }
          if (event.type === "source") {
            return { ...message, streamedSources: [...(message.streamedSources ?? []), event.source] }
          }
          if (event.type === "status") return {
            ...message,
            status: event.status,
            userMessageId: event.userMessageId ?? message.userMessageId,
          }
          if (event.type === "completion") {
            return { ...message, result: event.answer, streamedAnswer: undefined, pending: false }
          }
          return { ...message, pending: false, error: event.message }
        }))
      }, retryMessageId)
      setMessages((current) => current.map((message) =>
        message.id === id ? { ...message, pending: false } : message,
      ))
      const refreshed = await api.conversations()
      setConversations(refreshed)
    } catch (error) {
      setMessages((current) => current.map((message) =>
        message.id === id
          ? { ...message, pending: false, error: error instanceof Error ? error.message : "The query failed." }
          : message,
      ))
    }
  }

  const ask = async (event?: FormEvent) => {
    event?.preventDefault()
    const text = question.trim()
    if (!text || messages.some((message) => message.pending)) return

    const id = `message-${nextId.current++}`
    setQuestion("")
    setRequestError("")
    setMessages((current) => [...current, { id, question: text, pending: true }])
    await sendQuestion(text, id)
  }

  const retryMessage = (message: Message) => {
    if (!message.userMessageId || message.pending || messages.some((item) => item.pending)) return
    void sendQuestion(message.question, message.id, message.userMessageId)
  }

  const startNewConversation = () => {
    setConversationId(null)
    setMessages([])
    setSelectedSource(null)
    setRequestError("")
    setView("chat")
    navigate("/app/assistant")
  }

  const selectConversation = (id: string) => {
    setSelectedSource(null)
    navigate(`/app/assistant/${encodeURIComponent(id)}`)
  }

  const askFromDashboard = (prompt: string) => {
    setSelectedSource(null)
    setView("chat")
    setQuestion(prompt)
    navigate("/app/assistant")
  }

  const titles: Record<WorkspaceView, { title: string; subtitle: string }> = {
    dashboard: { title: "Overview", subtitle: "Your knowledge workspace at a glance" },
    chat: { title: "Assistant", subtitle: "Answers grounded in documents you can access" },
    documents: { title: "Knowledge", subtitle: "Documents, folders, and source management" },
    users: { title: "Access management", subtitle: "Workspace roles and permissions" },
    settings: { title: "Settings", subtitle: "Profile, appearance, and AI preferences" },
  }

  return (
    <AppShell
        user={user}
        view={view}
        title={titles[view].title}
        subtitle={titles[view].subtitle}
        conversations={conversations}
        activeConversationId={conversationId}
        onNavigate={setView}
        onNewConversation={startNewConversation}
        onSelectConversation={selectConversation}
        onLogout={onLogout}
        loggingOut={loggingOut}
    >
        {view === "dashboard" ? (
          <DashboardPage user={user} conversationCount={conversations.length} onAsk={askFromDashboard}
            onOpenDocuments={() => navigate("/app/knowledge")}
            onOpenAccess={() => navigate("/app/access")} />
        ) : view === "documents" ? (
          <DocumentPage user={user} />
        ) : view === "users" ? (
          <UserAdminPage currentUser={user} />
        ) : view === "settings" ? (
          <SettingsPage user={user} theme={theme} onThemeChange={setTheme} />
        ) : (
          <>
            <div ref={scrollRef} className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-8 md:px-10">
              <div className="mx-auto flex max-w-3xl flex-col gap-7">
                {messages.length === 0 ? (
                  <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
                    <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-lg border border-accent/35 bg-accent-soft/45 text-accent shadow-lg ">
                      <BookOpen size={25} />
                    </div>
                    <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">How can I help?</h1>
                    <p className="mt-3 max-w-lg text-sm leading-6 text-muted md:text-base">
                      Ask a question about your knowledge base. Answers are generated from documents
                      you have permission to access.
                    </p>
                    <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
                      {[
                        "What are the key policies in the knowledge base?",
                        "Summarize the most relevant engineering guidance.",
                      ].map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => setQuestion(suggestion)}
                            className="rounded-md border border-line/75 bg-subtle/35 p-4 text-left text-sm text-muted transition hover:-translate-y-0.5 hover:border-accent hover:bg-accent-soft/35"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : messages.map((message) => (
                  <article key={message.id} className="space-y-4">
                    <div className="ml-auto max-w-[90%] rounded-lg rounded-br-sm border border-line/60 bg-subtle text-fg px-4 py-3 text-sm leading-6 shadow-sm md:max-w-[80%]">
                      {message.question}
                    </div>
                    <div className="max-w-[95%] text-sm leading-7 md:max-w-[90%]">
                      {message.pending ? (
                        message.streamedAnswer ? (
                          <div>
                            <MarkdownAnswer content={message.streamedAnswer} />
                            <span className="ml-2 inline-flex items-center gap-1 text-xs text-muted">
                              <LoaderCircle size={13} className="animate-spin" />
                              {message.status === "generating" ? "Writing…" : "Searching…"}
                            </span>
                            <SourceCards sources={message.streamedSources ?? []} onSelect={setSelectedSource} />
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-muted" role="status">
                            <LoaderCircle size={17} className="animate-spin" />
                            Searching your documents and preparing an answer…
                          </div>
                        )
                      ) : message.error ? (
                        <div className="rounded-md border border-danger/30 bg-danger/10 p-4 text-danger">
                          <p>{message.error}</p>
                          {message.userMessageId && <button type="button" onClick={() => retryMessage(message)}
                            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-danger/30 px-3 py-1.5 text-xs font-semibold hover:bg-danger/10">
                            <RotateCcw size={13} /> Retry response
                          </button>}
                        </div>
                      ) : message.result ? (
                        <>
                          <MarkdownAnswer content={message.result.answer} />
                          <SourceCards sources={message.result.sources.length
                            ? message.result.sources
                            : message.streamedSources ?? []} onSelect={setSelectedSource} />
                        </>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </div>

            <div className="relative z-10 border-t border-line/50 bg-subtle/70 px-4 pb-5 pt-4 backdrop-blur md:px-10">
              <form onSubmit={ask} className="mx-auto max-w-3xl">
                {requestError && <p role="alert" className="mb-2 text-sm text-danger">{requestError}</p>}
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setCategoryId("")}
                    className={`rounded-full border px-3 py-1 text-xs ${categoryId === "" ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:bg-subtle"}`}>
                    All sources
                  </button>
                  {categories.map((category) => (
                    <button key={category.id} type="button" onClick={() => setCategoryId(category.id)}
                      className={`rounded-full border px-3 py-1 text-xs ${categoryId === category.id ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:bg-subtle"}`}>
                      {category.name}
                    </button>
                  ))}
                </div>
                <div className="ui-glass flex items-end gap-3 rounded-lg p-2 transition focus-within:border-accent focus-within:ring-4 focus-within:ring-accent-soft">
                  <textarea
                    rows={1}
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault()
                        void ask()
                      }
                    }}
                    placeholder="Ask a question about your documents…"
                    aria-label="Question"
                    className="max-h-40 min-h-11 flex-1 resize-y !bg-transparent px-3 py-3 text-sm outline-none placeholder:text-muted"
                  />
                  <button
                    type="submit"
                    disabled={!question.trim() || messages.some((message) => message.pending)}
                    aria-label="Send question"
                    className="mb-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
                  >
                    <ArrowUp size={19} />
                  </button>
                </div>
                <p className="mt-2 text-center text-xs text-muted">
                  AI responses can be inaccurate. Review the cited source documents.
                </p>
              </form>
            </div>

            {selectedSource && (
              <aside aria-label="Source citation preview" className="fixed inset-y-4 right-4 z-40 flex w-[min(24rem,calc(100vw-2rem))] flex-col overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-2xl md:inset-y-20 md:right-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">Cited source</p>
                    <h2 className="mt-2 break-words text-base font-semibold text-fg">{selectedSource.documentName}</h2>
                  </div>
                  <button type="button" onClick={() => setSelectedSource(null)} aria-label="Close source preview"
                    className="shrink-0 rounded-md p-2 text-muted hover:bg-subtle hover:text-fg"><X size={17} /></button>
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-3 border-y border-line py-4 text-xs">
                  <div><dt className="text-muted">Match</dt><dd className="mt-1 font-medium text-fg">{Math.round(selectedSource.score * 100)}%</dd></div>
                  <div><dt className="text-muted">Chunk</dt><dd className="mt-1 font-mono text-fg">{selectedSource.chunkId.slice(0, 12)}</dd></div>
                  {selectedSource.page !== null && <div><dt className="text-muted">Page</dt><dd className="mt-1 font-medium text-fg">{selectedSource.page}</dd></div>}
                  {selectedSource.section && <div><dt className="text-muted">Section</dt><dd className="mt-1 font-medium text-fg">{selectedSource.section}</dd></div>}
                </dl>
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Excerpt</h3>
                  <blockquote className="mt-2 border-l-2 border-accent pl-3 text-sm leading-6 text-fg">{selectedSource.excerpt}</blockquote>
                </div>
                <p className="mt-auto pt-6 text-xs leading-5 text-muted">Verify the answer against the original document before relying on it.</p>
              </aside>
            )}
          </>
        )}
    </AppShell>
  )
}

export default Index

function toMessages(detail: ConversationDetail): Message[] {
  const result: Message[] = []
  for (const item of detail.messages) {
    if (item.role === "USER") {
      result.push({ id: item.id, userMessageId: item.id, question: item.content })
      continue
    }
    const previous = result[result.length - 1]
    if (!previous) continue
    previous.result = {
      answer: item.content,
      inScope: true,
      category: "conversation",
      sourceChunkIds: item.sources.map((source) => source.chunkId),
      sourceDocumentIds: [...new Set(item.sources.map((source) => source.documentId))],
      sources: item.sources,
    }
  }
  const unanswered = result[result.length - 1]
  if (unanswered && !unanswered.result) {
    unanswered.error = "The previous response did not complete."
  }
  return result
}

function SourceCards({ sources, onSelect }: { sources: SourceCitation[]; onSelect: (source: SourceCitation) => void }) {
  if (!sources.length) return null
  return <div className="mt-4 border-t border-line/60 pt-3">
    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Sources</p>
    <div className="grid gap-2">
      {sources.map((source, index) => <button key={source.chunkId} type="button" onClick={() => onSelect(source)}
        className="w-full rounded-md border border-line/70 bg-subtle/40 p-3 text-left transition hover:border-accent hover:bg-accent-soft/20">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-xs font-semibold text-fg">[{index + 1}] {source.documentName}</span>
          <span className="shrink-0 text-[11px] text-muted">{Math.round(source.score * 100)}% match</span>
        </div>
        <p className="mt-1 line-clamp-3 text-xs leading-5 text-muted">{source.excerpt}</p>
        <p className="mt-1 text-[10px] text-muted">
          Chunk {source.chunkId.slice(0, 8)}
          {source.page !== null ? ` · page ${source.page}` : ""}
          {source.section ? ` · ${source.section}` : ""}
        </p>
      </button>)}
    </div>
  </div>
}
