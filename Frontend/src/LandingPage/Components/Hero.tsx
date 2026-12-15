import { BookOpen, FileSearch, ShieldCheck, Sparkles } from "lucide-react"

interface HeroProps {
  onSignIn: () => void
  loading?: boolean
}

const features = [
  { icon: BookOpen, title: "Ingest anything", text: "Upload PDF, DOCX, Markdown or text and watch it parsed, chunked and indexed." },
  { icon: FileSearch, title: "Grounded answers", text: "Ask questions and get answers with citations pointing back to your documents." },
  { icon: ShieldCheck, title: "Role-based access", text: "Folder and document permissions decide exactly what each person can search." },
]

const Hero = ({ onSignIn, loading = false }: HeroProps) => {
  return (
    <>
      <section className="ui-art-grid relative flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center overflow-hidden bg-slate-50 px-6 py-16">
        <div aria-hidden="true" className="ui-hero-glow ui-hero-glow-teal left-[8%] top-[18%] h-72 w-72" />
        <div aria-hidden="true" className="ui-hero-glow ui-hero-glow-pink right-[6%] top-[34%] h-64 w-64" />

        <div className="relative mb-12 text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-teal-300/40 bg-teal-50/25 px-4 py-2 text-sm font-medium text-teal-600">
            <Sparkles size={15} /> AI Powered Enterprise Knowledge Platform
          </p>
          <h1 className="mb-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl md:text-6xl">
            Turn Knowledge Into <span className="text-pink-500">Intelligence</span>
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-slate-600">
            Organize, search and discover company knowledge with semantic retrieval, precise citations, and role-aware AI answers.
          </p>
        </div>

        <div className="relative mb-14 grid w-full max-w-5xl gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.1fr)]" aria-hidden="true">
          <div className="book-scene relative mx-auto w-full max-w-md">
            <div className="relative h-72 rounded-2xl border border-slate-200/60 bg-slate-100/30 p-5 book-spine-shadow">
              <div className="book-pages absolute inset-y-6 right-5 w-[47%] rounded-r-2xl border border-slate-200/40 bg-slate-100" />
              <div className="book-page-left absolute inset-y-8 right-[42%] w-[42%] rounded-l-xl border border-slate-200/30 bg-slate-100/95" />
              <div className="book-page-right absolute inset-y-8 right-5 w-[42%] rounded-r-xl border border-slate-200/30 bg-slate-100/95" />
              <div className="book-cover absolute inset-y-4 left-4 w-[48%] rounded-l-2xl rounded-r-xl border border-pink-400/40 bg-gradient-to-br from-pink-500 via-pink-600 to-teal-500 p-5 text-on-accent">
                <p className="text-xs font-semibold uppercase tracking-[0.16em]">Edify</p>
                <p className="mt-4 text-xl font-semibold leading-tight">Private Knowledge Book</p>
                <p className="mt-3 text-xs text-slate-900/85">Hover to open and preview citation-backed answers.</p>
              </div>
              <div className="relative z-10 flex h-full flex-col justify-end">
                <p className="text-xs uppercase tracking-wide text-slate-500">Knowledge design</p>
                <p className="text-sm font-semibold text-slate-700">Interactive indexed archive</p>
              </div>
            </div>
          </div>

          <div className="ui-glass overflow-hidden rounded-2xl">
            <div className="flex items-center gap-2 border-b border-slate-200/40 bg-slate-100/40 px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-pink-500" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />
              <span className="ml-3 truncate rounded-md bg-slate-50/80 px-3 py-1 text-xs text-slate-500">edify - AI assistant</span>
            </div>
            <div className="space-y-4 p-5 text-left text-sm sm:p-6">
              <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm border border-slate-300/60 bg-slate-100 px-4 py-3 text-slate-800">
                How many days of parental leave do employees get?
              </div>
              <div className="max-w-[92%] leading-7 text-slate-700">
                Full-time employees receive <strong className="font-semibold text-slate-900">26 weeks of paid parental leave</strong>,
                which can be taken in up to two blocks within the first year <span className="text-teal-600">[1]</span>.
                Managers must be notified at least 30 days in advance <span className="text-teal-600">[2]</span>.
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { n: 1, name: "HR Policy Handbook.pdf", meta: "page 14 - Leave", score: 94 },
                  { n: 2, name: "Manager Guide.docx", meta: "section 3.2", score: 88 },
                ].map((s) => (
                  <div key={s.n} className="rounded-xl border border-slate-200/70 bg-slate-100/70 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-xs font-semibold text-slate-700">[{s.n}] {s.name}</span>
                      <span className="shrink-0 text-[11px] font-medium text-teal-600">{s.score}% match</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{s.meta}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="relative flex flex-wrap justify-center gap-4">
          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="rounded-xl bg-pink-500 px-8 py-4 font-semibold text-on-accent shadow-lg shadow-pink-900/30 transition hover:-translate-y-0.5 hover:bg-pink-600 disabled:opacity-60"
          >
            {loading ? "Connecting…" : "Sign in with Google →"}
          </button>
          <button
            type="button"
            onClick={() => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" })}
            className="rounded-xl border border-teal-400/70 bg-slate-100/40 px-8 py-4 font-semibold text-teal-600 transition hover:-translate-y-0.5 hover:bg-teal-50/40"
          >
            Explore the platform
          </button>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-16 border-t border-slate-200/70 bg-slate-50 px-6 py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-slate-900">How Edify works</h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">
            Securely ingest your knowledge and find answers grounded in your documents.
          </p>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-slate-200/80 bg-slate-100/40 p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50/60 text-teal-600">
                  <Icon size={21} />
                </span>
                <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <footer className="border-t border-slate-200 bg-slate-100/40 px-6 py-8 text-center text-sm text-slate-500">
        © {new Date().getFullYear()} Edify · Private knowledge search with source citations
      </footer>
    </>
  )
}

export default Hero
