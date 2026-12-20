import { ArrowRight, FileText, ShieldCheck } from "lucide-react"

interface HeroProps {
  onSignIn: () => void
  loading?: boolean
}

const features = [
  { step: "01", title: "Connect", text: "Upload PDFs, DOCX files, Markdown or pasted text." },
  { step: "02", title: "Index", text: "Edify chunks, embeds and applies your workspace permissions." },
  { step: "03", title: "Ask", text: "Get grounded answers with citations you can verify." },
]

const Hero = ({ onSignIn, loading = false }: HeroProps) => {
  return (
    <>
      <section id="product" className="border-b border-line bg-canvas px-6 py-16 md:py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.9fr)]">
          <div>
            <p className="text-sm font-medium text-accent">Role-aware enterprise search</p>
            <h1 className="mt-4 max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight text-fg md:text-[56px]">
              Answers from your company&apos;s documents, with sources.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted md:text-lg">
              Upload policies, specs and wikis. Edify answers questions using only what each person is allowed to see, and cites every claim.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button type="button" onClick={onSignIn} disabled={loading}
                className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-3 text-sm font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-60">
                {loading ? "Connecting…" : "Get started"} <ArrowRight size={16} />
              </button>
              <button type="button" onClick={() => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" })}
                className="rounded-md border border-line bg-surface px-5 py-3 text-sm font-medium text-fg hover:bg-subtle">
                See how it works
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="text-sm font-medium text-fg">Knowledge workspace</span>
              <span className="rounded-md bg-success/10 px-2 py-1 text-xs font-medium text-success">Authorized</span>
            </div>
            <div className="grid grid-cols-[180px_1fr] min-h-[360px]">
              <aside className="border-r border-line bg-subtle p-3">
                {["Overview", "Assistant", "Knowledge", "Access"].map((item, index) => (
                  <div key={item} className={`mt-1 rounded-md px-3 py-2 text-xs ${index === 1 ? "bg-accent-soft font-medium text-accent" : "text-muted"}`}>{item}</div>
                ))}
              </aside>
              <div className="p-5">
                <p className="text-xs text-muted">Question</p>
                <p className="mt-2 text-sm font-medium text-fg">What is our remote work policy?</p>
                <div className="mt-6 border-t border-line pt-5">
                  <p className="text-sm leading-6 text-fg">Employees may work remotely up to three days per week, subject to manager approval <span className="text-accent">[1]</span>.</p>
                  <div className="mt-5 rounded-md border border-line bg-subtle p-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-fg"><FileText size={14} /> Remote Work Policy.pdf</div>
                    <p className="mt-2 text-xs leading-5 text-muted">Section 3 · Full-time employees</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-16 border-b border-line bg-surface px-6 py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-center text-2xl font-semibold tracking-tight text-fg md:text-3xl">How Edify works</h2>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {features.map(({ step, title, text }) => (
              <div key={title} className="rounded-lg border border-line bg-canvas p-6">
                <span className="font-mono text-xs text-accent">{step}</span>
                <h3 className="mt-4 font-semibold text-fg">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="security" className="border-b border-line px-6 py-16">
        <div className="mx-auto max-w-5xl rounded-lg border border-line bg-surface p-6 md:flex md:items-center md:justify-between md:p-8">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 text-fg"><ShieldCheck size={18} className="text-success" /><h2 className="font-semibold">Retrieval is permission-aware</h2></div>
            <p className="mt-2 text-sm leading-6 text-muted">Unauthorized chunks are filtered before they reach the language model.</p>
          </div>
          <span className="mt-5 inline-block rounded-md border border-line px-3 py-2 font-mono text-xs text-muted md:mt-0">role + folder rules</span>
        </div>
      </section>

      <section id="integrations" className="px-6 py-14">
        <div className="mx-auto max-w-5xl text-center">
          <p className="text-sm font-medium text-fg">Integrations</p>
          <p className="mt-3 text-sm text-muted">Confluence · Jira · Slack · Gmail <span className="ml-2 text-xs">(Coming soon)</span></p>
        </div>
      </section>

      <footer className="border-t border-line px-6 py-8 text-center text-sm text-muted">
        © {new Date().getFullYear()} Edify
      </footer>
    </>
  )
}

export default Hero
