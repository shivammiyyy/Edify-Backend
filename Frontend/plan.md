# Edify: Project Analysis and Redesign Plan

*Based on the `feat/ui_update` branch (commit 1f6abc3), the README on `main`, the schema and controllers, and your six screenshots. I read the code and ran nothing, so build and test status is unverified.*

## 1. The short version

- **The product is sound; the presentation is the problem.** The backend has real engineering (hybrid pgvector + full-text retrieval, role filters inside the SQL, async ingestion, SSE streaming). The UI hides that behind a look that reads as a template.
- **Why it reads as “AI-generated”:** neon teal and hot pink on near-black, grid and glow backgrounds, a 3D hover book, a gradient headline word, generic copy (“Turn Knowledge Into Intelligence”), a fake chat in the hero, and uniform rounded cards with tiny type.
- **Why the code is hard to read:** the Tailwind palette is hijacked. `slate-*`, `teal-*`, `pink-*` and even `white` are remapped to custom tokens, and the dark theme inverts the scale. `bg-slate-50` is actually dark teal. Nobody can read a class and know the colour.
- **The branch only restyled.** `FILE_ORGANIZATION_PLAN.md` describes a good target structure, but nothing in it was done. There is still no router, one 588-line page with 24 `useState` calls, and one 322-line `api.ts`.
- **Your three RAG plans are feasible, each with a prerequisite.** Categories are cheap and should go first. MCP needs API tokens, which the app deliberately does not have today. Connectors need a real permission model and tenant isolation.
- **Recommended order:** foundations and design system, then the UI rebuild, then categories, then MCP, then permissions and tenancy, then connectors (Atlassian first).

## 2. What Edify is today

A role-aware knowledge workspace. React 19 + TypeScript + Vite + Tailwind 4 in front of Spring Boot 17 with Google OIDC and session cookies. Documents land in MinIO (or Supabase on this branch), are chunked and embedded asynchronously via Kafka and Vert.x, and are stored in PostgreSQL/pgvector. Questions go through intent classification, hybrid retrieval, a 0.7/0.3 rerank and an LLM, and answers stream back over SSE with citations.

**Strengths to keep and to show in the product:**

- Authorization is enforced in retrieval, so inaccessible chunks never reach the LLM. This is the single best selling point and the current UI never mentions it.
- Versioned documents with content hashes, per-folder minimum roles, and persisted ingestion job state.
- Swappable LLM and embedding providers, an Actuator and Micrometer setup, Testcontainers tests, and CI.

**Backend limits that shape the roadmap (from README and schema):**

| Limit | Evidence | Why it matters |
| --- | --- | --- |
| Session-only auth, “no stateless API tokens” | README, `SecurityConfig` | Blocks MCP and any agent access |
| Permissions are a minimum-role threshold | `min_role_required` on folder, document and chunk | Cannot express “only members of #hr-private” |
| No tenant isolation | README states it | Connector tokens are workspace secrets; this must be solved first |
| Metadata exists but is free text | `department`, `document_type`, `tags` on `document_meta` | Good start for categories, but nothing populates it and the paste form has no field for it |
| No schema migrations | idempotent `schema.sql` | New connector tables need Flyway or Liquibase first |
| `ivfflat ... lists = 100` created in `schema.sql` | `chunk_embedding` index | An ivfflat index built on an empty table has poor recall; HNSW is the safer default |
| Fixed word-count chunking, no page or section offsets | README | Citations show “page 14” only if offsets exist; today they are often empty |

## 3. Frontend analysis

### 3.1 Why it looks AI-generated

| Observation | Where | Direction |
| --- | --- | --- |
| Neon teal `#00b5b5` and hot pink `#f44d78` on `#021f28`, with grid and glow art | `index.css`, landing | One restrained accent on a neutral base |
| Two competing accents: teal for navigation, pink for the primary button | sidebar vs buttons | One accent for all interactive elements |
| Dark as the default theme | `:root` is dark, `html.light` overrides | Light default (enterprise buyers, HR documents), dark as a proper option |
| Gradient headline word, 3D hover book, `hover:-translate-y-0.5` buttons | Hero, `ui.tsx`, `.book-scene` | Remove. Flat, quiet, fast |
| Everything is a `rounded-2xl` translucent card | `Card` in `ui.tsx` | 8px radius, solid surfaces, borders instead of glows |
| Mock chat in the hero with invented numbers (“26 weeks of paid parental leave”) | landing | Use a real screenshot of a seeded demo workspace |
| Generic copy: “Turn Knowledge Into Intelligence”, “Knowledge OS” | landing | Say what it does: answers from your documents, with sources |
| Stock open-book logo | sidebar, landing | A simple wordmark plus a small mark |
| Body text around 11–12px and low-contrast muted text on dark | sidebar, cards, footnotes | 14px base, 12px minimum, contrast checked |

### 3.2 Why the code is hard to read

1. **The palette hijack.** `@theme` maps Tailwind’s default names to unrelated values. Light mode flips the whole scale again. Replace it with semantic tokens (section 4).
2. **Misleading names.** The app shell lives in `SearchPage/Index.tsx` and is imported as `Workspace`. `SourceCards` is defined at the bottom of that file. `Index.tsx` is used as a filename three times.
3. **God components.** `DocumentPage/Index.tsx` is 588 lines with 24 `useState` calls (folders, uploads, text ingestion, versions and modals together). `SearchPage/Index.tsx` is 379 lines.
4. **No router.** `package.json` has no routing library, so there are no deep links, no working back button and no shareable URLs for a conversation or folder.
5. **Duplicated logic.** `App.tsx` implements session loading twice (`loadSession` and an almost identical `useEffect`).
6. **One `api.ts`** with every endpoint and type (322 lines), and no data-fetching layer for caching, retries or loading states.
7. **Long class strings repeated inline** instead of variants on shared primitives.
8. **Hand-rolled `Modal`.** It closes on overlay click only: no Escape key, no focus trap, no scroll lock. A Radix-based dialog fixes this for free.
9. **Mixed concerns in the branch.** One commit combines the Supabase storage backend with UI work; keep them separate.

### 3.3 Screen notes from your screenshots

- **Overview:** the greeting shows the raw handle “shivamprofessional1” instead of a display name. Two of five tiles read 0 and carry the same visual weight as real data. There is no first-run guidance.
- **AI assistant:** the empty state is fine but generic. The composer is small and there is no way to scope a question to a folder or category. The nav icon is a magnifier, not a chat icon.
- **Knowledge:** the upload box and the “paste text” form push the actual document list below the fold. For a drive-like product, the file table should be the page.
- **Access management:** two different people are both named “Shivam Kumar”, distinguishable only by tiny email text. The permissions explanation is a footnote at 11px.
- **Settings:** clean, but it will need room for Integrations and API tokens.
- **Landing:** the layout (nav, hero, product card, two CTAs) is standard, but it contains no real product shot, no proof and no explanation of the permission model.

## 4. Design direction

**Positioning:** calm, credible, tool-like. References for tone: Linear, Notion, Vercel’s dashboard, Stripe docs, Glean. Content and density first; colour only where it means something.

**Principles**

1. One accent colour, used only for interactive elements and focus.
2. Hierarchy comes from type size, weight and spacing, not from cards and glow.
3. Borders over shadows. Solid surfaces over translucent ones.
4. Real content and real empty states, never decorative filler.
5. Light and dark are equal citizens, both driven by the same semantic tokens.

**Palette (“Ink and Cobalt”)**

| Token | Light | Dark |
| --- | --- | --- |
| canvas | `#FAFAF9` | `#0E0F11` |
| surface | `#FFFFFF` | `#16171A` |
| subtle | `#F4F4F2` | `#1D1E22` |
| line | `#E7E5E0` | `#2A2B30` |
| fg | `#1C1B18` | `#ECECEA` |
| muted | `#6B6962` | `#9A9AA0` |
| accent | `#2F5BEA` | `#6C8CFF` |
| accent-soft | `#EEF2FF` | `#1A2140` |
| success / warning / danger | `#1F8A5B` / `#B7791F` / `#D13B3B` | lighter equivalents |

These pairs are chosen to target WCAG AA (4.5:1 for body text); run them through a contrast checker when implementing. If you want to keep some brand continuity, the alternative is a deep forest green accent (`#1F6F5C`) on the same neutrals. Drop the pink entirely.

**Typography:** Inter (self-hosted via `@fontsource-variable/inter`, so there is no layout shift or third-party request), JetBrains Mono for IDs and code. App scale: 12 / 14 (base) / 16 / 20 / 28 px. Landing headline 48–56px with tight tracking and no gradient.

**Shape and motion:** radius 6px for controls, 8px for cards and 12px for dialogs. No glow. Transitions 120–150ms on colour and opacity only. Respect `prefers-reduced-motion`.

**Copy voice:** specific and short.

- Hero: “Answers from your company’s documents, with sources.”
- Sub: “Upload policies, specs and wikis. Edify answers questions using only what each person is allowed to see, and cites every claim.”
- Empty overview: “Your workspace is empty. Upload your first document to start asking questions.”

**Token implementation** (replaces the current `@theme` block entirely):

```css
@import "tailwindcss";

:root {
  --canvas: #FAFAF9;  --surface: #FFFFFF;  --subtle: #F4F4F2;  --line: #E7E5E0;
  --fg: #1C1B18;      --muted: #6B6962;
  --accent: #2F5BEA;  --accent-hover: #2449C4;  --accent-soft: #EEF2FF;  --on-accent: #FFFFFF;
  --success: #1F8A5B; --warning: #B7791F;       --danger: #D13B3B;
  color-scheme: light;
}

:root.dark {
  --canvas: #0E0F11;  --surface: #16171A;  --subtle: #1D1E22;  --line: #2A2B30;
  --fg: #ECECEA;      --muted: #9A9AA0;
  --accent: #6C8CFF;  --accent-hover: #8AA3FF;  --accent-soft: #1A2140;  --on-accent: #0E0F11;
  color-scheme: dark;
}

@theme inline {
  --color-canvas: var(--canvas);   --color-surface: var(--surface);
  --color-subtle: var(--subtle);   --color-line: var(--line);
  --color-fg: var(--fg);           --color-muted: var(--muted);
  --color-accent: var(--accent);   --color-accent-hover: var(--accent-hover);
  --color-accent-soft: var(--accent-soft);  --color-on-accent: var(--on-accent);
  --color-success: var(--success); --color-warning: var(--warning); --color-danger: var(--danger);
}
```

Before and after, so the intent is clear:

```tsx
// Before: what colour is this?
<div className="rounded-2xl border border-slate-200/70 bg-slate-100/30" />

// After: readable by anyone
<div className="rounded-lg border border-line bg-surface" />
```

## 5. Screen redesign

**App shell.** Fixed 240px sidebar: wordmark, then Overview, Assistant, Knowledge, Access, Settings, with the user menu pinned at the bottom (avatar, name, role, sign out). Conversation history moves inside the Assistant page as a secondary list instead of living in the global nav. A slim top bar shows breadcrumbs and a global ⌘K search/ask command. Collapses to a drawer below 768px.

**Landing.** Sticky nav (Product, Security, Integrations, Sign in, primary “Get started”). Hero with the new headline and a real product screenshot. Three-step “how it works” (connect, index, ask). A Security section that explains role-aware retrieval, which is the real differentiator. An Integrations row showing Slack, Confluence, Jira and Gmail as “Coming soon”. Footer. Remove the 3D book, grid and glow.

**Overview.** One row of at most three metrics (Documents, Indexed, Needs attention), shown only once there is data. Before data exists, show a setup checklist: upload a document, ask a question, invite a teammate, connect a source. Below: recent documents as a compact table, an inline “Ask your knowledge base” input with suggested prompts, and an activity list that names the actor (“Shivam added 02\_code\_of\_conduct.docx”). Greet by display name.

**Assistant.** Single centred column, max width about 720px. Larger composer with scope chips (All sources, a folder, a category). Citations as numbered markers in the text with a hover preview, and a right-hand panel that opens the cited passage. Empty state suggests prompts based on the workspace’s actual categories. Streaming status shown as one quiet line (“Searching 14 documents…”).

**Knowledge.** Left: folder tree. Main: a table with Name, Category, Source, Status, Updated, Access. “Upload” button plus drag-and-drop over the whole page. “Paste text” becomes a dialog. Filters for category, source and status. Row click opens a side panel with versions, ingestion job state and chunks preview. Bulk select and a trash view later.

**Access.** Table with avatar, name, email (primary text), role select, last login, status. “Invite” action. Disambiguate duplicate names by always showing email. Move the role-rules explanation into a visible info panel.

**Settings.** Tabs: Profile, Appearance, Integrations (new), API and MCP tokens (new), Workspace. Appearance offers Light, Dark and System, defaulting to System.

## 6. Frontend architecture and readability

**Adopt `FILE_ORGANIZATION_PLAN.md` with three changes:** add a router, add a data layer, and keep features self-contained.

```text
src/
  app/            App.tsx, providers (Auth, Theme, Query), router.tsx
  pages/          landing/  overview/  assistant/  knowledge/  access/  settings/
                  (each page: Page.tsx + components/ + hooks/)
  features/       conversations/  documents/  folders/  users/  tokens/  connectors/
                  (each: api.ts, types.ts, hooks.ts)
  components/     ui/ (Button, Input, Select, Card, Badge, Table, Dialog, Tabs, Toast, EmptyState)
                  layout/ (AppShell, Sidebar, Topbar)
  lib/            http.ts (fetch + CSRF + ApiError), cn.ts, format.ts
  styles/         tokens.css, base.css
```

**Routes** (React Router): `/` landing, `/app` overview, `/app/assistant` and `/app/assistant/:conversationId`, `/app/knowledge/*` (folder path in the URL), `/app/access`, `/app/settings/:tab`.

**Rules that keep it readable**

1. Semantic tokens only; never override Tailwind’s default palette names.
2. One component per file, named after the file. No `Index.tsx`. Target under 150 lines per component.
3. Pages compose; hooks fetch. A page should read like an outline.
4. Long class lists live inside primitives with variants (`cva`), not repeated in pages.
5. Use TanStack Query for server state; delete hand-written loading and error `useState` clusters.
6. Use Radix primitives (via shadcn/ui or directly) for Dialog, Select, Tabs, Tooltip and Dropdown to get focus trapping and keyboard support.
7. Split `api.ts` by domain, with typed responses and a single `ApiError`.
8. Path alias `@/`, Prettier, ESLint rules for import order, and comments that explain why, not what.
9. Tests: Vitest and Testing Library for primitives and hooks, one Playwright smoke test (sign-in stub, upload, ask).

**Migration in small, reviewable PRs**

1. Tokens, light/dark switch and font; delete the palette hijack. Fix breakages with find-and-replace (`slate-*` to `fg`/`muted`/`line`).
2. Router, `AuthProvider` (removes the duplicated session logic), AppShell.
3. Primitives and Query layer; replace `Modal` with a Radix dialog.
4. Rebuild pages one at a time: Knowledge, Assistant, Overview, Access, Settings, Landing.
5. Delete dead CSS (`.book-*`, `ui-art-*`), update README screenshots.

## 7. RAG roadmap

### 7.1 MCP server so agents can use Edify

**Verdict: yes, and it is a modest build once authentication exists.**

**Authentication is the real work.** MCP clients (Claude, Cursor, custom agents) cannot complete a Google login in a browser session or send CSRF tokens. You need a second, stateless door:

- **Phase 1:** personal access tokens. Table `api_token(id, user_id, name, token_hash, scopes, expires_at, last_used_at, revoked_at)`. Show the token once, store only a hash. A separate `SecurityFilterChain` for `/mcp/**` authenticates `Authorization: Bearer` and has CSRF disabled for that chain only. The token acts as its owner, so role filters and folder rules apply unchanged.
- **Phase 2:** OAuth 2.1 with dynamic client registration, which is what the MCP authorization spec expects for remote servers, so users can connect with a login prompt instead of pasting tokens.
- This reverses the README’s “no stateless API tokens” stance. Record it as a deliberate decision in `ARCHITECTURE.md`.

**Where it lives.** Run it inside the Spring Boot app at `/mcp` over Streamable HTTP. It can call `RagOrchestrator` and `VectorSearchService` directly and reuse `AuthorizationService`, rather than duplicating authorization in a second service. Spring AI’s MCP server starters are the likely implementation; check compatibility with your Spring Boot version before committing.

**Tools (read-only first):**

| Tool | Input | Returns |
| --- | --- | --- |
| `search_knowledge` | query, optional category, folder, tags, `top_k` | ranked chunks with document, version, location and score |
| `ask_knowledge` | question, same filters | grounded answer plus citations |
| `list_categories` | none | categories with document counts |
| `list_sources` | none | folders and connected sources |
| `get_document` | document id | metadata and extracted text (paged) |

Prefer `search_knowledge` for agents: it returns evidence and lets the calling model reason, which is cheaper and more controllable than a second LLM hop. Add write tools (`add_document`) later behind a `write` scope.

**Safeguards:** scopes on tokens (`read`, `write`), per-token rate limits through the existing Redis limiter, an audit row per call, and a warning in tool descriptions that returned text is untrusted data (the RAG prompt already treats it that way).

**UI:** Settings, API and MCP tokens: create, name, scope, expiry, last used, revoke, plus a copy-paste snippet, for example:

```bash
claude mcp add --transport http edify https://YOUR-HOST/mcp --header "Authorization: Bearer YOUR_TOKEN"
```

Test with MCP Inspector before any client.

### 7.2 Connectors: Gmail, Slack, Confluence, Jira

**Verdict: yes, but it is the largest item, and two prerequisites come first.**

**Prerequisite A: a permission model that can represent sources.** A minimum-role threshold cannot say “visible only to members of this Slack channel” or “only to the mailbox owner”. Add a visibility layer:

- `document_meta.visibility`: `WORKSPACE`, `ROLE_GATED` (today’s behaviour) or `PRIVATE`.
- An ACL table `document_acl(document_id, principal_type, principal_id)` for explicit grants.
- Apply the same predicate in retrieval SQL as today’s role filter, so unauthorized chunks still never reach the LLM.
- Start simple: Gmail is `PRIVATE` to its owner. Admin-selected Confluence spaces, Jira projects and Slack channels are `WORKSPACE` with a clear warning at connect time. Mirroring source permissions can follow.

**Prerequisite B: tenant isolation.** Connector tokens are secrets for a whole organisation. The README already says the app is not tenant-isolated. Add `tenant_id` to every table, the retrieval filters and object storage paths before storing anyone’s OAuth tokens. If this stays a single-company or portfolio deployment, you can defer this and keep connectors admin-only, but say so explicitly.

**Design: a connector SPI feeding the existing pipeline.**

```text
SourceConnector
  authorize()                 OAuth flow, returns tokens
  listScopes()                spaces / projects / channels / labels
  listChanges(scope, cursor)  incremental changes since last sync
  fetch(item)                 normalised content + metadata
```

Each fetched item becomes a normal document, so it reuses chunking, embedding, versioning and the Kafka/Vert.x ingestion jobs. New tables: `connector_account` (provider, owner, encrypted tokens, status), `connector_source` (selected scopes, cursor), `sync_run` (stats and errors). New `document_meta` columns: `source_type`, `source_url`, `external_id`, `external_updated_at`. Encrypt tokens at rest (AES-GCM, key from environment or a KMS).

**What counts as one document:**

| Source | Document unit | Auth | Sync approach | Watch out for |
| --- | --- | --- | --- | --- |
| Confluence | page, plus attachments later | Atlassian OAuth 2.0 (3LO) | poll by last-modified, webhooks later | Convert storage-format HTML to clean text; keep page URL for citations |
| Jira | issue with description and comments | same Atlassian app | JQL `updated >= cursor` | Many tiny issues; consider per-epic grouping |
| Slack | thread (not single messages) | Slack OAuth, bot scopes | history API plus Events API | Slack tightened history rate limits for some apps in 2025; verify current limits |
| Gmail | email thread | Google OAuth | Gmail history API | Read scopes are “restricted”, requiring Google verification and a security review before public launch; always `PRIVATE` |

**Order:** Confluence and Jira together first (one auth app, the best fit for a knowledge base), then Slack, then Gmail last (compliance cost and privacy sensitivity are highest). Handle deletions and revoked access by removing documents and chunks and marking the account `NEEDS_REAUTH`.

**UI:** Settings, Integrations: a card per provider with status, Connect, scope picker, last sync, items indexed and errors. In Knowledge, the Source column shows the provider icon and links to the original page.

### 7.3 Indexes by category of data

I read this as **a category taxonomy with category-aware retrieval**, not separate physical vector indexes. If you meant separate indexes per category, say so, but I would not start there: one vector table with metadata pre-filters is simpler and scales well past this project’s size.

**Good news:** retrieval already filters by `department`, `documentType` and `tags` inside the SQL. The gap is that nothing sets them well and the UI exposes none of it.

**Design**

1. **First-class categories.** `category(id, name, slug, description, color)` and `document_category(document_id, category_id, confidence, source)` where `source` is `RULE`, `LLM` or `MANUAL`. One primary category per document plus free tags. Seed defaults: HR, Engineering, Legal, Finance, IT and Security, Sales, Support, General.
2. **Classify at ingestion.** Add a `CLASSIFYING` stage after text extraction. Connector items get rule-based categories (Jira is Tickets, Slack is Conversations), and documents get an LLM label from the title and first chunks, with a confidence score. Low confidence lands in a “Needs review” queue; manual changes always win and are never overwritten by re-classification.
3. **Category-aware retrieval.** Explicit scope chips apply a hard SQL filter. Otherwise, predict likely categories from the question (extend `QueryIntentClassifier`) and use them as a soft boost rather than a filter, so a misclassified document can never be hidden from an answer.
4. **Index hygiene.** Move `chunk_embedding` to HNSW, or at least rebuild ivfflat after data exists. Filtered vector queries can under-return results, so test recall with filters on and look at pgvector’s iterative scan options. Build a small golden question set (20–30 questions) and measure retrieval before and after each change.
5. **UI.** Category chip column and sidebar filter in Knowledge; scope chip in the Assistant; a Taxonomy page for admins; an Overview panel showing documents per category and how many need review.

## 8. Phased roadmap

Effort is a rough guess for one developer and will vary.

| Phase | Scope | Rough effort | Depends on |
| --- | --- | --- | --- |
| 0 | Flyway migrations, split the Supabase work from the UI branch, delete the palette hijack, add tokens, font and theme switch | 2–3 days | none |
| 1 | Router, AuthProvider, AppShell, primitives, Query layer | 1 week | 0 |
| 2 | Rebuild Knowledge, Assistant, Overview, Access, Settings, Landing; real screenshots; README refresh | 1.5–2 weeks | 1 |
| 3 | Categories: schema, classification stage, filters in API and UI, HNSW, golden eval set | 1–1.5 weeks | 0 (UI parts need 2) |
| 4 | API tokens and `/mcp` endpoint with the five tools, token UI, docs | 1 week | 0 |
| 5 | Visibility and ACL model, and tenant isolation if multi-customer | 1.5–2 weeks | 0 |
| 6 | Connector SPI, Atlassian (Confluence + Jira), Integrations UI | 2 weeks | 3, 5 |
| 7 | Slack, then Gmail (including Google verification lead time) | 1–2 weeks each | 6 |

Phases 3 and 4 can run in parallel with phase 2 if a second person is available.

## 9. Risks and open decisions

- **Portfolio or product?** The README includes a résumé blurb. If this is a portfolio piece, phases 0–4 give the best return, and connectors can be shown as one polished integration (Confluence/Jira) with the rest “coming soon”. If it is a real product, phase 5 is mandatory before any connector.
- **Light default vs dark default.** I recommend light default with System detection. This is the single biggest visual change and easy to reverse because everything runs through tokens.
- **Hosting.** Render’s free tier sleeps and has cold starts, which will hurt MCP and connector sync; plan for an always-on backend and a durable queue (the README notes the Kafka-disabled mode has no replay).
- **Cost and privacy of classification.** LLM classification at ingest adds a call per document; cache by content hash like embeddings, and make it optional per workspace.
- **Compliance.** Gmail and Slack data are sensitive. Add per-source delete, a retention setting and an audit log before onboarding anyone outside your own team.
- **Branch hygiene.** The repository is named “Edify-Backend” but holds the frontend. Consider renaming it to “Edify” and keeping `feat/ui_update` for UI only.
