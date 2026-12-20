import { Fragment, useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import {
  Check, ChevronRight, Circle, FilePlus2, FileText, FolderPlus, Folder as FolderIcon, Home,
  Info, LoaderCircle, Pencil, RefreshCw, Search, Trash2, Upload, X,
} from "lucide-react"
import { api, type CategoryItem, type CategoryReviewItem, type CurrentUser, type DocumentItem, type DocumentVersion, type FolderContents, type IngestionJob, type Role } from "../api"
import { Dialog } from "../Commons/ui"

interface DocumentPageProps {
  user: CurrentUser
}

const roleOrder: Role[] = ["READ", "WRITE", "CUSTODIAN", "ADMIN"]
const canWrite = (role: Role) => role !== "READ"
const prettyDate = (value: string) => new Date(value).toLocaleDateString(undefined, {
  year: "numeric", month: "short", day: "numeric",
})

const emptyContents: FolderContents = { folders: [], documents: [], breadcrumbs: [] }
const ingestionStages: IngestionJob["status"][] = ["UPLOADED", "PARSING", "CLASSIFYING", "CHUNKING", "EMBEDDING", "INDEXING", "READY"]
interface TrackedJob { jobId: string; filename: string; status: IngestionJob["status"]; errorMessage: string | null }

const DocumentPage = ({ user }: DocumentPageProps) => {
  const location = useLocation()
  const navigate = useNavigate()
  const currentFolderId = location.pathname.match(/^\/app\/knowledge\/([^/]+)$/)?.[1] ?? null
  const [contents, setContents] = useState<FolderContents>(emptyContents)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [filename, setFilename] = useState("")
  const [content, setContent] = useState("")
  const [minRole, setMinRole] = useState<Role>("READ")
  const [uploading, setUploading] = useState(false)
  const [editing, setEditing] = useState<DocumentItem | null>(null)
  const [editContent, setEditContent] = useState("")
  const [saving, setSaving] = useState(false)
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [pastingText, setPastingText] = useState(false)
  const [newFolderName, setNewFolderName] = useState("")
  const [newFolderRole, setNewFolderRole] = useState<Role>("READ")
  const [dragOver, setDragOver] = useState(false)
  const [trackedJobs, setTrackedJobs] = useState<TrackedJob[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [categoryFilter, setCategoryFilter] = useState("ALL")
  const [categoryId, setCategoryId] = useState("")
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [categoryReview, setCategoryReview] = useState<CategoryReviewItem[]>([])
  const [categoryReviewError, setCategoryReviewError] = useState("")
  const [sortOrder, setSortOrder] = useState("NEWEST")
  const [selectedDocumentId, setSelectedDocumentId] = useState("")
  const [versions, setVersions] = useState<DocumentVersion[]>([])
  const [versionsLoading, setVersionsLoading] = useState(false)
  const binaryInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const load = useCallback(async (folderId: string | null) => {
    setLoading(true)
    setError("")
    try {
      setContents(await api.folderContents(folderId))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load this folder.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    api.folderContents(currentFolderId).then((data) => {
      if (!active) return
      setContents(data)
      setError("")
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load this folder.")
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [currentFolderId])

  useEffect(() => {
    void api.categories().then(setCategories).catch(() => setCategories([]))
    void api.categoryReview().then(setCategoryReview).catch((cause: unknown) =>
      setCategoryReviewError(cause instanceof Error ? cause.message : "Could not load category review items."))
  }, [])

  useEffect(() => {
    if (!trackedJobs.some((job) => !["READY", "FAILED"].includes(job.status))) return
    const timer = window.setInterval(() => {
      void Promise.all(trackedJobs.filter((job) => !["READY", "FAILED"].includes(job.status))
        .map(async (job) => {
          try {
            const latest = await api.ingestionJob(job.jobId)
            setTrackedJobs((current) => current.map((item) => item.jobId === job.jobId
              ? { ...item, status: latest.status, errorMessage: latest.errorMessage }
              : item))
          } catch {
            setError("Processing status could not be refreshed. Try reloading the folder.")
          }
        }))
    }, 1600)
    return () => window.clearInterval(timer)
  }, [trackedJobs])

  const completedJobKey = trackedJobs
    .filter((job) => ["READY", "FAILED"].includes(job.status))
    .map((job) => job.jobId)
    .sort()
    .join(",")
  useEffect(() => {
    if (!completedJobKey) return
    void api.categoryReview().then(setCategoryReview).catch((cause: unknown) =>
      setCategoryReviewError(cause instanceof Error ? cause.message : "Could not refresh category review items."))
  }, [completedJobKey])

  const openFolder = (folderId: string | null) => {
    setNotice("")
    setError("")
    setLoading(true)
    navigate(folderId ? `/app/knowledge/${encodeURIComponent(folderId)}` : "/app/knowledge")
  }

  const createFolder = async (event: FormEvent) => {
    event.preventDefault()
    if (!newFolderName.trim()) return
    setError("")
    setNotice("")
    try {
      await api.createFolder(newFolderName.trim(), currentFolderId, newFolderRole)
      setNewFolderName("")
      setNewFolderRole("READ")
      setCreatingFolder(false)
      await load(currentFolderId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create folder.")
    }
  }

  const removeFolder = async (folderId: string, name: string) => {
    if (!window.confirm(`Delete the empty folder "${name}"?`)) return
    setError("")
    setNotice("")
    try {
      await api.deleteFolder(folderId)
      setNotice(`Folder "${name}" was deleted.`)
      await load(currentFolderId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Only empty folders can be deleted.")
    }
  }

  const assignCategory = async (documentId: string, newCategoryId: string) => {
    if (!newCategoryId) return
    setError("")
    try {
      await api.assignCategory(documentId, newCategoryId)
      setCategoryReview((items) => items.filter((item) => item.documentId !== documentId))
      await load(currentFolderId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not assign this category.")
    }
  }

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setError("")
    if (file.size > 2 * 1024 * 1024) {
      setError("Files must be 2 MB or smaller.")
      event.target.value = ""
      return
    }
    try {
      setFilename(file.name)
      setContent(await file.text())
    } catch {
      setError("This file could not be read as text.")
    }
  }

  const uploadBinary = async (file: File) => {
    setError("")
    setNotice("")
    const extension = file.name.toLowerCase().split(".").pop()
    if (!["pdf", "txt", "md", "markdown", "docx"].includes(extension ?? "")) {
      setError("Choose a PDF, TXT, Markdown, or DOCX document.")
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Files must be 10 MB or smaller.")
      return
    }
    setUploading(true)
    try {
      const result = await api.uploadDocument(file, minRole, currentFolderId, categoryId || null)
      setNotice(result.status === "PROCESSING" ? `"${file.name}" uploaded and queued for processing.` : result.message)
      trackJob(result, file.name)
      await load(currentFolderId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Document upload failed.")
    } finally {
      setUploading(false)
      if (binaryInput.current) binaryInput.current.value = ""
    }
  }

  const trackJob = (result: { jobId?: string | null; status: string }, name: string) => {
    if (!result.jobId || result.status !== "PROCESSING") return
    const jobId = result.jobId
    setTrackedJobs((current) => [
      { jobId, filename: name, status: "UPLOADED", errorMessage: null },
      ...current.filter((job) => job.jobId !== jobId),
    ])
  }

  const showVersions = async (document: DocumentItem) => {
    if (selectedDocumentId === document.id) {
      setSelectedDocumentId("")
      setVersions([])
      return
    }
    setSelectedDocumentId(document.id)
    setVersionsLoading(true)
    setError("")
    try {
      setVersions(await api.documentVersions(document.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load document versions.")
    } finally {
      setVersionsLoading(false)
    }
  }

  const upload = async (event: FormEvent) => {
    event.preventDefault()
    if (!filename.trim() || !content.trim()) return
    setUploading(true)
    setError("")
    setNotice("")
    try {
      const result = await api.createDocument(filename.trim(), content, minRole, currentFolderId, categoryId || null)
      trackJob(result, filename.trim())
      setNotice(result.status === "PROCESSING"
        ? `Document queued for ingestion${result.jobId ? ` (job ${result.jobId}).` : "."}`
        : result.message)
      setFilename("")
      setContent("")
      setPastingText(false)
      if (fileInput.current) fileInput.current.value = ""
      await load(currentFolderId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Document upload failed.")
    } finally {
      setUploading(false)
    }
  }

  const startEdit = (document: DocumentItem) => {
    setEditing(document)
    setEditContent("")
    setError("")
  }

  const saveEdit = async (event: FormEvent) => {
    event.preventDefault()
    if (!editing || !editContent.trim()) return
    setSaving(true)
    setError("")
    try {
      const result = await api.updateDocument(editing.id, editContent)
      trackJob(result, editing.filename)
      setNotice(result.status === "PROCESSING"
        ? `Document update queued${result.jobId ? ` (job ${result.jobId}).` : "."}`
        : result.message)
      setEditing(null)
      await load(currentFolderId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Document update failed.")
    } finally {
      setSaving(false)
    }
  }

  const remove = async (document: DocumentItem) => {
    if (!window.confirm(`Delete "${document.filename}"? This removes it from search results.`)) return
    setError("")
    setNotice("")
    try {
      await api.deleteDocument(document.id)
      setNotice(`"${document.filename}" was deleted.`)
      await load(currentFolderId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Document deletion failed.")
    }
  }

  const minimumRoles = roleOrder.filter((role) => roleOrder.indexOf(role) <= roleOrder.indexOf(user.role))
  const { folders, documents, breadcrumbs } = contents
  const visibleDocuments = documents.filter((document) => {
    const matchesSearch = document.filename.toLowerCase().includes(searchTerm.trim().toLowerCase())
    const selectedCategory = categories.find((category) => category.id === categoryFilter)
    const matchesCategory = categoryFilter === "ALL"
      || document.categoryId === categoryFilter
      || (selectedCategory && document.documentType?.toLowerCase() === selectedCategory.name.toLowerCase())
    const matchesStatus = statusFilter === "ALL"
      || (statusFilter === "PROCESSING" && !["READY", "FAILED", "DELETED"].includes(document.status))
      || document.status === statusFilter
    return matchesSearch && matchesStatus && matchesCategory
  }).sort((a, b) => sortOrder === "OLDEST"
    ? a.createdAt.localeCompare(b.createdAt)
    : sortOrder === "NAME" ? a.filename.localeCompare(b.filename)
      : b.createdAt.localeCompare(a.createdAt))

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return
    event.preventDefault()
    if (canWrite(user.role)) setDragOver(true)
  }
  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false)
  }
  const handleDrop = (event: DragEvent<HTMLElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return
    event.preventDefault()
    setDragOver(false)
    if (!canWrite(user.role)) return
    const file = event.dataTransfer.files[0]
    if (file) void uploadBinary(file)
  }

  return (
    <section className="min-h-0 flex-1 overflow-y-auto" onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
      {dragOver && <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-accent/10 backdrop-blur-[2px]">
        <p className="rounded-xl border-2 border-dashed border-accent bg-surface px-8 py-6 text-lg font-semibold text-accent shadow-xl">Drop document to upload</p>
      </div>}
      <header className="border-b border-line/60 bg-subtle/60 px-6 py-6 backdrop-blur md:px-10">
        <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
        <p className="mt-1 text-sm text-muted">Browse your workspace like a drive: folders, uploads, and search sources.</p>
        <nav className="mt-4 flex flex-wrap items-center gap-1 text-sm">
          <button type="button" onClick={() => openFolder(null)}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-subtle ${currentFolderId === null ? "font-semibold text-fg" : "text-muted"}`}>
            <Home size={14} /> My Drive
          </button>
          {breadcrumbs.map((crumb, index) => (
            <span key={crumb.id} className="flex items-center gap-1">
              <ChevronRight size={14} className="text-line" />
              <button type="button" onClick={() => openFolder(crumb.id)}
                className={`rounded-lg px-2 py-1 hover:bg-subtle ${index === breadcrumbs.length - 1 ? "font-semibold text-fg" : "text-muted"}`}>
                {crumb.name}
              </button>
            </span>
          ))}
        </nav>
      </header>
      <div className="mx-auto max-w-5xl space-y-8 px-5 py-7 md:px-10">
        {error && !pastingText && <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
        {notice && <p role="status" className="rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">{notice}</p>}

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Folders</h2>
            <div className="flex items-center gap-2">
              {canWrite(user.role) && (
                <button type="button" onClick={() => setCreatingFolder(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-fg hover:bg-subtle">
                  <FolderPlus size={15} /> New folder
                </button>
              )}
              <button type="button" onClick={() => void load(currentFolderId)} aria-label="Refresh"
                className="rounded-lg border border-line p-2 text-muted hover:bg-subtle"><RefreshCw size={16} /></button>
            </div>
          </div>
          {folders.length === 0 && !creatingFolder ? (
            <p className="text-sm text-muted">No subfolders here yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {folders.map((folder) => (
                <div key={folder.id} className="group relative flex items-center gap-2 rounded-md border border-line bg-surface p-3 hover:border-accent hover:bg-accent-soft/40">
                  <button type="button" onClick={() => openFolder(folder.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <FolderIcon size={20} className="shrink-0 text-accent" />
                    <span className="truncate text-sm font-medium">{folder.name}</span>
                  </button>
                  {canWrite(user.role) && (
                    <button type="button" onClick={() => void removeFolder(folder.id, folder.name)} title="Delete empty folder"
                      className="rounded-lg p-1.5 text-muted hover:bg-danger/10 hover:text-danger md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {canWrite(user.role) && (
          <section
            className={`rounded-lg border-2 border-dashed p-6 text-center transition ${
              dragOver ? "border-accent bg-accent-soft/40" : "border-line bg-subtle/30"
            }`}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-md bg-accent-soft text-accent">
              {uploading ? <LoaderCircle className="animate-spin" size={20} /> : <Upload size={20} />}
            </div>
            <h2 className="mt-3 text-sm font-semibold text-fg">{uploading ? "Uploading document…" : "Add a knowledge source"}</h2>
            <p className="mt-1 text-sm text-muted">Drag a PDF, TXT, Markdown, or DOCX file here, or choose a file. Maximum 10 MB.</p>
            <label className="mx-auto mt-4 block max-w-sm text-left text-sm font-medium text-fg">
              Index category
              <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}
                disabled={uploading}
                className="mt-2 w-full rounded-md border border-line bg-surface px-3 py-2.5 outline-none focus:border-accent disabled:opacity-50">
                <option value="">Auto-classify</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
              <span className="mt-1 block text-xs font-normal text-muted">
                The selected category is saved with the document and used for filtering search results.
              </span>
            </label>
            <input ref={binaryInput} type="file" accept=".pdf,.txt,.md,.markdown,.docx,application/pdf,text/plain" className="sr-only"
              onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadBinary(file) }} />
            <button type="button" disabled={uploading} onClick={() => binaryInput.current?.click()}
              className="mt-4 inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-on-accent hover:bg-accent disabled:opacity-50">
              <FilePlus2 size={16} /> Choose document
            </button>
            {trackedJobs.length > 0 && (
              <div className="mx-auto mt-5 grid max-w-2xl gap-3 text-left">
                {trackedJobs.slice(0, 3).map((job) => {
                  const stageIndex = ingestionStages.indexOf(job.status)
                  return (
                    <div key={job.jobId} className="rounded-md border border-line/70 bg-subtle/40 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-xs font-semibold text-fg">{job.filename}</span>
                        <span className={`text-xs font-medium ${job.status === "FAILED" ? "text-danger" : job.status === "READY" ? "text-success" : "text-accent"}`}>
                          {job.status}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                        {ingestionStages.map((stage, index) => {
                          const complete = job.status === "READY" || index < stageIndex
                          const current = job.status !== "FAILED" && index === stageIndex && job.status !== "READY"
                          return <span key={stage} className={`flex items-center gap-1 text-[10px] ${
                            complete ? "text-success" : current ? "font-semibold text-accent-hover" : "text-muted"
                          }`}>
                            {complete ? <Check size={12} /> : current ? <LoaderCircle size={12} className="animate-spin" /> : <Circle size={11} />}
                            {stage}
                          </span>
                        })}
                      </div>
                      {job.errorMessage && <p className="mt-2 text-xs text-danger">{job.errorMessage}</p>}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {canWrite(user.role) && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
            <p className="text-sm text-muted">Prefer to add a plain-text source?</p>
            <button type="button" onClick={() => setPastingText(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-md border border-line px-3 py-2 text-sm font-medium text-fg hover:bg-subtle">
              <FilePlus2 size={15} /> Paste text
            </button>
          </div>
        )}

        <Dialog open={pastingText} title="Paste text directly" onClose={() => setPastingText(false)}>
          <form onSubmit={upload}>
            {error && <p role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
              <div className="rounded-md bg-accent-soft p-2.5 text-accent"><FilePlus2 size={20} /></div>
              <div>
                <h2 className="font-semibold">Paste text directly</h2>
                <p className="text-sm text-muted">
                  Create a plain-text source in {currentFolderId ? `"${breadcrumbs[breadcrumbs.length - 1]?.name ?? "this folder"}"` : "My Drive"}.
                </p>
              </div>
              </div>
              <button type="button" onClick={() => setPastingText(false)} aria-label="Close dialog"
                className="rounded-md p-2 text-muted hover:bg-subtle"><X size={17} /></button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-medium text-fg">
                Document name
                <input value={filename} onChange={(event) => setFilename(event.target.value)} required maxLength={500}
                  placeholder="e.g. Engineering handbook.txt"
                  className="mt-2 w-full rounded-md border border-line px-3 py-2.5 font-normal outline-none focus:border-accent focus:ring-4 focus:ring-accent-soft" />
              </label>
              <label className="block text-sm font-medium text-fg">
                Minimum access role
                <select value={minRole} onChange={(event) => setMinRole(event.target.value as Role)}
                  className="mt-2 w-full rounded-md border border-line bg-surface px-3 py-2.5 outline-none focus:border-accent">
                  {minimumRoles.map((role) => <option key={role} value={role}>{role} and above</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-fg">
                Category
                <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}
                  className="mt-2 w-full rounded-md border border-line bg-surface px-3 py-2.5 outline-none focus:border-accent">
                  <option value="">Auto-classify</option>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
            </div>
            <label className="mt-4 block text-sm font-medium text-fg">
              Content
              <textarea value={content} onChange={(event) => setContent(event.target.value)} required rows={6}
                placeholder="Paste the document text here, or select a plain-text file below."
                className="mt-2 w-full resize-y rounded-md border border-line px-3 py-2.5 font-normal leading-6 outline-none focus:border-accent focus:ring-4 focus:ring-accent-soft" />
            </label>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-fg hover:bg-subtle">
                <Upload size={16} />
                Choose text file
                <input ref={fileInput} type="file" accept=".txt,.md,.csv,.json,.xml,.html,text/plain" onChange={readFile} className="sr-only" />
              </label>
              <button disabled={uploading || !filename.trim() || !content.trim()}
                className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-on-accent hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-line disabled:text-muted">
                {uploading ? <LoaderCircle size={16} className="animate-spin" /> : <FilePlus2 size={16} />}
                {uploading ? "Ingesting…" : "Ingest document"}
              </button>
            </div>
          </form>
        </Dialog>

        {canWrite(user.role) && (
          <section className="rounded-lg border border-warning/25 bg-warning/5 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-semibold text-fg">Category review</h2>
                <p className="mt-1 text-sm text-muted">Automatic labels with low confidence need a quick check.</p>
              </div>
              <span className="text-xs font-medium text-muted">{categoryReview.length} to review</span>
            </div>
            {categoryReviewError && <p role="alert" className="mt-3 text-sm text-danger">{categoryReviewError}</p>}
            {categoryReview.length > 0 && <div className="mt-3 divide-y divide-line rounded-md border border-line bg-surface">
              {categoryReview.slice(0, 5).map((item) => (
                <div key={item.documentId} className="flex flex-wrap items-center gap-3 px-3 py-3">
                  <FileText size={16} className="shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{item.filename}</p>
                    <p className="mt-0.5 text-xs text-muted">Suggested {item.categoryName} · {Math.round(item.confidence * 100)}% confidence</p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-muted">
                    <select value={item.categoryId} onChange={(event) => void assignCategory(item.documentId, event.target.value)}
                      aria-label={`Suggested category for ${item.filename}`}
                      className="max-w-40 rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-fg">
                      {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                  </label>
                  <button type="button" onClick={() => void assignCategory(item.documentId, item.categoryId)}
                    className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-on-accent hover:bg-accent-hover">
                    Confirm
                  </button>
                </div>
              ))}
            </div>}
          </section>
        )}

        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Documents in this folder</h2>
              <p className="mt-1 text-sm text-muted">{visibleDocuments.length} document{visibleDocuments.length === 1 ? "" : "s"} visible to your role</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Filter documents"
                  className="w-40 rounded-lg border border-line py-2 pl-9 pr-3 text-sm outline-none focus:border-accent sm:w-56" />
              </label>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status"
                className="max-w-28 rounded-lg border border-line bg-surface px-2 py-2 text-xs sm:max-w-none sm:text-sm">
                <option value="ALL">All status</option>
                {["READY", "PROCESSING", "FAILED"].map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filter by category"
                className="rounded-lg border border-line bg-surface px-2 py-2 text-xs sm:text-sm">
                <option value="ALL">All categories</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} aria-label="Sort documents"
                className="rounded-lg border border-line bg-surface px-2 py-2 text-xs sm:text-sm">
                <option value="NEWEST">Newest</option>
                <option value="OLDEST">Oldest</option>
                <option value="NAME">Name</option>
              </select>
              <button type="button" onClick={() => void load(currentFolderId)} aria-label="Refresh documents"
                className="rounded-lg border border-line p-2 text-muted hover:bg-subtle"><RefreshCw size={17} /></button>
            </div>
          </div>
          {loading ? (
            <div className="flex items-center gap-2 py-10 text-sm text-muted"><LoaderCircle className="animate-spin" size={18} /> Loading documents…</div>
          ) : visibleDocuments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line px-5 py-12 text-center">
              <FileText className="mx-auto text-line" size={30} />
              <p className="mt-3 font-medium text-fg">{documents.length ? "No documents match these filters" : "No documents here yet"}</p>
              <p className="mt-1 text-sm text-muted">{documents.length ? "Change the search or status filter." : "Ingest a document to make it searchable."}</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="bg-subtle/70 text-xs font-medium uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-3">Document</th><th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Status</th><th className="px-4 py-3">Added</th>
                      <th className="px-4 py-3">Access</th><th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visibleDocuments.map((document) => (
                      <Fragment key={document.id}>
                        <tr className="hover:bg-subtle/40">
                          <td className="max-w-[280px] px-4 py-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <FileText size={17} className="shrink-0 text-muted" />
                              <span className="truncate font-medium text-fg" title={document.filename}>{document.filename}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-muted">
                            {categories.find((category) => category.id === document.categoryId)?.name
                              ?? (document.documentType && document.documentType !== "general" ? document.documentType : "Uncategorized")}
                          </td>
                          <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            document.status === "READY" ? "bg-success/10 text-success" :
                            document.status === "FAILED" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"
                          }`}>{document.status}</span></td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted">{prettyDate(document.createdAt)}</td>
                          <td className="px-4 py-3 text-muted">{document.minRoleRequired}+</td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-1">
                              <button type="button" onClick={() => void showVersions(document)} aria-label={`Details for ${document.filename}`}
                                className="rounded-md p-2 text-muted hover:bg-subtle hover:text-fg"><Info size={15} /></button>
                              {canWrite(user.role) && document.status !== "DELETED" && <>
                                <button type="button" onClick={() => startEdit(document)} aria-label={`Replace ${document.filename}`}
                                  className="rounded-md p-2 text-muted hover:bg-subtle hover:text-fg"><Pencil size={15} /></button>
                                <button type="button" onClick={() => void remove(document)} aria-label={`Delete ${document.filename}`}
                                  className="rounded-md p-2 text-muted hover:bg-danger/10 hover:text-danger"><Trash2 size={15} /></button>
                              </>}
                            </div>
                          </td>
                        </tr>
                        {selectedDocumentId === document.id && (
                          <tr key={`${document.id}-details`}><td colSpan={6} className="bg-subtle/50 px-5 py-4">
                      <div className="grid gap-2 border-b border-line pb-3 text-xs sm:grid-cols-3">
                        <p><span className="text-muted">Access:</span> <span className="font-medium">{document.minRoleRequired} and above</span></p>
                        <p><span className="text-muted">Added:</span> <span className="font-medium">{prettyDate(document.createdAt)}</span></p>
                        <p className="truncate"><span className="text-muted">Active version:</span> <span className="font-mono">{document.activeVersionId ?? "Not assigned"}</span></p>
                      </div>
                      {canWrite(user.role) && (
                        <label className="mt-3 flex items-center gap-2 text-xs text-muted">
                          Category
                          <select value={document.categoryId ?? ""}
                            onChange={(event) => void assignCategory(document.id, event.target.value)}
                            className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-fg">
                            <option value="">Uncategorized</option>
                            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                          </select>
                        </label>
                      )}
                      <div className="mt-3 flex items-center gap-2">
                        <Info size={14} className="text-muted" />
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Version history</p>
                      </div>
                      {versionsLoading ? <p className="mt-2 text-sm text-muted">Loading versions…</p> : versions.length ? (
                        <div className="mt-2 divide-y divide-line">
                          {versions.map((version) => <div key={version.id} className="flex flex-wrap items-center gap-2 py-2 text-xs text-muted">
                            <span className="font-semibold">Version {version.versionNumber}</span>
                            <span>{version.status}</span>
                            {version.active && <span className="rounded-full bg-success/10 px-2 py-0.5 text-success">Active</span>}
                            <span className="ml-auto">{prettyDate(version.createdAt)}</span>
                            <span className="font-mono text-muted">{version.contentHash.slice(0, 12)}…</span>
                          </div>)}
                        </div>
                      ) : <p className="mt-2 text-sm text-muted">No version history available.</p>}
                          </td></tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      <Dialog open={creatingFolder} title="New folder" onClose={() => setCreatingFolder(false)} className="max-w-md">
          <form onSubmit={createFolder}>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div><h2 className="font-semibold">New folder</h2><p className="mt-1 text-sm text-muted">Created inside {currentFolderId ? (breadcrumbs[breadcrumbs.length - 1]?.name ?? "this folder") : "My Drive"}.</p></div>
              <button type="button" onClick={() => setCreatingFolder(false)} aria-label="Close" className="rounded-lg p-2 text-muted hover:bg-subtle"><X size={18} /></button>
            </div>
            <label className="block text-sm font-medium text-fg">
              Folder name
              <input autoFocus value={newFolderName} onChange={(event) => setNewFolderName(event.target.value)} required maxLength={255}
                placeholder="e.g. Onboarding"
                className="mt-2 w-full rounded-md border border-line px-3 py-2.5 font-normal outline-none focus:border-accent focus:ring-4 focus:ring-accent-soft" />
            </label>
            <label className="mt-4 block text-sm font-medium text-fg">
              Minimum access role
              <select value={newFolderRole} onChange={(event) => setNewFolderRole(event.target.value as Role)}
                className="mt-2 w-full rounded-md border border-line bg-surface px-3 py-2.5 outline-none focus:border-accent">
                {minimumRoles.map((role) => <option key={role} value={role}>{role} and above</option>)}
              </select>
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setCreatingFolder(false)} className="rounded-md border border-line px-4 py-2 text-sm font-medium hover:bg-subtle">Cancel</button>
              <button disabled={!newFolderName.trim()} className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent-hover disabled:bg-line disabled:text-muted">
                <FolderPlus size={15} />Create folder
              </button>
            </div>
          </form>
      </Dialog>

      <Dialog open={editing !== null} title="Replace document content" onClose={() => setEditing(null)} className="max-w-2xl">
          {editing && <form onSubmit={saveEdit}>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div><h2 className="font-semibold">Replace document content</h2><p className="mt-1 text-sm text-muted">{editing.filename}</p></div>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close" className="rounded-lg p-2 text-muted hover:bg-subtle"><X size={18} /></button>
            </div>
            <textarea autoFocus required rows={10} value={editContent} onChange={(event) => setEditContent(event.target.value)}
              placeholder="Paste the complete replacement text here."
              className="w-full resize-y rounded-md border border-line p-3 text-sm leading-6 outline-none focus:border-accent focus:ring-4 focus:ring-accent-soft" />
            <div className="mt-4 flex justify-end gap-3">
              <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-line px-4 py-2 text-sm font-medium hover:bg-subtle">Cancel</button>
              <button disabled={saving || !editContent.trim()} className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-on-accent hover:bg-accent-hover disabled:bg-line disabled:text-muted">
                {saving && <LoaderCircle size={15} className="animate-spin" />}Replace and re-index
              </button>
            </div>
          </form>}
      </Dialog>
    </section>
  )
}

export default DocumentPage
