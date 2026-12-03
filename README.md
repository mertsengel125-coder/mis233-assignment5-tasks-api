# Tasks API — Arif Mert Şengel, 2024501012

MIS233 Assignment 5. TypeScript on Deno 2, Hono, Drizzle and SQLite/libSQL.

## Current verification and remaining work

The required API and locally verifiable bonuses are implemented. The test suite currently
has 85 passing tests, including real WebSocket connections, transaction rollback,
migration upgrades, concurrent API writes, ownership, upload boundaries and cache races.
Docker build and persistence were verified on GitHub Actions. Public deployment is still
pending account setup; no public API URL or deployment result is claimed yet. Git history
starts on 3 December 2026; it has not been backdated to suggest a longer development
period.

AI assistance: Codex assisted with implementation, tests and this initial documentation.
The student must review, adapt and be able to explain the submitted work. The development
log below records observed runs, not invented student experiences. This working version
has not been submitted to Moodle.

Repository: https://github.com/mertsengel125-coder/mis233-assignment5-tasks-api

## Run it

Install Deno 2. The recorded local runtime was Deno 2.9.8 on macOS ARM64; CI uses Linux
x64. No separate Node.js installation or npm install command is needed.

```sh
deno task setup
deno task dev
```

Open http://localhost:8000/health or http://localhost:8000/docs. Startup applies the
committed migrations to a fresh database. Do not reuse a database from the old
hand-written-SQL checkpoint without deliberately migrating/adopting it.

```sh
deno fmt --check
deno lint
deno task check
deno task test
# All four checks:
deno task verify
```

Tests create and remove isolated temporary file databases and in-memory KV stores.
WebSocket tests also bind a temporary loopback port. They need no manually started server.
Deno's -A test flag grants runtime permissions; an operating-system sandbox can still
independently prevent network access.

```sh
# Optional browser UI, in a second terminal:
deno task ui:install
deno task ui:dev
# Optional local demo accounts:
deno task seed
# Reproducible SQL measurements and curl evidence:
deno task benchmark
deno task evidence
```

Setup generates a random JWT_SECRET and DEMO_PASSWORD in the ignored local .env, with mode
600 on Unix. Existing independent credentials are preserved. Their values are never
printed.

The seed creates `student@demo.example` (user) and `admin@demo.example` (admin), using the
DEMO_PASSWORD in your ignored local .env. It refuses production. Do not use these demo
accounts in production. Existing users' passwords and roles are not overwritten.

## Design decisions (R8)

Passwords are bounded at 72 UTF-8 bytes to prevent bcrypt truncation; ASCII and multibyte
boundaries are tested. See the
[bcrypt.js security notes](https://github.com/dcodeIO/bcrypt.js).

`users` contains a unique normalized email, bcrypt hash, role and SQL-generated creation
time. `tasks` has an owner foreign key, title, status, priority, SQL-generated creation
time, optional Unix seconds `dueDate`, `deletedAt`, `completedAt` and attachment key.
SQLite CHECK constraints enforce the task enums and nonblank 1–100-character titles in
addition to Zod validation.

A task ID alone never grants access: queries combine the ID and authenticated owner.
Missing and foreign-owned tasks both return 404. Admin access lists safe user fields; it
does not bypass task ownership. Client-supplied userId or role is rejected by strict
schemas. SQL parameters stay separate from SQL text. All stored timestamps use Unix
seconds; cache and rate-limit clocks use milliseconds.

PUT requires a title, defaults status/priority as specified by the assignment, and clears
an omitted dueDate to null. A done task preserves its completion time when edited while
still done; reopening clears it. This prevents the cleanup job from confusing an old
creation date with time spent done.

The required session-auth solution was first implemented and passed 38 tests. Git tag
`required-api-checkpoint` identifies that source. The final JWT bonus replaces sessions;
generated migration 0001 drops the sessions table. The final soft-delete bonus replaces
physical DELETE with a marker while retaining the required successful response.
`evidence/required-curl.md` preserves actual HTTP output from the earlier session
checkpoint.

Final errors use `{ error, issues, requestId }`; non-validation errors have an empty
issues array. The same requestId appears in the response header and access log. Full
exception messages, SQL parameters, passwords, Authorization values and WebSocket token
queries are not included in access logs.

## Route contract

| Method | Route                     | Access / success                                |
| ------ | ------------------------- | ----------------------------------------------- |
| GET    | /health                   | Public; 200 `{ok:true}`                         |
| POST   | /auth/register            | Public; 201 safe user + atomic welcome task     |
| POST   | /auth/login               | Public; 200 `{token}`                           |
| GET    | /api/tasks                | Bearer; paginated active owned tasks            |
| POST   | /api/tasks                | Bearer; 201 owned task                          |
| GET    | /api/tasks/:id            | Bearer; owned active task                       |
| PUT    | /api/tasks/:id            | Bearer; replace editable fields                 |
| DELETE | /api/tasks/:id            | Bearer; soft delete, 200 `{ok:true}`            |
| POST   | /api/tasks/:id/restore    | Bearer; deleted owned task only                 |
| GET    | /api/me/summary           | Bearer; active task counts per status           |
| GET    | /api/admin/users          | Admin; safe user list                           |
| POST   | /api/tasks/:id/attachment | Owner; multipart file upload                    |
| GET    | /api/tasks/:id/attachment | Owner; PNG/JPEG bytes                           |
| GET    | /healthz                  | Public; process liveness                        |
| GET    | /readyz                   | Public; database check, 200 or common 503 error |
| GET    | /ws?token=...             | Valid JWT before WebSocket upgrade              |
| GET    | /openapi.json             | Public; generated OpenAPI                       |
| GET    | /docs                     | Public; Swagger UI                              |

List defaults are page=1, limit=20, maximum limit=100. Items are ordered by ID and total
uses the same owner/status/deleted filter as the page. Unknown query fields are rejected.
Out-of-range, noninteger and nonnumeric pagination values return 400. An empty page is
valid.

The additional security_edges, diagnostics and jobs_retry suites cover bcrypt byte limits,
setup preservation, overlapping uploads, bounded multipart parsing, safe diagnostics and
durable cleanup failures.

## Tests and coverage

`tests/auth_test.ts` and `tests/tasks_test.ts` cover the required routes and failures.
`bonus_test.ts`, `cache_upload_test.ts`, `pool_test.ts`, `integration_test.ts` and
`websocket_test.ts` cover the bonuses and their interactions. Failure tests check both
status and error structure. Tests also assert unchanged data after rejected cross-user
requests.

```sh
deno test -A --unstable-kv --coverage=coverage
deno coverage coverage --include='src/' --exclude='src/main.ts'
```

The recorded coverage table is in `evidence/coverage.txt`. It covers imported source
modules; startup in main.ts is excluded from that aggregate and is exercised separately
through actual server startup, cron execution and the Docker job. Coverage is supporting
evidence, not proof that every case is covered. In particular, filesystem and network
failures can have additional causes.

## Bonus 1: Migrations with Drizzle Kit

`deno task db:generate` generates SQL from schema.ts. `deno task db:migrate` applies it.
Both use the same migration folder as startup. Five generated migrations are committed:
0000 creates the required schema, 0001 switches sessions to JWT and adds roles, 0002 adds
dueDate and task lifecycle fields plus the index, and 0003 adds durable attachment backup
storage. Migration 0004 adds the durable cleanup outbox.

The migration-upgrade test applies only the first migration to another temporary database,
inserts an old user/task, then applies the remaining migrations twice. The task survives
and receives the new nullable columns and defaults. This checks an actual upgrade, not
just fresh creation.

## Bonus 2: Soft delete, restore and a transaction

DELETE sets deletedAt. Normal list, lookup, update, summary and attachment access exclude
deleted rows. Restore requires both ownership and a currently deleted row; restoring an
active task is 404. Register inserts the user and welcome task through the same
transaction object. A SQLite trigger in a test deliberately makes the actual welcome
INSERT fail; neither user nor task remains. A new account therefore starts with one
welcome task, which pagination tests explicitly include.

## Bonus 3: Joins and the N+1 problem

GET /api/me/summary uses one parameterized GROUP BY status query with owner and
soft-delete filters. Statuses without rows are returned as zero. SQL and counts are in
`evidence/performance.json`.

The handout's load-plus-three-status-queries example executes four queries regardless of
row count; it is redundant querying but does not itself grow with N. The benchmark records
those four queries and additionally demonstrates a genuine per-task lookup: 10 tasks cause
11 queries, 100 tasks cause 101, while grouped versions each use one query and return
equal results for the same selected rows. That distinction avoids claiming growth that was
not measured.

## Bonus 4: Indexes and EXPLAIN

The benchmark creates 20,000 tasks for 20 users in an isolated database. It tests the
actual list pattern with user_id, status, deleted_at, ordering and limit. There are five
warmups and 31 samples per version; median/min/max and runtime/platform are recorded. The
before plan is SCAN tasks; the after plan is SEARCH tasks USING INDEX
idx_tasks_user_status. Exact values follow below.

An index costs pages and maintenance on writes. The benchmark estimates extra used pages
using page_count and freelist_count: allocated file size need not grow when an index
reuses free pages. The small warm local timing difference is not a prediction of
production latency or disk-cold speed.

## Bonus 5: Seed data

The transactional seed inserts two disposable demo users and ten tasks per user. It skips
task creation when that user already has tasks. Running it twice reports 20 added tasks
then zero. Production is rejected before the script opens the configured database. Tests
verify rerun safety. The seed is a demo initializer, not a mechanism for overwriting
existing accounts.

## Bonus 6: A connection pool (Postgres or SQLite)

**Option B: an explicitly implemented SQLite Pool<T>.** Three libSQL clients use the same
file. Local connections enable foreign keys, WAL and busy_timeout=5000. Task routes borrow
exactly once per request; use(fn) releases in finally. Full pools queue FIFO. Shutdown
rejects waiting borrowers, drains active leases and closes each resource once. Double
release is rejected.

Tests run 20 jobs with maximum observed concurrency three, a throwing callback, FIFO
handoff and shutdown. Another test sends 20 simultaneous task-create requests through the
actual app and checks all connections return. Three is a small teaching/demo bound, not a
performance optimum. SQLite still serializes writes: pooling demonstrates resource
management; it does not create multiple simultaneous SQLite writers. Remote libSQL uses
the same admission bound without local WAL PRAGMAs.

## Bonus 7: JWT instead of sessions

HS256 tokens contain a positive integer subject, role, issued-at and one-hour expiry.
Verification restricts the algorithm and checks the identity claims. Tampered, expired,
differently signed and missing-claim tokens are rejected. Production requires an
independent secret of at least 32 characters. JWT avoids session lookups and can be
verified by multiple servers. The tradeoff is revocation: a stolen token or old role claim
remains effective until expiry unless another revocation design is added. Changing the
database role requires a fresh login to get the new claim.

## Bonus 8: OpenAPI and a docs page

OpenAPIHono registers routes with createRoute. Request validation and documentation share
Zod schemas. The docs include Bearer security, failure responses, restore, summary, admin
and upload. Multipart File validation is handled explicitly so a File is not incorrectly
validated as a JSON string; its binary schema is documented separately. Download docs
describe image bytes. `evidence/openapi.json` is a real snapshot. `/docs` loads Swagger UI
from its pinned major CDN URL and needs network access for those assets. The docs test
checks paths, security and multipart schema.

## Bonus 9: Roles (RBAC)

Users default to user; the local demo seed creates a separate admin. requireRole protects
GET /api/admin/users. No identity is 401, an authenticated disallowed role is 403, and
admin is 200. All three are tested. The list selects id/email/role only. Registration
cannot assign a role. Production admin provisioning must be deliberate; the production
seed is disabled.

## Bonus 10: Logging and request ids

One JSON access line records method, path without query, final status, duration and
generated ID. Unexpected failures add safe exception type and stack locations to the same
access line, without logging exception messages or SQL parameters. Every response carries
x-request-id and error bodies include the same value. The test checks the matching values
and verifies neither a password nor a WebSocket query token appears in captured logs.
`evidence/requests.jsonl` contains real curl request logs. Request IDs are generated by
the server rather than trusting a client to inject arbitrary log text.

## Bonus 11: Health, readiness and configuration

/healthz checks process liveness. /readyz performs SELECT 1 and returns a common 503 error
on DB failure. config.ts validates environment values once; invalid values stop startup
with field-level messages. Missing secrets, invalid ports, missing remote DB tokens and
default production secrets are tested. `.env.test.example` and `.env.production.example`
are templates; copy them to ignored actual files only when needed. Commands test:env and
start:production select the corresponding file.

## Bonus 12: File upload

Only the owner of an active task can upload/download. The file must be PNG/JPEG, no larger
than 1,000,000 bytes, and have the matching initial byte signature. User filenames are
discarded; UUID filenames prevent path traversal. Concurrent replacements compare the
previous attachment key; a losing upload returns 409 and removes its new file/blob. Files
are written through Deno.writeFile. Replacements and failed DB updates clean up the new
file. Tests check 400/413/415, signature mismatch, exact boundary, byte-for-byte download,
ownership, replacement cleanup and metadata cache invalidation.

For remote DB deployments the same bytes are also stored in attachment_blobs. A new
instance can read from this bounded backup after its local directory disappears. Failed
backup insertion cleans up the local file, and deletion removes the backup. The
cold-instance test verifies both. Storing images in SQL increases DB size/transfer cost;
the 1 MB cap bounds that choice. Signature checking is stronger than trusting MIME but is
not a full image decoder or malware scanner.

## Bonus 13: WebSocket live updates

JWT is checked before upgrade. Sockets are keyed by user ID and removed on disconnect.
Mutation events contain {type,task} and go only to that user's sockets. The supplied React
UI now listens and reloads its list; its Vite proxy forwards WebSocket upgrades. It
reconnects after disconnect. Two actual browser tabs were tested: create in tab one
appeared in tab two without reload; advancing status in tab two appeared in tab one;
deletion in tab one disappeared in tab two. See `evidence/browser-demo.txt`. Automated
real sockets also check isolation from another user. The map is per process;
multi-instance fanout would need shared pub/sub and is not claimed here.

## Bonus 14: A background job with Deno.cron

purgeOldDone is independent of scheduling. It deletes done tasks whose completedAt is
strictly older than 30 days. Boundary/new/reopened tasks survive; running twice removes
zero the second time. Task deletion and cleanup references are committed in one
transaction. A durable outbox retries cache/file cleanup on the next purge if an effect
fails; one failed record does not block later records. Effects are at least once and
idempotent. Tests force failure, verify recovery, and check deletion rolls back if enqueue
fails. Default cron is `0 3 * * *` **UTC**, as defined by Deno cron. `evidence/cron.log`
records actual executions temporarily scheduled every minute. The temporary override was
stopped; the source retains the daily schedule. Shutdown cancels the schedule with an
AbortSignal and drains the pool.

## Bonus 15: Rate limit on login

A per-email map counts failed credentials in a fixed one-minute window. Five failures are
401; the sixth request, even with the correct password, is 429 with Retry-After. Success
clears earlier failures and expired windows reset. Tests use an injected clock rather than
waiting a minute. This is process-local: restart resets it, several instances have
separate counters, and attackers using many emails are not stopped by an email-only rule.
It is not claimed as distributed protection.

## Bonus 16: A cache with Deno KV

The key is [task,userId,id], TTL 60 seconds. Repeated reads save DB queries. Mutations,
restore, attachment changes and purge invalidate. A revision key plus KV atomic check
prevents an older in-flight DB read from repopulating a cache invalidated by a concurrent
mutation. An explicit expiresAt check enforces the TTL boundary even if KV's physical
expiration cleanup occurs later. Tests cover hits, owner isolation, expiry, changes,
deletion/restore and that refill race. The stored revisions have a space cost. Cache
invalidation is local to the selected KV store; separate server instances need a shared KV
store for cross-instance invalidation guarantees.

## Bonus 17: Docker

The GitHub Actions docker job built and ran the image as user deno, created a named
volume, registered a user, replaced the container and verified duplicate registration
returned 409. Actual outputs are in evidence/docker. Recorded image size: 102909094 bytes,
user: deno. The dependency-install layer precedes source copies to reuse cache. A smaller
runtime-only manifest/build stage could avoid shipping tooling dependencies; no unmeasured
size saving is claimed.

```sh
docker build -t tasks-api .
docker volume create tasksdata
# Supply a separate .env.production with an independent secret; never commit it.
docker run --name tasks-api -p 8000:8000 --env-file .env.production -v tasksdata:/data tasks-api
```

For the volume example use DATABASE_URL=file:/data/tasks.db, KV_PATH=/data/cache.sqlite
and UPLOAD_DIR=/data/uploads in that ignored file. The remote URL in the template is for
Deploy. Permissions: net serves HTTP/connects to DB; env reads validated config; read
loads source, migrations and native dependencies; write is restricted to /data; ffi loads
libSQL's native driver; sys allows driver system information. run permission is not
granted. KV/cron unstable APIs are enabled.

## Bonus 18: Continuous integration

CI runs formatting, lint, type-check and tests on pushes/PRs, then Docker after
verification succeeds. A separate ci-proof-red branch deliberately asserts 1 equals 2; its
test step failed while preceding checks succeeded. Main excludes that test and is the
submission branch.

- Green run (verification + Docker):
  https://github.com/mertsengel125-coder/mis233-assignment5-tasks-api/actions/runs/47075396545
- Intentional red run:
  https://github.com/mertsengel125-coder/mis233-assignment5-tasks-api/actions/runs/47063329991

These are genuine recorded runs. The green link verifies implementation commit 8d6744f,
including 85 tests and the final Docker image. Later documentation-only commits may have
separate CI runs.

## Bonus 19: Deploy

**Pending, not claimed as completed.** Remote libSQL URL/authToken configuration and
durable upload backup are implemented. No account, application or public endpoint result
has been invented.

After the account holders complete Deno Deploy and Turso registration:

1. Create a libSQL database in Turso and put URL/token in secret environment variables.
2. Use an independent random JWT_SECRET, APP_ENV=production, PORT=8000 and POOL_SIZE=3.
3. Point Deploy at this repository, src/main.ts and the committed deno.json. KV/cron
   features are declared there. Choose writable ephemeral paths for the local upload/cache
   copies.
4. Run migrations against the remote DB before opening production traffic; the startup
   migration check then has no pending changes. Never run the demo seed in production.
5. Deploy and capture real public /health, register/login and ownership outputs. Verify
   data and uploaded bytes survive instance replacement. Add the real URL, logs and steps
   here.

The local KV cache and socket map are not shared across Deploy instances. A shared KV
store and pub/sub are required for stronger global consistency/live fanout. Remote upload
bytes already have a DB fallback. Current platform guidance was checked against:
https://docs.deno.com/deploy/getting_started/ and
https://docs.turso.tech/sdk/ts/quickstart . The platform/runtime details must be checked
during the actual deployment instead of assuming that older handout commands still match
the dashboard.

## Bonus 20: Git repository

The repository above is public as requested. Main retains separate commits for the
starter, required session implementation, bonus services, tests/CI, and
evidence/documentation. The intentional CI failure is isolated in its branch. .env,
database files, uploads, dependencies and coverage are ignored. History began on 3
December 2026; a several-day history is not claimed. The student's actual review and
further changes should be committed at their real times.

## My own log

These are observed assisted-development issues. Review them against the files before
submission.

1. **Dependency download in the restricted shell.**
   `dns error: failed to lookup address information:
   nodename nor servname provided, or not known`.
   Deno was installed but two lockfile packages were missing. Re-running the
   dependency/test command with approved network access fetched them; the untouched
   starter health test then passed.
2. **Starter UI lint on a newer runtime.**
   `error[jsx-button-has-type]: button elements must have a
   type attribute` appeared
   six times. Explicit button types fixed it; Add is submit and the other controls are
   button. The starter's passing format check did not imply lint would pass.
3. **OS sandbox versus Deno permissions.**
   `PermissionDenied: Operation not permitted (os error 1)` occurred at Deno.serve even
   with -A. A permitted localhost-server run worked. Runtime permissions cannot override
   the operating-system execution sandbox.
4. **OpenAPI malformed JSON regression.** The existing test reported actual 500 versus
   expected 400. The framework raised HTTPException before the handler's JSON parser ran.
   onError now maps that exception into the common error shape; the regression test
   passes.
5. **KV expiry assumption.** The short-TTL test reported actual DB-read count 1 versus
   expected 2. Physical KV cleanup was not immediate at that timing. The cache now stores
   expiresAt and checks the logical expiry with an injectable clock; the exact 60-second
   boundary is tested without sleep.
6. **Benchmark function placement.**
   `error[no-inner-declarations]: Move function declaration to
   module root` flagged a
   function declared inside try. A scoped async function expression kept the cleanup
   structure and satisfied lint.
7. **Browser global in shared lint.**
   `error[no-window]: Window is no longer available in Deno` flagged the UI WebSocket URL.
   Using globalThis.location kept the browser behavior and let the repository-wide lint
   pass; the UI also built successfully with Vite.
8. **Index space accounting.** page_count did not grow when rebuilding the index: freed
   pages were reused. Reporting that as zero index cost would be misleading. The benchmark
   separately records allocated growth and estimates used-page growth with freelist_count.

## Measured SQL results

Recorded list median: **0.120041 ms before**, **0.097625 ms after**, with 31 samples each
and five warmups. Estimated extra used index pages: **331776 bytes**; allocated database
growth in this run: **0 bytes** because existing free pages were reused.

```sql
SELECT * FROM tasks WHERE user_id = ? AND status = ? AND deleted_at IS NULL ORDER BY id LIMIT 20
-- before: SCAN tasks
-- after:  SEARCH tasks USING INDEX idx_tasks_user_status (user_id=? AND status=?)
```

The full parameterized SQL/query-count record is `evidence/performance.json`.

## API with curl (R8): actual final HTTP transcript

The transcript below comes from `deno task evidence`, which starts an isolated temporary
database and HTTP server, uses the real curl executable, asserts the statuses and compares
uploaded bytes. The recorded random port/IDs belong to that capture; for a manually
started API use port 8000 and IDs from your own responses. Set TOKEN to the value returned
by your own login. The temporary capture server was stopped afterward. The shown
credentials are disposable fixtures only.

### Captured HTTP requests

Arif Mert Şengel — 2024501012

Captured: 2026-12-03T09:21:15.968Z. Disposable test database. Token and password values
are deliberately redacted; statuses and non-secret output are unchanged.

## GET /health

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/health'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 76aae8b0-df8b-49d1-beda-3e91df6f746e
content-length: 11
date: Thu, 03 Dec 2026 09:21:15 GMT

{"ok":true}
```

## GET /healthz

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/healthz'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 55719d13-3656-4df5-adf9-bff67e0bd558
content-length: 11
date: Thu, 03 Dec 2026 09:21:15 GMT

{"ok":true}
```

## GET /readyz

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/readyz'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 6d2e4e17-9073-45d5-a09a-a7c955c9df88
content-length: 14
date: Thu, 03 Dec 2026 09:21:15 GMT

{"ready":true}
```

## POST /auth/register

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:56016/auth/register' '-H' 'content-type: application/json' '-d' '{"email":"evidence@example.com","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 201 Created
content-type: application/json
x-request-id: dbc8bea6-2ae2-4e31-b9a2-e7ecd0302e2f
content-length: 39
date: Thu, 03 Dec 2026 09:21:15 GMT

{"id":3,"email":"evidence@example.com"}
```

## POST /auth/login

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:56016/auth/login' '-H' 'content-type: application/json' '-d' '{"email":"evidence@example.com","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 2ee16a6d-d466-478e-8d34-d165db0862ae
content-length: 172
date: Thu, 03 Dec 2026 09:21:15 GMT

{"token":"[REDACTED_TEMPORARY_TOKEN]"}
```

## POST /api/tasks

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:56016/api/tasks' '-H' 'content-type: application/json' '-d' '{"title":"Finish MIS233 evidence","dueDate":1796428800}' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 201 Created
content-type: application/json
x-request-id: a2cb7c75-479f-4b0a-954b-8c33755f7a70
content-length: 187
date: Thu, 03 Dec 2026 09:21:15 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796289676}
```

## GET /api/tasks?page=1&limit=2

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/api/tasks?page=1&limit=2' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 5d794b24-d5c0-4d0b-8301-fdf0ed8e5944
content-length: 406
date: Thu, 03 Dec 2026 09:21:15 GMT

{"items":[{"id":21,"userId":3,"title":"Welcome to MIS233!","dueDate":null,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796289676},{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796289676}],"page":1,"limit":2,"total":2}
```

## GET /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: c34ecf8e-2bbb-4833-8017-338da89c46e2
content-length: 187
date: Thu, 03 Dec 2026 09:21:15 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796289676}
```

## PUT /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'PUT' 'http://127.0.0.1:56016/api/tasks/22' '-H' 'content-type: application/json' '-d' '{"title":"Finish MIS233 evidence","status":"done","priority":"high"}' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 84b93a91-cc8b-4968-ae75-e7cdc9f325f4
content-length: 185
date: Thu, 03 Dec 2026 09:21:15 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796289676,"attachment":null,"status":"done","priority":"high","createdAt":1796289676}
```

## GET /api/me/summary

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/api/me/summary' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 20023e34-19c9-4def-93f7-08f9c07fef6d
content-length: 35
date: Thu, 03 Dec 2026 09:21:15 GMT

{"todo":1,"in-progress":0,"done":1}
```

## DELETE /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'DELETE' 'http://127.0.0.1:56016/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 2932a99a-641c-4ef6-b378-e19fc51fd0cc
content-length: 11
date: Thu, 03 Dec 2026 09:21:15 GMT

{"ok":true}
```

## GET /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 404 Not Found
content-type: application/json
x-request-id: c43e726a-cf92-4444-b1f9-4c9da95874dc
content-length: 84
date: Thu, 03 Dec 2026 09:21:15 GMT

{"error":"not found","issues":[],"requestId":"c43e726a-cf92-4444-b1f9-4c9da95874dc"}
```

## POST /api/tasks/22/restore

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:56016/api/tasks/22/restore' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 62d86a18-29e4-4cf7-93b1-a35f0e13311d
content-length: 185
date: Thu, 03 Dec 2026 09:21:15 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796289676,"attachment":null,"status":"done","priority":"high","createdAt":1796289676}
```

## POST /api/tasks/22/attachment

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:56016/api/tasks/22/attachment' '-H' "Authorization: Bearer $TOKEN" '-F' 'file=@/var/folders/pp/91f25qg95m1b3_4vjq23_38c0000gn/T/tasks-test-84506a8fca106da9/sample.png;type=image/png'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 465f9a68-2b2a-46cd-8455-af66ef7a9e02
content-length: 223
date: Thu, 03 Dec 2026 09:21:15 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796289676,"attachment":"26456ad6-20ae-41f0-ba9f-eb711c4c4a58.png","status":"done","priority":"high","createdAt":1796289676}
```

## GET attachment: exact binary round-trip

```sh
curl -sS -o download.png -w '%{http_code} %{size_download}' 'http://127.0.0.1:56016/api/tasks/22/attachment' -H "Authorization: Bearer $TOKEN"
```

```text
200 68
bytes identical to uploaded PNG: true
```

## POST /auth/login

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:56016/auth/login' '-H' 'content-type: application/json' '-d' '{"email":"admin@demo.example","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 8547798e-00e5-47a4-8fa5-4058deca9fa9
content-length: 173
date: Thu, 03 Dec 2026 09:21:15 GMT

{"token":"[REDACTED_TEMPORARY_TOKEN]"}
```

## GET /api/admin/users

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/api/admin/users' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: dc8e9aad-6463-4bac-a911-c28a0d18e6f7
content-length: 162
date: Thu, 03 Dec 2026 09:21:15 GMT

[{"id":1,"email":"admin@demo.example","role":"admin"},{"id":2,"email":"student@demo.example","role":"user"},{"id":3,"email":"evidence@example.com","role":"user"}]
```

## GET /api/tasks?limit=101

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/api/tasks?limit=101' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 400 Bad Request
content-type: application/json
x-request-id: a0ccf1a9-c76e-4093-a0a8-167307fda79b
content-length: 159
date: Thu, 03 Dec 2026 09:21:15 GMT

{"error":"validation failed","issues":[{"path":["limit"],"message":"Too big: expected number to be <=100"}],"requestId":"a0ccf1a9-c76e-4093-a0a8-167307fda79b"}
```

## GET /api/admin/users

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/api/admin/users' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 403 Forbidden
content-type: application/json
x-request-id: 0970c6f3-4cde-4f29-9a08-c9cb8eda0a03
content-length: 84
date: Thu, 03 Dec 2026 09:21:15 GMT

{"error":"forbidden","issues":[],"requestId":"0970c6f3-4cde-4f29-9a08-c9cb8eda0a03"}
```

## GET /missing

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:56016/missing'
```

```text
HTTP/1.1 404 Not Found
content-type: application/json
x-request-id: 1d622ccd-922c-43ec-bbc8-9039ed95f3b2
content-length: 84
date: Thu, 03 Dec 2026 09:21:15 GMT

{"error":"not found","issues":[],"requestId":"1d622ccd-922c-43ec-bbc8-9039ed95f3b2"}
```
