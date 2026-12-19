import { useEffect, useState } from "react"
import { Check, KeyRound, LoaderCircle, Monitor, Moon, PlugZap, Save, ShieldCheck, Sun, UserRound } from "lucide-react"
import { api, type CategoryItem, type CurrentUser } from "./api"
import type { ThemePreference } from "./app/providers/themeTypes"
import { Tabs } from "./Commons/ui"

interface SettingsPageProps {
  user: CurrentUser
  theme: ThemePreference
  onThemeChange: (theme: ThemePreference) => void
}

const SettingsPage = ({ user, theme, onThemeChange }: SettingsPageProps) => {
  const [activeTab, setActiveTab] = useState("profile")
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, Pick<CategoryItem, "name" | "description" | "color">>>({})
  const [savingCategory, setSavingCategory] = useState("")
  const [taxonomyError, setTaxonomyError] = useState("")
  const [taxonomyNotice, setTaxonomyNotice] = useState("")
  const tabs = [
    { value: "profile", label: "Profile" },
    { value: "appearance", label: "Appearance" },
    { value: "workspace", label: "Workspace" },
    { value: "integrations", label: "Integrations" },
    { value: "tokens", label: "API & MCP tokens" },
  ]
  const options: { id: ThemePreference; label: string; icon: typeof Sun; description: string }[] = [
    { id: "light", label: "Light", icon: Sun, description: "A bright, clear workspace" },
    { id: "dark", label: "Dark", icon: Moon, description: "Comfortable in low light" },
    { id: "system", label: "System", icon: Monitor, description: "Follow your device setting" },
  ]

  useEffect(() => {
    if (user.role !== "ADMIN") return
    api.categories().then((items) => {
      setCategories(items)
      setCategoryDrafts(Object.fromEntries(items.map((item) => [item.id, {
        name: item.name, description: item.description, color: item.color,
      }])))
    }).catch((cause: unknown) =>
      setTaxonomyError(cause instanceof Error ? cause.message : "Could not load the workspace taxonomy."))
  }, [user.role])

  const saveCategory = async (category: CategoryItem) => {
    const draft = categoryDrafts[category.id]
    if (!draft) return
    setSavingCategory(category.id)
    setTaxonomyError("")
    setTaxonomyNotice("")
    try {
      await api.updateCategory(category.id, draft)
      setCategories((current) => current.map((item) => item.id === category.id ? { ...item, ...draft } : item))
      setTaxonomyNotice("Category taxonomy saved.")
    } catch (cause) {
      setTaxonomyError(cause instanceof Error ? cause.message : "Could not save this category.")
    } finally {
      setSavingCategory("")
    }
  }

  return (
    <section className="min-h-0 flex-1 overflow-y-auto bg-canvas">
      <div className="mx-auto max-w-4xl space-y-6 px-5 py-8 md:px-10 md:py-10">
        <div>
          <p className="text-sm text-muted">Workspace preferences</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-fg">Settings</h1>
          <p className="mt-2 text-sm text-muted">Manage your profile, appearance, integrations and workspace.</p>
        </div>

        <Tabs value={activeTab} onChange={setActiveTab} items={tabs} label="Settings sections" />

        <div id="settings-sections-panel" role="tabpanel" tabIndex={0} className="space-y-6"
          aria-labelledby={`settings-sections-tab-${activeTab}`}>
        {activeTab === "profile" && <>
          <section className="ui-glass rounded-lg p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="rounded-lg border border-line/60 bg-subtle/45 p-2 text-muted"><UserRound size={18} /></span>
              <div><h2 className="font-semibold text-fg">Profile</h2><p className="mt-1 text-sm text-muted">Your signed-in workspace identity.</p></div>
            </div>
            <dl className="mt-5 grid gap-4 border-t border-subtle pt-4 sm:grid-cols-2">
              <div><dt className="text-xs text-muted">Email</dt><dd className="mt-1 text-sm font-medium text-fg">{user.email}</dd></div>
              <div><dt className="text-xs text-muted">Workspace role</dt><dd className="mt-1 text-sm font-medium text-fg">{user.role}</dd></div>
            </dl>
          </section>
          <section className="ui-glass rounded-lg p-5 md:p-6">
            <div className="flex items-start gap-3">
              <span className="rounded-lg border border-line/60 bg-subtle/45 p-2 text-muted"><ShieldCheck size={18} /></span>
              <div><h2 className="font-semibold text-fg">Security</h2><p className="mt-1 text-sm text-muted">Your account uses Google sign-in and a protected server session.</p></div>
            </div>
            <p className="mt-4 border-t border-subtle pt-4 text-sm leading-6 text-muted">
              Document and folder access is enforced using your workspace role and the permissions inherited from each document&apos;s folder.
            </p>
          </section>
        </>}

        {activeTab === "appearance" && <section className="ui-glass rounded-lg p-5 md:p-6">
          <div className="flex items-start gap-3">
            <span className="rounded-lg border border-line/60 bg-subtle/45 p-2 text-muted"><Sun size={18} /></span>
            <div><h2 className="font-semibold text-fg">Appearance</h2><p className="mt-1 text-sm text-muted">Choose how Edify looks on this device.</p></div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {options.map(({ id, label, icon: Icon, description }) => (
              <button key={id} type="button" onClick={() => onThemeChange(id)} aria-pressed={theme === id}
                className={`rounded-md border p-4 text-left transition ${
                  theme === id ? "border-accent bg-accent-soft/40 ring-2 ring-accent-soft" : "border-line/80 bg-subtle/30 hover:bg-subtle/55"
                }`}>
                <span className="flex items-center justify-between"><Icon size={17} className="text-muted" />{theme === id && <Check size={16} className="text-accent" />}</span>
                <span className="mt-3 block text-sm font-semibold text-fg">{label}</span>
                <span className="mt-1 block text-xs text-muted">{description}</span>
              </button>
            ))}
          </div>
        </section>}

        {activeTab === "workspace" && <>
          <section className="ui-glass rounded-lg p-5 md:p-6">
            <div><h2 className="font-semibold text-fg">AI preferences</h2><p className="mt-1 text-sm text-muted">Answers are grounded in authorized documents and use the workspace-configured model.</p></div>
            <p className="mt-4 border-t border-subtle pt-4 text-sm leading-6 text-muted">
              Source citations are always included so you can verify generated answers against their documents. The AI model is configured by your workspace administrator.
            </p>
          </section>
          {user.role === "ADMIN" && <section className="ui-glass rounded-lg p-5 md:p-6">
            <div>
              <h2 className="font-semibold text-fg">Category taxonomy</h2>
              <p className="mt-1 text-sm text-muted">Edit category names, descriptions, and colors used throughout the workspace.</p>
            </div>
            {taxonomyError && <p role="alert" className="mt-4 text-sm text-danger">{taxonomyError}</p>}
            {taxonomyNotice && <p role="status" className="mt-4 text-sm text-success">{taxonomyNotice}</p>}
            <div className="mt-4 divide-y divide-line border-y border-line">
              {categories.map((category) => {
                const draft = categoryDrafts[category.id]
                if (!draft) return null
                return <div key={category.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(8rem,0.7fr)_minmax(12rem,1.3fr)_5rem_auto] sm:items-end">
                  <label className="text-xs font-medium text-muted">Name
                    <input value={draft.name} maxLength={80} onChange={(event) => setCategoryDrafts((current) => ({
                      ...current, [category.id]: { ...current[category.id], name: event.target.value },
                    }))} className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent" />
                  </label>
                  <label className="text-xs font-medium text-muted">Description
                    <input value={draft.description} maxLength={255} onChange={(event) => setCategoryDrafts((current) => ({
                      ...current, [category.id]: { ...current[category.id], description: event.target.value },
                    }))} className="mt-1 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent" />
                  </label>
                  <label className="text-xs font-medium text-muted">Color
                    <input type="color" value={draft.color} onChange={(event) => setCategoryDrafts((current) => ({
                      ...current, [category.id]: { ...current[category.id], color: event.target.value },
                    }))} aria-label={`Color for ${draft.name}`} className="mt-1 h-9 w-full rounded-md border border-line bg-surface p-1" />
                  </label>
                  <button type="button" disabled={savingCategory === category.id} onClick={() => void saveCategory(category)}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-line px-3 py-2 text-sm font-medium text-fg hover:bg-subtle disabled:opacity-60">
                    {savingCategory === category.id ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
                    Save
                  </button>
                </div>
              })}
            </div>
          </section>}
        </>}

        {activeTab === "integrations" &&
          <section className="rounded-lg border border-line bg-surface p-5">
              <div className="flex items-center gap-2"><PlugZap size={17} className="text-accent" /><h2 className="font-semibold text-fg">Integrations</h2></div>
              <p className="mt-2 text-sm leading-6 text-muted">Confluence, Jira, Slack and Gmail integrations are coming soon.</p>
              <span className="mt-4 inline-flex rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">Not connected</span>
          </section>}

        {activeTab === "tokens" &&
          <section className="rounded-lg border border-line bg-surface p-5">
              <div className="flex items-center gap-2"><KeyRound size={17} className="text-accent" /><h2 className="font-semibold text-fg">API and MCP tokens</h2></div>
              <p className="mt-2 text-sm leading-6 text-muted">Personal access tokens and MCP authorization are not available yet.</p>
              <span className="mt-4 inline-flex rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">Coming soon</span>
          </section>
        }
        </div>
      </div>
    </section>
  )
}

export default SettingsPage
