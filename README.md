<div align="center">

<img src="Frontend/public/favicon.svg" alt="Edify logo" width="84" height="84" />

# EDIFY

### Enterprise AI Knowledge Platform

**Upload your company documents. Ask questions. Get grounded answers with citations — only from what you're allowed to see.**

<br />

[![Java 17](https://img.shields.io/badge/Java-17-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)](https://openjdk.org/)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.3-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![Redis](https://img.shields.io/badge/Redis-7.4-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)
[![Kafka](https://img.shields.io/badge/Apache_Kafka-3.9-231F20?style=flat-square&logo=apachekafka&logoColor=white)](https://kafka.apache.org/)
[![Vert.x](https://img.shields.io/badge/Eclipse_Vert.x-4.5-782A90?style=flat-square&logo=eclipsevertdotx&logoColor=white)](https://vertx.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Ollama](https://img.shields.io/badge/Ollama-local_AI-000000?style=flat-square&logo=ollama&logoColor=white)](https://ollama.com/)
[![CI](https://img.shields.io/github/actions/workflow/status/shivammiyyy/Edify-Backend/ci.yml?branch=main&style=flat-square&label=CI&logo=githubactions&logoColor=white)](https://github.com/shivammiyyy/Edify-Backend/actions/workflows/ci.yml)

<br />

[Problem](#-problem-statement) ·
[Solution](#-solution) ·
[Architecture](#-architecture) ·
[Quick Start](#-quick-start) ·
[Features](#-features) ·
[API](#api-documentation) ·
[Deploy](#cloud-deployment)

<br />

<img src="docs/images/workspace-search.png" alt="Edify AI assistant answering a question with source citations" width="92%" />

</div>

<br />

> [!NOTE]
> Original documents are stored in AWS S3. Configure `EDIFY_S3_ACCESS_KEY_ID`, `EDIFY_S3_SECRET_ACCESS_KEY`, `EDIFY_S3_BUCKET`, and `EDIFY_S3_REGION`.

---

## 🎯 Problem Statement

Organizations accumulate policies, runbooks, product specs, and other critical knowledge across countless files and folders. Getting a reliable answer today means:

- 🔍 **Hunting** for the right document among many.
- 🔐 **Wondering** whether you're even allowed to see it — and whether the people searching are.
- 🧩 **Stitching together** relevant passages by hand.
- 🤖 **Distrusting** generic chatbots that hallucinate answers and never tell you where they came from.

## 💡 Solution

**Edify** is a secure, role-aware knowledge workspace powered by retrieval-augmented generation (RAG).

| | What Edify does |
|---|---|
| 📁 **Organize** | Drive-style nested folders, versioned PDF / TXT / Markdown / DOCX documents |
| 🛡️ **Protect** | Four-level RBAC plus folder-level gating, enforced in the API **and** inside SQL retrieval queries |
| ⚡ **Ingest** | Asynchronous Kafka → Vert.x pipeline: extract, chunk, embed, index — with live progress |
| 🔎 **Retrieve** | Hybrid search (pgvector semantic + PostgreSQL full-text) with weighted reranking |
| 💬 **Answer** | Streaming (SSE) answers grounded in your documents, always with source citations |
| 🔌 **Flex** | Groq free-tier chat with Gemini embeddings, plus optional Ollama/OpenAI-compatible providers |

## 🧩 Architecture

```mermaid
flowchart LR
    User(["👤 User"]) --> UI["⚛️ React + TypeScript UI"]
    UI -->|"HTTPS · session cookie · CSRF"| API["🍃 Spring Boot API + SSE"]

    API --> Auth["🔐 Google OAuth2/OIDC<br/>+ role checks"]
    API --> Docs["📄 Document & folder services"]
    API --> RAG["🧠 RAG & conversation services"]
    API --> Redis[("⚡ Redis<br/>embedding cache · rate limits")]

    Docs --> Store[("🗄️ AWS S3<br/>original files")]
    Docs -->|"uploaded event"| Kafka{{"📨 Kafka"}}
    Kafka --> Worker["⚙️ Vert.x worker<br/>(same JVM)"]
    Worker --> Parse["Extract → Chunk → Embed"]
    Parse --> DB[("🐘 PostgreSQL + pgvector")]
    Parse --> AI["🤖 Groq chat + Gemini embeddings"]

    RAG --> Search["Authorized hybrid retrieval<br/>+ weighted reranking"]
    Search --> DB
    RAG --> AI
    RAG -->|"tokens · sources · status"| UI
```

<details>
<summary><b>How the pieces fit together</b></summary>

<br />

- **Spring Boot** owns HTTP, sessions, CSRF, authorization, and SSE streaming.
- **Vert.x** runs inside the same JVM and processes ingestion off the request thread.
- **Kafka** carries ingestion events in local Compose. Hosted deployments can set `KAFKA_ENABLED=false` and dispatch straight to the in-process worker (asynchronous, but no durable replay after a restart).
- **PostgreSQL + pgvector** store application data, chunks, and 1024-dimensional embeddings.
- **Redis** caches embeddings (by content SHA-256 + model) and enforces per-user rate limits — it is never a source of truth.
- **AWS S3** holds the original document versions.

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full write-up.

</details>

## 🚀 Quick Start

### Prerequisites

| Requirement | Needed for | Notes |
|---|---|---|
| 🐳 **Docker Desktop** (Compose v2) | Docker option and local Kafka | PostgreSQL, Redis, S3, Groq, and Gemini are external |
| ☕ **Java 17** + **Maven** | Option B | Native backend |
| 🟢 **Node.js** + **npm** | Option B | Native frontend |
| 🔑 **Google OAuth 2.0 Web client** | Both options | See [Google OAuth setup](#google-oauth-setup) |
| 🔑 **Groq API key + Google AI Studio API key** | Both options | Groq handles chat; Gemini handles embeddings |

> [!TIP]
> Set Google OAuth redirect URIs for the backend address used by your run mode:
> - Docker: `http://localhost:8080/login/oauth2/code/google`
> - Native development: `http://localhost:8081/login/oauth2/code/google`
> Add `http://localhost:8080` as the local JavaScript origin.

### Option A — Everything in Docker

Runs the bundled UI/API and Kafka in Docker. PostgreSQL/pgvector, Redis, S3, and AI endpoints are external.

```powershell
# 1. Copy the example and set credentials/endpoints for PostgreSQL, Redis, S3,
#    Google OAuth, Groq chat, and Gemini embeddings.
Copy-Item .env.example .env

# 2. Build and start the bundled frontend/backend app and local Kafka broker
docker compose -f docker-compose.prod.yml up --build --remove-orphans -d
```

Open **http://localhost:8080** and sign in with Google. The compose stack includes
Kafka; PostgreSQL/pgvector, Redis, AWS S3, and AI provider APIs are external.

<details>
<summary><b>Useful Compose commands</b></summary>

<br />

```powershell
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f backend
docker compose -f docker-compose.prod.yml down        # -v removes only local Kafka data
```

</details>

### Option B — Native hot-reload development

Kafka runs in Docker; PostgreSQL/pgvector, Redis, and S3 are external. The backend and
frontend run natively for fast feedback. Spring reads the root `.env` file when launched
from the repository root.

```powershell
# Infrastructure: Kafka only (DB, cache, and object storage are external)
docker compose -f docker-compose.dev.yml up -d

# Configure .env first (see .env.example).
# Terminal 1 — backend on :8081
mvn -f backend/pom.xml spring-boot:run

# Terminal 2 — frontend on :8080 with hot reload
cd Frontend
npm ci
npm run dev
```

| Service | URL |
|---|---|
| Frontend (Vite) | http://localhost:8080 |
| Backend API | http://localhost:8081 |
| Swagger UI | http://localhost:8081/swagger-ui/index.html |
| Kafka (host) | `localhost:29092` |

Vite proxies `/api`, `/oauth2`, `/login`, and `/logout` to `http://localhost:8081`.
Set `VITE_BACKEND_URL` if the native backend uses a different address.

Stop Kafka with `docker compose -f docker-compose.dev.yml down` (add `-v` to delete its local data).

---

## 📑 Table of contents

- [Problem Statement](#-problem-statement)
- [Solution](#-solution)
- [Architecture](#-architecture)
- [Quick Start](#-quick-start)
- [Features](#-features)
- [Screenshots](#screenshots)
- [Technology stack](#technology-stack)
- [RAG pipeline](#rag-pipeline)
- [Event-driven ingestion](#event-driven-ingestion)
- [Security](#security)
- [Roles and permissions](#roles-and-permissions)
- [Project layout](#project-layout)
- [Google OAuth setup](#google-oauth-setup)
- [Configuration reference](#configuration-reference)
- [API documentation](#api-documentation)
- [Testing](#testing)
- [Cloud deployment](#cloud-deployment)
- [Health and metrics](#health-and-metrics)
- [CI/CD](#cicd)
- [Known limitations and future improvements](#known-limitations-and-future-improvements)

## ✨ Features

- **Stateful session auth** with Google OAuth2/OIDC login (`JSESSIONID` cookie, CSRF
  enabled) — no JWTs, no stateless API tokens.
- **Four roles**, enforced both at the HTTP route layer and in SQL: `READ < WRITE <
  CUSTODIAN < ADMIN`. A configured bootstrap admin email is provisioned as `ADMIN` on
  first login; everyone else starts as `READ` until promoted.
- **Drive-style document organization** — nested folders, breadcrumbs, per-folder
  minimum-role gating, move documents/folders between locations.
- **Versioned document storage** — PDF, TXT, Markdown, and DOCX originals live in AWS S3;
  PostgreSQL stores version metadata, SHA-256 hashes, active-version pointers, and indexed
  chunks. Duplicate uploads in the same user's folder are skipped.
- **Consistent resource authorization** — `AuthorizationService` applies document and
  ancestor-folder permissions to browsing, retrieval, and document/folder writes; vector
  search excludes inaccessible folders before chunks can enter RAG context.
- **Traceable API failures** — consistent JSON error responses and validated
  `X-Correlation-ID` values propagated into Vert.x ingestion work and log MDC.
- **Vert.x-powered ingestion pipeline** — chunking, embedding (Gemini `gemini-embedding-001` by default),
  and pgvector persistence run off the main HTTP thread via Kafka and a Vert.x worker;
  document processing jobs persist stage, completion, and failure state.
- **Role-filtered RAG search** — queries are classified for in-scope/out-of-scope intent,
  matched against role- and folder-aware pgvector and PostgreSQL full-text results, then
  reranked with 0.7 vector / 0.3 keyword score weights. Optional department, document
  type, tags, and owner filters apply before retrieval. Answers include source citations,
  and retrieved excerpts are treated as untrusted evidence by the LLM.
- **Groq + Gemini integration** — Groq serves chat while Gemini embeds documents and
  queries using retrieval task types and 1024 dimensions to match the pgvector column.
  The RAG prompt is kept within the configured model context window. Re-ingest documents
  after changing embedding models because vectors from different models are not
  comparable. Optional Ollama and OpenAI-compatible providers remain available.
- **Persisted AI conversations** — per-user conversation/message history, short recent
  context for follow-up questions, progressively rendered Markdown answers and source
  cards, retry for interrupted responses, and token/source/status/completion/error SSE events.
- **Selective Redis use** — embeddings are cached by content SHA-256 and model ID, while
  atomic per-user minute limits protect document uploads and conversation messages.
- **Application observability** — Spring Boot Actuator provides safe health/probe endpoints
  and admin-only metrics; Micrometer records RAG, retrieval, embedding, LLM, ingestion, and
  Kafka publish failure measurements.
- **Integration coverage** — Testcontainers exercises pgvector, Redis, and Kafka together;
  focused unit tests cover authorization, ingestion failures, conversation retry rules,
  reranking, and RAG citation/prompt behavior.
- **Responsive workspace UI** — dashboard overview, searchable/sortable knowledge explorer,
  drag-and-drop supported-file uploads with ingestion-stage progress for uploads and text
  changes, version history, collapsible navigation, and light/dark/system appearance settings.
- **Local Compose infrastructure** for PostgreSQL/pgvector, Redis, and single-node
  Kafka, plus a GitHub Actions pipeline that builds/tests/packages on every push.

## Screenshots

Representative UI captures currently checked into the repository:

| AI assistant with citations | Knowledge explorer |
|---|---|
| ![RAG workspace](docs/images/workspace-search.png) | ![Documents page](docs/images/documents-drive.png) |

| Role and access management |
|---|
| ![Access management](docs/images/access-management.png) |

## Technology stack

| Area | Technologies |
|---|---|
| Backend | Java 17, Spring Boot, Spring Security, OAuth2/OIDC, Spring MVC, Vert.x |
| Data and infrastructure | PostgreSQL, pgvector, Redis, Kafka, AWS S3 |
| AI | Groq chat, Gemini embeddings, optional Ollama/OpenAI-compatible providers, hybrid RAG, SSE |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Lucide |
| Delivery | Docker Compose, GitHub Actions, GHCR, Vercel/Render deployment configuration |
| Quality | JUnit, Spring Boot Test, Testcontainers, Actuator, Micrometer |

## RAG pipeline

```mermaid
flowchart LR
    Q["User question"] --> I["Intent and scope classification"]
    I --> E["Query embedding"]
    E --> H["Hybrid search: pgvector + PostgreSQL full-text, with role/folder/metadata SQL filters"]
    H --> R["Weighted reranking (0.7 vector / 0.3 keyword)"]
    R --> C["Untrusted context + citation labels"]
    C --> L["LLM provider"]
    L --> S["Answer + source citations"]
    S -->|SSE tokens, sources, status| UI["Assistant UI"]
```

Retrieval applies role/folder authorization and optional department, document-type, tag,
and owner filters inside the SQL searches, before retrieved text can reach the LLM. Source
locations are not currently extracted, so page and section citations may be empty.

## Event-driven ingestion

For local development, document metadata, version records, and the original object are
saved before an `edify.document.uploaded` Kafka event is published. A Kafka listener
dispatches work to a Vert.x verticle; `executeBlocking` runs parsing, chunking, embedding,
and indexing away from the Vert.x event loop. Ingestion stage, completion, and failure
are persisted as job state. In the hosted profile, Kafka may be disabled and dispatch
goes directly to the same worker; this fallback does not provide durable replay.

## Security

Google OAuth2/OIDC establishes a stateful HTTP session. Spring Security retains CSRF
protection, and role checks are combined with document and ancestor-folder authorization.
The same access constraints apply during browsing, download, and RAG retrieval. New users
start with `READ`; role elevation follows the documented custodian/admin rules.

This repository currently uses a single shared knowledge corpus and is **not tenant
isolated**. Do not operate it as a multi-tenant service without adding tenant-scoped
identity, storage, database constraints, and retrieval filters.

## Roles and permissions

| Role | Can read search results & browse documents | Can upload / update / delete documents & folders | Can grant `WRITE` | Can grant `CUSTODIAN`/`ADMIN` |
|---|:---:|:---:|:---:|:---:|
| `READ` | ✅ | ❌ | ❌ | ❌ |
| `WRITE` | ✅ | ✅ | ❌ | ❌ |
| `CUSTODIAN` | ✅ | ✅ | ✅ | ❌ |
| `ADMIN` | ✅ | ✅ | ✅ | ✅ |

- The configured system admin (`app.security.admin-email`) is seeded in the DB and
  re-asserted as `ADMIN` + `systemAdmin=true` on every login — it cannot be demoted
  through the API.
- Every other new Google sign-in starts at `READ`. An `ADMIN` or `CUSTODIAN` must
  promote them via `PUT /api/admin/users/{id}/role`.

## Project layout

```
backend/src/main/java/com/example/ragingestor/
  config/       Security, CORS, OpenAPI, Vert.x, and SSE configuration
  domain/       JPA entities and PostgreSQL/pgvector repositories
  ingestion/    Document lifecycle, object storage, Kafka and Vert.x processing
  observability/ Micrometer timers and counters
  rag/          Retrieval, reranking, provider abstractions, conversations, SSE
  security/     OAuth2/OIDC principals, authorization, roles, API error handling

Frontend/                    React + TypeScript + Vite workspace
backend/                     Spring Boot + Vert.x Maven project, resources,
                             migrations, tests, and backend Dockerfile
docker-compose.yml           Separate UI/API containers and Kafka
docker-compose.dev.yml       Native hot-reload with local Kafka
docker-compose.prod.yml      Bundled UI/API and Kafka
Dockerfile                   Bundled frontend/backend image
backend/Dockerfile           Backend-only image (Render)
Frontend/Dockerfile          Nginx-served SPA image
netlify.toml                 Netlify frontend build and SPA fallback
render.yaml                  Render backend service definition
vercel.json                  Optional Vercel multi-service configuration
.github/workflows/           CI, manual production deploy, and GHCR publishing
```

## Google OAuth setup

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create
   an OAuth 2.0 Client ID of type **Web application**.
2. Authorized JavaScript origins: `http://localhost:8080` for local development and
   `https://edifyenterprise.netlify.app` for the deployed frontend. Origins contain no
   path or trailing slash.
3. Authorized redirect URIs point to the **backend**, not the frontend:
   - Docker: `http://localhost:8080/login/oauth2/code/google`
   - Native development: `http://localhost:8081/login/oauth2/code/google`
   - Production: `https://edify-backend-rwhs.onrender.com/login/oauth2/code/google`
   Each URI must match the backend hostname and path exactly.
4. If your OAuth consent screen is in "Testing" mode, add your Google account as a test
   user or it will be rejected at the consent screen.
5. Put the generated Client ID/Secret into `.env` as `GOOGLE_CLIENT_ID` /
   `GOOGLE_CLIENT_SECRET`. Never commit them — if a secret was ever pasted into a
   tracked file or shared in chat, rotate it in Cloud Console immediately.
6. Confirm `GOOGLE_CLIENT_ID` in the Render service is the same OAuth web client where
   the production redirect URI was registered.

## Configuration reference

Local development settings and defaults are in `backend/src/main/resources/application.yml`.
Production runs with `SPRING_PROFILES_ACTIVE=prod`, whose required values must be set in
the hosting provider's environment settings. Never commit `.env` or paste secret values
into documentation.

| Variable | Purpose | Default |
|---|---|---|
| `POSTGRES_URL` / `POSTGRES_USERNAME` / `POSTGRES_PASSWORD` | External PostgreSQL connection; Flyway applies schema migrations at startup. PostgreSQL must support pgvector. | Required |
| `GOOGLE_CLIENT_ID` / `_SECRET` | OAuth2 client | — |
| `APP_ADMIN_EMAIL` | The one hardcoded admin | `admin@example.com` |
| `FRONTEND_ORIGIN` | Exact CORS-allowed SPA origin (CORS applies to `/api/**`) | `http://localhost:8080` |
| `OAUTH_SUCCESS_URL` | Redirect target after login | `/` |
| `LLM_PROVIDER` / `EMBEDDINGS_PROVIDER` | Select providers independently: `groq`, `gemini`, `ollama`, or OpenAI-compatible `cloud` | `groq` / `gemini` |
| `GROQ_API_KEY` | Groq API key for chat (`API_KEY` is accepted as a legacy Groq-key fallback) | Required |
| `GROQ_API_BASE_URL` | Groq OpenAI-compatible chat-completions endpoint | `https://api.groq.com/openai/v1/chat/completions` |
| `GROQ_LLM_MODEL` | Groq model | `openai/gpt-oss-120b` |
| `LLM_CONTEXT_WINDOW_TOKENS` | Configured model context window; RAG trims history and lower-ranked chunks to fit | `131072` |
| `LLM_MAX_OUTPUT_TOKENS` / `LLM_CONTEXT_SAFETY_TOKENS` | Completion limit and context headroom reserved from the input budget | `4096` / `1024` |
| `GEMINI_API_KEY` | Google AI Studio key for document and query embeddings | Required |
| `GEMINI_LLM_MODEL` | Optional Gemini generation model when `LLM_PROVIDER=gemini` | `gemini-2.5-flash` |
| `GEMINI_EMBEDDINGS_MODEL` | Gemini embedding model | `gemini-embedding-001` |
| `GEMINI_API_BASE_URL` | Gemini API base URL | `https://generativelanguage.googleapis.com` |
| `EMBEDDINGS_DIMENSION` | Gemini embedding output size; must match pgvector's `vector(1024)` column | `1024` |
| `LLM_URL` / `LLM_MODEL` / `LLM_API_KEY` | Optional endpoint/model/key overrides for Ollama or OpenAI-compatible `cloud` | Provider-specific |
| `EMBEDDINGS_URL` / `EMBEDDINGS_MODEL` / `EMBEDDINGS_API_KEY` | Optional embedding endpoint and model for Ollama or OpenAI-compatible `cloud` provider | Provider-specific |
| `LLM_TIMEOUT` / `EMBEDDINGS_TIMEOUT` | Provider request timeouts | `PT90S` / `PT60S` |
| `EDIFY_S3_ACCESS_KEY_ID` / `EDIFY_S3_SECRET_ACCESS_KEY` | AWS IAM access key ID and secret access key with access to the document bucket | — |
| `EDIFY_S3_BUCKET` / `EDIFY_S3_REGION` | Existing S3 bucket name and its AWS region | `edify-documents` / `us-east-1` |
| `KAFKA_BOOTSTRAP_SERVERS` | Kafka broker address | `localhost:29092` |
| `UPSTASH_REDIS_URI` | Upstash Redis connection URI; use the `rediss://` URI from the Upstash console. `REDIS_URL` remains supported as a fallback. | Required |
| `EMBEDDING_CACHE_TTL` | Redis embedding-cache lifetime | `PT168H` |
| `DOCUMENTS_PER_MINUTE` / `MESSAGES_PER_MINUTE` | Per-user limits for document changes and AI messages | `10` / `20` |

## API documentation

Start the application and sign in through Google OAuth. Open
`/swagger-ui/index.html` on the backend origin for the interactive API reference;
`/v3/api-docs` returns the OpenAPI JSON. The documentation covers authentication,
documents, folders, RAG search, conversations, ingestion jobs, and role management.
Swagger uses the existing browser session cookie. For state-changing calls, retrieve the
CSRF token from `GET /api/csrf`, then use the **Authorize** dialog to set `X-CSRF-TOKEN`.
Endpoints remain protected by the same role and resource authorization as the UI.

### API examples (curl)

After signing in through the browser, copy the `JSESSIONID` cookie value from browser
dev tools, then:

```powershell
$env:JSESSIONID = "paste-your-session-cookie"
$csrf = (curl.exe -s -H "Cookie: JSESSIONID=$env:JSESSIONID" http://localhost:8080/api/csrf | ConvertFrom-Json).token

# Create a folder
curl.exe -X POST http://localhost:8080/api/folders `
  -H "Cookie: JSESSIONID=$env:JSESSIONID" -H "X-CSRF-TOKEN: $csrf" -H "Content-Type: application/json" `
  --data-raw '{"name":"Engineering","parentId":null,"minRoleRequired":"READ"}'

# Queue a document for ingestion (swap folderId with the id returned above)
$queued = curl.exe -s -X POST http://localhost:8080/api/documents `
  -H "Cookie: JSESSIONID=$env:JSESSIONID" -H "X-CSRF-TOKEN: $csrf" -H "Content-Type: application/json" `
  --data-raw '{"filename":"handbook.txt","content":"The handbook content goes here.","minRoleRequired":"READ","folderId":"<folder-id>"}'

# Check the persisted asynchronous job state
$jobId = ($queued | ConvertFrom-Json).jobId
curl.exe -s -H "Cookie: JSESSIONID=$env:JSESSIONID" "http://localhost:8080/api/ingestion-jobs/$jobId"

# Browse a folder's contents (folders + documents + breadcrumbs)
curl.exe -s -H "Cookie: JSESSIONID=$env:JSESSIONID" "http://localhost:8080/api/folders/contents?folderId=<folder-id>"

# Create a conversation for streaming messages
$conversation = curl.exe -s -X POST http://localhost:8080/api/conversations `
  -H "Cookie: JSESSIONID=$env:JSESSIONID" -H "X-CSRF-TOKEN: $csrf"
$conversationId = ($conversation | ConvertFrom-Json).id

# Promote a user to WRITE (CUSTODIAN or ADMIN can do this)
curl.exe -X PUT http://localhost:8080/api/admin/users/<user-id>/role `
  -H "Cookie: JSESSIONID=$env:JSESSIONID" -H "X-CSRF-TOKEN: $csrf" -H "Content-Type: application/json" `
  --data-raw '{"role":"WRITE"}'
```

Stream a response with `POST /api/conversations/{id}/messages`:

```powershell
curl.exe -N -X POST "http://localhost:8080/api/conversations/$conversationId/messages" `
  -H "Cookie: JSESSIONID=$env:JSESSIONID" -H "X-CSRF-TOKEN: $csrf" -H "Content-Type: application/json" `
  --data-raw '{"question":"What does the handbook say?","department":"Engineering","tags":["on-call"]}'
```

Use `GET /api/conversations` to list the signed-in user's conversations and
`GET /api/conversations/{id}` to retrieve a conversation with its messages and citations.
SSE event names are `status`, `source`, `token`, `completion`, and `error`; the React UI
consumes the stream and renders answer text as tokens arrive. Both this endpoint and
`POST /api/query` return citations and apply optional department, document-type, tags,
owner, and category filters alongside document-role and ancestor-folder authorization.
`GET /api/categories` lists the seeded taxonomy and visible document counts;
`GET /api/categories/review` lists low-confidence automatic labels, and
`PUT /api/categories/documents/{id}` confirms or changes a document's primary category.
Ingestion runs a rule-based classifier after text extraction and uses the configured LLM
for ambiguous labels, records confidence and classification source, and preserves manual
assignments. Query text can softly boost a
matching category; only an explicit `categoryId` filter removes other categories.
Knowledge and Overview surface category counts and low-confidence items for review.

New document submissions return `202 Accepted` with `documentId`, `jobId`, and
`PROCESSING`; fetch `GET /api/ingestion-jobs/{jobId}` for persisted progress/failure state.
For binary uploads, use `POST /api/documents/upload` as multipart form data (`file`,
optional `minRoleRequired`, optional `folderId`). Supported formats are PDF, TXT,
Markdown, and DOCX; uploads are limited to 10 MiB by default. The original file is stored
in AWS S3 while extracted text is chunked for retrieval. Use
`GET /api/documents/{id}/versions` for version history and
`GET /api/documents/{id}/download` to fetch the active original. Replace a stored file using `PUT /api/documents/{id}/upload` with a multipart `file`;
text updates through `PUT /api/documents/{id}` are also queued asynchronously.

Other document/folder routes: `PUT /api/documents/{id}` (replace text content, re-chunk),
`PUT /api/documents/{id}/move` (`{"folderId": "..."}`), `DELETE /api/documents/{id}`,
`PUT /api/folders/{id}` (rename/re-role), `PUT /api/folders/{id}/move`,
`DELETE /api/folders/{id}` (only when empty).

## Testing

Run the backend unit and Testcontainers integration tests:

```powershell
mvn -f backend/pom.xml verify
```

The infrastructure integration test uses disposable PostgreSQL/pgvector, Redis, and
Kafka containers; Docker must be available. Frontend validation:

```powershell
cd Frontend
npm ci
npm run lint
npm run build
```

## CI/CD

- **CI** (`.github/workflows/ci.yml`) runs on every push and on pull requests targeting
  `main`. It verifies the Maven backend, lints/builds the frontend, runs a non-blocking
  Trivy filesystem scan, and builds three Docker images without publishing them.
- **Production CD** (`.github/workflows/deploy-production.yml`) is manual-only. Run
  **Actions → Deploy production → Run workflow** on `main` when ready to release. After
  re-running backend tests and frontend lint/build, it triggers Netlify and Render deploy
  hooks. Configure GitHub Actions secrets `NETLIFY_DEPLOY_HOOK_URL` and
  `RENDER_DEPLOY_HOOK_URL`. Disable each provider's automatic production deployment from
  Git if GitHub Actions should be the only production deploy trigger.
- **GHCR publishing** (`.github/workflows/docker-publish.yml`) publishes backend and
  frontend container images on pushes to `main`, version tags, and manual dispatch.
  This publishes images only; it does not deploy the Netlify frontend or Render backend.

## Cloud deployment

### Current deployment: Netlify frontend + Render backend

The current frontend is served from
[`https://edifyenterprise.netlify.app`](https://edifyenterprise.netlify.app), and the
backend is hosted at
[`https://edify-backend-rwhs.onrender.com`](https://edify-backend-rwhs.onrender.com).
Netlify builds the Vite app from `Frontend/` using `netlify.toml`; Render builds the
Spring application from `backend/` using `render.yaml` and `backend/Dockerfile`.

Configure these values in the providers:

| Provider | Variable | Value |
|---|---|---|
| Netlify | `VITE_API_BASE_URL` | `https://edify-backend-rwhs.onrender.com` |
| Render | `SPRING_PROFILES_ACTIVE` | `prod` |
| Render | `FRONTEND_ORIGIN` | `https://edifyenterprise.netlify.app` |
| Render | `OAUTH_SUCCESS_URL` | `https://edifyenterprise.netlify.app/` |
| Render | `POSTGRES_URL`, `POSTGRES_USERNAME`, `POSTGRES_PASSWORD` | PostgreSQL/pgvector connection values |
| Render | `UPSTASH_REDIS_URI` | Redis TLS URL (`rediss://...`) |
| Render | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth web client credentials |
| Render | `APP_ADMIN_EMAIL` | Email address of the bootstrap administrator |
| Render | `EDIFY_S3_ACCESS_KEY_ID`, `EDIFY_S3_SECRET_ACCESS_KEY` | IAM credentials restricted to the document bucket |
| Render | `EDIFY_S3_BUCKET`, `EDIFY_S3_REGION` | Existing S3 bucket and region |
| Render | `GROQ_API_KEY` | Groq chat key |
| Render | `GEMINI_API_KEY` | Google AI Studio embedding key |

The remaining production AI provider/model defaults are declared in `render.yaml`.
`PORT` is supplied by Render; Spring binds to `0.0.0.0`. Render's health check uses
`/actuator/health`. Add the frontend origin and backend callback URI to the Google OAuth
client's authorized origins/redirect URIs as listed in [Google OAuth setup](#google-oauth-setup).

For GitHub Actions-controlled releases, create deploy hooks in Netlify and Render and
save them as GitHub repository secrets. Run the manual production workflow only when
you intend to deploy. `VITE_API_BASE_URL` is a frontend build-time setting, so redeploy
the frontend after changing it.

### Optional Vercel multi-service configuration

`vercel.json` remains in the repository as an alternative multi-service configuration.
It routes selected backend paths to Spring and the remaining paths to Vite. It is not the
current live deployment path. If switching to Vercel, configure Vercel service environment
variables, verify Container runtime availability and routing, and update Google OAuth
origins/redirect URIs, CORS, and the frontend API base URL to match the new public domains.

Production sessions use secure, HTTP-only cookies; CORS is restricted to the configured
frontend origin. `KAFKA_ENABLED=false` in `prod` avoids requiring hosted Kafka: uploads
are handed asynchronously to the in-process Vert.x worker, but do not have durable replay
after a backend restart. Local Compose continues to use Kafka. Sessions are held in memory;
shared session storage is needed for reliable continuity across multiple backend instances
or restarts. The app does not yet implement tenant isolation.

## Health and metrics

`GET /` and `GET /health` return the service identity:

```json
{"service":"Edify Backend","status":"UP","version":"0.1.0"}
```

`GET /actuator/health` and Spring's liveness/readiness probes report application health.
The `info` and `metrics` endpoints require an authenticated `ADMIN` session; no metric
endpoint exposes prompt text, document contents, user IDs, or other request-level labels.
Run `mvn -f backend/pom.xml verify` to execute unit tests and the Testcontainers integration test for
PostgreSQL/pgvector, Redis, and Kafka. The integration test is skipped automatically if
Docker is unavailable.

## Known limitations and future improvements

- **Document parsing and chunking** — PDF/DOCX text is extracted without OCR or retained
  page/section offsets; chunking uses a fixed word-count strategy.
- **Drive parity** — no shared starred/recent views, bulk actions, or trash/restore UI.
- **Authorization model** — document and folder permissions use a minimum role threshold,
  not per-user or per-group ACL grants.
- **Tenant boundary** — the current product uses one shared knowledge corpus and does not
  implement tenant isolation; do not deploy it as a multi-tenant service without adding
  tenant-scoped identities, persistence constraints, and retrieval filters.
- **Conversation memory** — only a short recent-message window is sent with a query; there
  is no summarization or long-term memory.
- **Cloud deployment** — Compose runs the application and Kafka; PostgreSQL/pgvector,
  Redis, object storage, and Gemini are external services.
- **Activity feed** — the dashboard shows recent document additions, not a complete
  audit trail for searches, downloads, deletes, and role changes.
- **Screenshots** — checked-in captures cover the assistant, knowledge explorer, and
  access management; refreshed dashboard, document details, upload, and settings captures
  still need to be taken from a configured demo workspace.
- **Observability and migrations** — core Micrometer metrics and Actuator health probes
  exist, and Flyway applies versioned PostgreSQL migrations at startup. Existing non-empty
  databases are baselined at version 0 before the initial migration; later schema changes
  must be added as new migration files. PostgreSQL Testcontainers tests verify fresh
  migration, existing-schema baselining, pgvector retrieval, and category filtering.
