# RAG Ingestor Architecture

## Overview

The application combines a React/TypeScript frontend with a single Spring Boot
service and an embedded Vert.x event bus. In the production Docker image, Spring
Boot serves the built frontend and is the only external HTTP entry point; it owns
authentication, authorization, and request validation. In frontend development,
Vite serves the UI on port 5173 and calls Spring Boot on port 8080 using
credentialed CORS. Vert.x handles the document-ingestion handoff inside the same
JVM; it is not a separate public server.

```text
Browser / API client
       |
       | HTTPS in production; JSESSIONID + CSRF token
       v
Spring Boot :8080
  |-- Spring Security: OAuth2/OIDC login, HTTP session, role checks
  |-- POST /api/documents --> persist document/version/job + original in AWS S3
  |                            |
  |                            `--> Kafka: edify.document.uploaded
  |                                      |
  |                                      `--> listener --> Vert.x worker
  |                                             |-- parse / chunk / embed
  |                                             |-- persist stage and job status
  |                                             `-- index chunks/vectors in PostgreSQL
  |                                      Kafka: processed / failed events
  |
  |-- /api/query --> authorization-aware hybrid RAG --> LLM provider --> citations
  |-- /api/conversations --> PostgreSQL history + token/source SSE stream
  `-- Redis --> embedding cache + per-user rate limits
        |
        +-- PostgreSQL + pgvector :5432
        +-- External AWS S3 bucket
        +-- Kafka asynchronous ingestion
        `-- Ollama locally or configured cloud AI providers
```

## Runtime and deployment

Compose files run the app and Kafka. PostgreSQL/pgvector, Upstash Redis, AWS S3, and
Google Gemini API are external services. Ollama/OpenAI-compatible providers remain
available when explicitly selected in configuration:

| File | Purpose | Services |
| --- | --- | --- |
| `docker-compose.yml` | Local app stack | `frontend` (Nginx), `backend` (non-root Spring Boot), and Kafka |
| `docker-compose.dev.yml` | Native hot reload | Kafka; backend/frontend run natively |
| `docker-compose.prod.yml` | Production-like bundled app | `app` (non-root Spring Boot + bundled frontend) and Kafka |

The default `docker compose up --build -d` uses separate frontend/backend containers.
Nginx proxies API, OAuth, and streaming requests to Spring Boot on the same browser
origin. The application uses the configured Gemini API by default; no local model
container or model download is required.

`docker-compose.prod.yml` runs:

| Service | Purpose | Persistence / connection |
| --- | --- | --- |
| `app` | Spring Boot API and embedded Vert.x | Port `8080`; connects to Compose services and configured local/cloud AI provider |
| `kafka` | Single-node KRaft broker for asynchronous document events | Internal `9092`; host `29092`; `kafka_data` volume |

The application connects to external PostgreSQL/pgvector, Upstash Redis, and AWS S3 using the
`POSTGRES_*`, `UPSTASH_REDIS_URI`, and `AWS_*` environment variables. Production-like Compose also
requires configured chat and embeddings endpoints/models; it does not provision AI models.

The Spring Boot Maven project (including source, resources, migrations, tests, and
backend-only Dockerfiles) lives in `backend/`. `Dockerfile` builds the frontend into
the Spring Boot image for the bundled app option.
`backend/Dockerfile.backend` builds a backend-only image, and `Frontend/Dockerfile` builds the
static SPA into Nginx for the default stack. Both backend images run as an unprivileged
UID and include a readiness-based health check.

Chat and embedding providers are configured independently. The default configuration uses
Groq's OpenAI-compatible endpoint with `openai/gpt-oss-120b` (131,072-token context) for
chat, and Gemini `gemini-embedding-001` for embeddings. Groq uses `GROQ_API_KEY`; Gemini
embeddings require a separate `GEMINI_API_KEY`. The RAG prompt budget reserves 4,096
completion tokens and 1,024 safety tokens, dropping oldest conversation history and
lowest-ranked retrieved chunks if needed. Gemini embeddings request `RETRIEVAL_DOCUMENT`
for chunks and `RETRIEVAL_QUERY` for searches, with 1024 output dimensions to match
`vector(1024)`. Set `LLM_PROVIDER=ollama` and/or `EMBEDDINGS_PROVIDER=ollama` for local
Ollama, or use `cloud` for an OpenAI-compatible endpoint.

RAG retrieval combines authorization-filtered pgvector cosine results and PostgreSQL
English full-text results. `WeightedHybridReranker` uses 0.7 vector and 0.3 normalized
keyword score weights. Optional department, document-type, tags, and owner filters apply
inside both retrieval queries. Responses include citations for the selected document
version and chunk, with an excerpt and score. Page and section are currently null because
the parsers do not retain source-location metadata.

Conversation records and messages are stored in PostgreSQL and scoped to the authenticated
user. The conversation endpoint streams status, citation, token, completion, and error SSE
events; the latest eight messages are supplied as untrusted context for simple follow-up
questions. Redis stores embeddings under a SHA-256 content key plus model identifier and
enforces atomic per-user minute limits for uploads and chat messages. Redis is not the
source of truth for application data.

Actuator exposes status-only health and liveness/readiness probes publicly; diagnostic
metrics are restricted to authenticated administrators. Micrometer records RAG,
retrieval, embedding, LLM, ingestion, and Kafka publish failure measurements without
request-content or user-identifier labels. Testcontainers integration coverage exercises
pgvector, Redis, and Kafka using disposable local containers.

The interactive OpenAPI reference is served at `/swagger-ui/index.html` and the JSON
specification at `/v3/api-docs`. Both require an authenticated session. State-changing
requests require the CSRF token from `/api/csrf`, as in the rest of the application.

The Docker entrypoint at `docker/initdb/00-pgvector.sql` enables pgvector when a
new database volume is first initialized. Flyway applies versioned migrations from
`backend/src/main/resources/db/migration`; Hibernate validates the resulting schema.
Database data persists in the named volume across normal container restarts.
Original files live in an existing AWS S3 bucket configured through `EDIFY_S3_ACCESS_KEY_ID`, `EDIFY_S3_SECRET_ACCESS_KEY`, `EDIFY_S3_BUCKET`, and `EDIFY_S3_REGION`. The IAM credentials need `s3:GetObject`, `s3:PutObject`, and `s3:DeleteObject` access to that bucket; the application does not create buckets.
PostgreSQL stores their content hashes, storage keys, version metadata, and chunk
references; extracted text is what gets chunked and embedded.

Configuration is supplied through environment variables (normally via a local,
untracked `.env` file; production uses the `prod` profile). When `KAFKA_ENABLED=false`,
the publisher dispatches ingestion directly to the embedded Vert.x worker instead; this
avoids requiring Kafka in a free hosted deployment but does not provide durable queue
replay after a process restart. Important settings include:

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth web client credentials |
| `APP_ADMIN_EMAIL` | Verified Google email assigned the protected system ADMIN role |
| `POSTGRES_URL`, `POSTGRES_USERNAME`, `POSTGRES_PASSWORD` | External PostgreSQL connection |
| `UPSTASH_REDIS_URI` | External Upstash Redis connection URI |
| `EDIFY_S3_ACCESS_KEY_ID`, `EDIFY_S3_SECRET_ACCESS_KEY`, `EDIFY_S3_BUCKET`, `EDIFY_S3_REGION` | AWS S3 object storage credentials and bucket |
| `LLM_PROVIDER`, `EMBEDDINGS_PROVIDER` | Select Groq/Gemini independently; Ollama and OpenAI-compatible `cloud` are also available |
| `GROQ_API_KEY`, `GROQ_LLM_MODEL`, `GROQ_API_BASE_URL` | Groq chat API configuration |
| `LLM_CONTEXT_WINDOW_TOKENS`, `LLM_MAX_OUTPUT_TOKENS` | Groq model context (131072) and output limit (4096) |
| `GEMINI_API_KEY`, `GEMINI_EMBEDDINGS_MODEL` | Google Gemini embedding API key and model |
| `GEMINI_API_BASE_URL`, `EMBEDDINGS_DIMENSION` | Gemini API base URL and embedding size (must match pgvector) |
| `LLM_URL`, `LLM_API_KEY`, `EMBEDDINGS_URL`, `EMBEDDINGS_API_KEY` | Optional settings for Ollama or OpenAI-compatible provider modes |
| `UPSTASH_REDIS_URI` | Upstash Redis URI (`rediss://`); `REDIS_URL` remains supported as a fallback |
| `EDIFY_S3_ACCESS_KEY_ID`, `EDIFY_S3_SECRET_ACCESS_KEY` | IAM credentials scoped to the document bucket |
| `EDIFY_S3_BUCKET`, `EDIFY_S3_REGION` | Existing S3 bucket and its region |
| `EMBEDDING_CACHE_TTL` | Redis embedding cache lifetime |
| `DOCUMENTS_PER_MINUTE`, `MESSAGES_PER_MINUTE` | Per-user request limits for expensive operations |
| `KAFKA_ENABLED` | Use Kafka ingestion transport (`true` locally) or direct Vert.x dispatch (`false` for hosted fallback) |

The checked-in configuration contains development defaults. Replace placeholder
OAuth credentials before attempting a login, and do not commit real secrets.

## Authentication and authorization

Google OAuth2/OIDC authenticates a user. The application provisions or retrieves
the user's `app_user` row by email, and uses the database role—not provider roles—
for application permissions. Successful authentication is carried between requests
in a stateful HTTP session (`JSESSIONID`); this is not a JWT/stateless API.

The configured `APP_ADMIN_EMAIL` is promoted to `ADMIN` and marked
`system_admin` during startup seeding and login. The OAuth provider must confirm that
email as verified. Other new users receive `READ`.

| Role | Query documents | Ingest/update/delete documents | Assign roles |
| --- | --- | --- | --- |
| `READ` | Yes | No | No |
| `WRITE` | Yes | Yes | No |
| `CUSTODIAN` | Yes | Yes | Grant/revoke `WRITE` |
| `ADMIN` | Yes | Yes | Set any role, except changing the protected system admin |

The HTTP session cookie is automatically sent by browsers, so CSRF protection
remains enabled. Fetch `/api/csrf` in the session and send its token in the returned
header (`X-CSRF-TOKEN`) for POST, PUT, and DELETE requests.
The frontend handles the session lookup, Google sign-in redirect, CSRF token fetch,
and session logout through the shared `Frontend/src/api.ts` client. Vite development
uses `VITE_API_BASE_URL` (default `http://localhost:8080`) and the backend's
`FRONTEND_ORIGIN`; configure `OAUTH_SUCCESS_URL=http://localhost:5173/` when
running the backend for development.

## Document ingestion and folder organization

The controller at `/api/documents` accepts document create, update, delete, move,
and metadata lookup requests; `/api/folders` accepts folder create, rename, move,
delete, and contents-browsing requests. Only `WRITE`, `CUSTODIAN`, and `ADMIN` may
use the write routes; any authenticated role may browse (`GET`) both.

Folders (`Folder`/`FolderRepository`/`FolderService`) form a self-referencing tree
via `parent_id` (`null` = workspace root, like Google Drive's "My Drive"). Each
document optionally belongs to one folder (`document_meta.folder_id`). Folder
browsing (`FolderController#contents`) returns three things in one call: the
subfolders and documents directly inside the requested folder (filtered to what the
caller's role can see), and the breadcrumb chain from the root down to that folder,
which the frontend renders as clickable navigation. Folders carry their own
`min_role_required` so an entire subtree can be gated without tagging every file
inside it individually. Deleting a folder is blocked (409) while it still contains
subfolders or non-deleted documents, so content is never silently orphaned.

The document controller forwards create/update/delete commands to the Vert.x event
bus; the deployed `IngestionVerticle` executes the blocking persistence and model
calls on a worker thread. Moving a document or folder between folders is pure
metadata and bypasses the event bus entirely (no re-chunking/re-embedding needed).

For create/update, the ingestion service:

1. Saves document metadata and marks it as processing.
2. Splits text into overlapping, word-count-based chunks.
3. Requests one embedding per chunk from the configured embedding provider (Gemini by default).
4. Saves each chunk and its vector.
5. Marks the document `READY` when the operation succeeds.

Document updates replace the active chunks; old chunk records are soft-deleted and
their embeddings removed. Document deletion soft-deletes its active chunks and
marks the document `DELETED`.

## RAG query

`POST /api/query` is available to every authenticated role. The query flow is:

1. `QueryIntentClassifier` asks the chat model whether the question is in scope for
   the configured corpus description. Out-of-scope requests are declined before
   vector retrieval.
2. `VectorSearchService` embeds an in-scope query using the configured embedding provider.
3. `ChunkVectorRepository` performs pgvector cosine-distance search. SQL restricts
   results to non-deleted chunks in `READY` documents whose `min_role_required`
   does not exceed the caller's role.
4. `RagOrchestrator` sends the retrieved text and original question to the chat
   model, instructing it to answer only from that context. The response includes
   source chunk and document IDs.

## Storage model

- `app_user`: OAuth-linked application identity, role, admin marker, and login times.
- `folder`: name, parent folder (self-reference, nullable = root), minimum retrieval
  role, creator, and soft-delete flag.
- `document_meta`: filename, uploader, optional folder, minimum retrieval role, and
  ingestion status and primary category.
- `category` and `document_category`: seeded taxonomy, classification source and
  confidence, including manual assignments and low-confidence review.
- `document_chunk`: chunk content, order, minimum role, audit timestamps, and soft-delete flag.
- `chunk_embedding`: one pgvector embedding per chunk, indexed with HNSW.

The schema is managed by Flyway migrations; Hibernate uses `ddl-auto: validate` and
does not make schema changes. Add a new `V<n>__description.sql` migration for each
schema change rather than editing a migration that has already run.

## API entry points

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /oauth2/authorization/google` | Public | Begin Google sign-in |
| `GET /api/me` | Authenticated | Return current email and role |
| `GET /api/csrf` | Public | Obtain a CSRF token for the current session |
| `POST /api/documents` | `WRITE` and above | Create and ingest a document |
| `PUT /api/documents/{documentId}` | `WRITE` and above | Replace document content |
| `PUT /api/documents/{documentId}/move` | `WRITE` and above | Move a document to another folder |
| `DELETE /api/documents/{documentId}` | `WRITE` and above | Soft-delete a document |
| `GET /api/documents/{documentId}` | `WRITE` and above | Read document metadata |
| `GET /api/documents` | Authenticated | List documents visible to the caller's role |
| `GET /api/folders/contents` | Authenticated | List a folder's subfolders, documents, and breadcrumbs |
| `POST /api/folders` | `WRITE` and above | Create a folder |
| `PUT /api/folders/{folderId}` | `WRITE` and above | Rename a folder / change its minimum role |
| `PUT /api/folders/{folderId}/move` | `WRITE` and above | Move a folder under a new parent |
| `DELETE /api/folders/{folderId}` | `WRITE` and above | Delete an empty folder |
| `POST /api/query` | Authenticated | Ask a scoped RAG question |
| `GET /api/admin/users` | `CUSTODIAN` and `ADMIN` | List users |
| `PUT /api/admin/users/{userId}/role` | `CUSTODIAN` and `ADMIN` | Assign a role, with custodian restrictions |
| `POST /api/logout` | Authenticated | Invalidate the session |

## Current scope and limitations

- Chunking uses a fixed word-count window and overlap, not model tokenization.
- Ingestion and model calls are synchronous within the service transaction; larger
  deployments should decouple lengthy model calls from database transactions.
- Document/folder permissions use a single minimum-role threshold, not per-user or
  per-team ACLs.
- The RAG implementation uses a fixed top-K and one chat provider configuration.
- Flyway baselines an existing non-empty database at version 0, then applies
  `V1__initial_schema.sql` idempotently. New schema changes must use a later
  migration; do not edit an applied migration.

## CI/CD

`.github/workflows/ci.yml` runs on every push/PR to `main`: `mvn verify` (backend),
`npm run lint && npm run build` (frontend), and a Docker image build as a smoke test
for the Dockerfile. `.github/workflows/docker-publish.yml` builds and pushes the
production image to GitHub Container Registry on `vX.Y.Z` tags or manual dispatch.
