import { useEffect, useState } from "react"
import { ArrowRight, CheckCircle2, FileText, MessageSquare, Upload, Users } from "lucide-react"
import { api, type CategoryItem, type CategoryReviewItem, type CurrentUser, type DocumentItem } from "./api"
import { Button, Card } from "./Commons/ui"

interface DashboardPageProps {
  user: CurrentUser
  conversationCount: number
  onAsk: (question: string) => void
  onOpenDocuments: () => void
  onOpenAccess: () => void
}

const DashboardPage = ({ user, onAsk, onOpenDocuments, onOpenAccess }: DashboardPageProps) => {
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [categoryReview, setCategoryReview] = useState<CategoryReviewItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [categoryError, setCategoryError] = useState("")

  useEffect(() => {
    let active = true
    api.documents()
      .then((items) => {
        if (!active) return
        setDocuments(items)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load workspace overview.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    Promise.all([api.categories(), api.categoryReview()])
      .then(([categoryItems, reviewItems]) => {
        if (!active) return
        setCategories(categoryItems)
        setCategoryReview(reviewItems)
      })
      .catch((cause: unknown) => {
        if (active) setCategoryError(cause instanceof Error ? cause.message : "Could not load category summary.")
      })
    return () => { active = false }
  }, [])

  const processing = documents.filter((document) =>
    !["READY", "FAILED", "DELETED"].includes(document.status),
  ).length
  const ready = documents.filter((document) => document.status === "READY").length
  const failed = documents.filter((document) => document.status === "FAILED").length
  const recent = [...documents].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
  const setupActions = [
    { icon: Upload, title: "Upload a document", detail: "Add your first knowledge source", action: onOpenDocuments },
    { icon: MessageSquare, title: "Ask a question", detail: "Try a grounded workspace prompt", action: () => onAsk("") },
  ]
  if (user.role === "ADMIN" || user.role === "CUSTODIAN") {
    setupActions.push({ icon: Users, title: "Review workspace access", detail: "Check who can contribute", action: onOpenAccess })
  }

  return (
    <section className="min-h-0 flex-1 overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-6xl space-y-8 px-5 py-8 md:px-10 md:py-10">
        <header>
          <p className="text-sm text-muted">Your workspace</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-fg md:text-[32px]">
            Welcome, {displayName(user.email)}
          </h1>
          <p className="mt-2 text-sm text-muted">A clear view of your knowledge base and latest activity.</p>
        </header>

        {error && <p role="alert" className="rounded-lg border border-danger/30 bg-surface px-4 py-3 text-sm text-danger">{error}</p>}

        {documents.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Metric icon={FileText} label="Documents" value={documents.length} loading={loading} />
            <Metric icon={CheckCircle2} label="Indexed" value={ready} loading={loading} />
            <Metric icon={MessageSquare} label="Needs attention" value={processing + failed} loading={loading} />
          </div>
        )}

        {documents.length > 0 && (
          <section className="rounded-lg border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-fg">Knowledge by category</h2>
                <p className="mt-1 text-xs text-muted">Documents visible to your role</p>
              </div>
              <button type="button" onClick={onOpenDocuments} className="text-sm font-medium text-accent hover:text-accent-hover">
                {categoryReview.length} needing review
              </button>
            </div>
            {categoryError ? <p role="alert" className="mt-4 text-sm text-danger">{categoryError}</p> : (
              <div className="mt-4 flex flex-wrap gap-2">
                {categories.map((category) => (
                  <span key={category.id} className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-xs text-muted">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />
                    {category.name}<span className="font-semibold text-fg">{category.documentCount}</span>
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {documents.length === 0 && !loading && !error && (
          <section className="rounded-lg border border-line bg-surface p-5 md:p-6">
            <h2 className="font-semibold text-fg">Your workspace is empty. Upload your first document to start asking questions.</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {setupActions.map(({ icon: Icon, title, detail, action }) => (
                <button key={title} type="button" onClick={action} className="rounded-lg border border-line p-4 text-left hover:bg-subtle">
                  <Icon size={18} className="text-accent" />
                  <p className="mt-3 text-sm font-medium text-fg">{title}</p>
                  <p className="mt-1 text-xs text-muted">{detail}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)]">
          <section className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="font-semibold text-fg">Recent documents</h2>
                <p className="mt-1 text-xs text-muted">Recently added to your accessible workspace</p>
              </div>
              <button type="button" onClick={onOpenDocuments} className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:text-accent-hover">
                Browse <ArrowRight size={15} />
              </button>
            </div>
            {loading ? (
              <div className="space-y-3 p-5">{[0, 1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded-md bg-subtle" />)}</div>
            ) : error ? (
              <p className="px-5 py-10 text-center text-sm text-muted">Recent documents are unavailable right now.</p>
            ) : recent.length ? (
              <div className="divide-y divide-line">
                {recent.map((document) => (
                  <div key={document.id} className="flex items-center gap-3 px-5 py-3.5">
                    <span className="rounded-md bg-subtle p-2 text-muted"><FileText size={17} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">{document.filename}</p>
                      <p className="mt-0.5 text-xs text-muted">{new Date(document.createdAt).toLocaleDateString()}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      document.status === "READY" ? "bg-success/10 text-success" :
                      document.status === "FAILED" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"
                    }`}>{document.status}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-5 py-12 text-center">
                <FileText className="mx-auto text-muted" size={28} />
                <p className="mt-3 text-sm font-medium text-fg">No documents have been added yet</p>
                <button type="button" onClick={onOpenDocuments} className="mt-3 text-sm font-semibold text-accent">Add a document</button>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-line bg-surface p-5 md:p-6">
            <h2 className="text-lg font-semibold text-fg">Ask your knowledge base</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Get a grounded answer from documents you can access, with source citations.
            </p>
            <Button type="button" onClick={() => onAsk("")} className="mt-5 w-full py-3">
              <MessageSquare size={17} /> Open AI assistant
            </Button>
            <div className="mt-5 space-y-2">
              <p className="text-xs font-medium text-muted">Try asking</p>
              {["What are the key policies?", "Summarize recent engineering guidance."].map((prompt) => (
                <button key={prompt} type="button" onClick={() => onAsk(prompt)} className="block w-full rounded-md px-3 py-2 text-left text-sm text-muted hover:bg-subtle hover:text-fg">
                  {prompt}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </section>
  )
}

function Metric({ icon: Icon, label, value, loading }: {
  icon: typeof FileText
  label: string
  value: number
  loading: boolean
}) {
  return (
    <Card className="p-5">
      <span className="inline-flex rounded-md bg-subtle p-2 text-muted"><Icon size={17} /></span>
      <p className="mt-4 text-sm text-muted">{label}</p>
      {loading ? <div className="mt-2 h-8 w-12 animate-pulse rounded bg-subtle" /> : (
        <p className="mt-1 text-2xl font-semibold tracking-tight text-fg">{value}</p>
      )}
    </Card>
  )
}

function displayName(email: string) {
  const name = email.split("@")[0].replace(/[._-]+/g, " ").trim()
  return name ? name.replace(/\b\w/g, (letter) => letter.toUpperCase()) : "there"
}

export default DashboardPage
