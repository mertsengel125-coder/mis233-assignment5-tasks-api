# Tasks API — Arif Mert Şengel, 2024501012

MIS233 Assignment 5. TypeScript on Deno 2, Hono, Drizzle and SQLite/libSQL.

## Current verification and remaining work

The required API and locally verifiable bonuses are implemented. The final pre-submission
review passes all 95 tests, including a new overlapping-cache-invalidation regression.
GitHub CI also verified this implementation and rebuilt/tested its Docker image. The
public API runs on Render from the Docker image with a hosted Turso libSQL database:
https://mis233-assignment5-tasks-api.onrender.com

On 6 December 2026 the student demonstrated Swagger registration, login, Authorize, owned
CRUD/restore, logout rejection, second-user isolation and image upload/download. The
assistant independently verified public health/readiness, 32 additional HTTP requests,
three real public WebSocket connections and unchanged task/image data after the restart
reported by the student. Evidence attribution and limits are recorded below.

| Evidence item  | Verified                                                                           | Remaining                                                          |
| -------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Bonus 8        | Real public Swagger login, Authorize and protected HTTP requests                   | Student review of the explanation                                  |
| Bonus 19       | Render Docker + Turso public URL, real HTTP/WSS results, post-restart image SHA256 | Student review; Free-host scheduling limit stated in Bonus 14      |
| Bonus 20       | Public repo, meaningful history with real work on 3, 5 and 6 December              | Final submission review; no backdated commits                      |
| Student review | Actual student manual checks recorded separately from assistant checks             | Review/adapt explanations and be able to defend the submitted code |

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

The latest audit also checks setup values containing placeholder words, retryable
attachment replacements, login bcrypt work for unknown emails, UI field preservation, pool
disposal failures and a simulated KV outage during committed writes. The shared failure
assertion checks error fields and matching body/header request IDs throughout the suite.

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

## My explanation of the public verification

I wrote my initial explanations in Turkish after carrying out the Swagger checks. The
English notes below were translated with assistance, with technical clarifications from
review. The student's confirmation of those clarifications and review of the remaining
bonus implementation are still in progress.

**What does the application do?**

This is a task-tracking application where users register, log in and manage their own
tasks. A user can add, list, update and delete tasks, but cannot access another user's
tasks. I also tested restoring a deleted task and uploading/downloading its image.

**Why did we use Render and Turso?**

We used Render to run the backend and make it accessible over the internet. Turso stores
the application data in a persistent database separate from the running application. The
tasks are saved there, so restarting the application on Render does not remove them; the
application can read them again after startup. The hosting issue concerns temporary local
files as well as memory: a local SQLite file would be on disk, but Render Free does not
preserve changes to that disk across restarts.

**What is the login token for, and why did Swagger Logout produce 401?**

After a successful login, the server returns a token that identifies the user on later
requests. I entered it in Swagger's Authorize field to call protected routes. Swagger
Logout removed that authorization from subsequent requests, so the request without a token
received 401 Unauthorized. Review clarification: Logout in this UI did not revoke the JWT
on the server; an otherwise valid copied token remains usable until its expiry. This test
demonstrated rejection of an unauthenticated request, rather than token revocation.

**Why did the second account receive 404 for the first account's task?**

Each task belongs to a user. The server checks both the requested task ID and the ID of
the authenticated user. I received 404 when the second account requested the first
account's task because it did not own that task. Its own list still returned 200. This
prevents a user from reading or changing another user's tasks. Returning the same 404 for
an inaccessible task and a missing task also avoids revealing its existence.

**How could I restore a task after deleting it?**

The DELETE route marks a task as deleted instead of immediately removing its database row.
This is soft delete. Restore clears that marker, making the task visible again. I observed
DELETE 200, GET 404, restore 200 and GET 200. This applies to soft deletion; the separate
cleanup job physically removes sufficiently old completed tasks, which can no longer be
restored through this route.

**Where did I get stuck during deployment?**

After signing in with GitHub, the Deno Deploy console displayed "New signups are closed"
and did not allow me to create an organization. We switched to Docker hosting on Render
under the alternative course guidance I relayed. Turso remained the persistent database.

**What did I confuse in Swagger?**

I initially confused Example Value with Server response. In the Responses section, Example
Value shows a sample response, while Server response shows the actual result after I send
the request with Execute. I checked the real status and response body there, rather than
treating the example as evidence that the request succeeded.

**What is the limitation of the free hosting service?**

Render Free can sleep when unused, making the next request wait for the application to
start again. While the process is stopped, its in-process scheduled cleanup cannot run. I
should therefore not assume that the job always executes at its configured time on this
free host. The local cron proof and tests are recorded separately from this limit.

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
`bonus_test.ts`, `cache_upload_test.ts`, `cache_failure_test.ts`, `cache_overlap_test.ts`,
`pool_test.ts`, `integration_test.ts` and `websocket_test.ts` cover the bonuses and their
interactions. Failure tests check both status and error structure. Tests also assert
unchanged data after rejected cross-user requests.

```sh
deno test -A --unstable-kv --coverage=coverage
deno coverage coverage --include='src/' --exclude='src/main.ts|/ui/'
```

The recorded coverage table is in `evidence/coverage.txt`. It covers imported source
modules; startup in main.ts is excluded from that aggregate and is exercised separately
through actual server startup, cron execution and the Docker job. Coverage is supporting
evidence, not proof that every case is covered. In particular, filesystem and network
failures can have additional causes.

## Bonus 1: Migrations with Drizzle Kit

`deno task db:generate` generates SQL from schema.ts. `deno task db:migrate` applies it.
Both use the same migration folder as startup. Six generated migrations are committed:
0000 creates the required schema, 0001 switches sessions to JWT and adds roles, 0002 adds
dueDate and task lifecycle fields plus the index, and 0003 adds durable attachment backup
storage. Migration 0004 adds the durable cleanup outbox. Migration 0005 assigns
independent job IDs so several old attachments from one task remain retryable; its
generated copy SQL was reviewed and corrected to let SQLite populate the new ID column.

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

Actual logged SQL excerpts for the 100-task comparison (the first three naive queries are
shown; the instrumented counter records 101 total). Parameters are copied from the same
run.

```sql
select "id" from "tasks" where "tasks"."user_id" = ? order by "tasks"."id" limit ?;
-- parameters: [8, 100]
select "status" from "tasks" where ("tasks"."user_id" = ? and "tasks"."id" = ?);
-- parameters: [8, 8]
select "status" from "tasks" where ("tasks"."user_id" = ? and "tasks"."id" = ?);
-- parameters: [8, 28]
-- optimized: one query for the same selected rows
select "status", count(*) from "tasks" where ("tasks"."user_id" = ? and "tasks"."deleted_at" is null and "tasks"."id" <= ?) group by "tasks"."status";
-- parameters: [8, 1988]
```

| Selected tasks | Naive queries | Grouped queries |
| -------------- | ------------- | --------------- |
| 10             | 11            | 1               |
| 100            | 101           | 1               |

For 100 selected tasks both implementations returned
`{"todo":33,"in-progress":34,"done":33}`. The separate fixed-status example recorded 4
queries; unlike the per-task version, that count does not grow with N.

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
independent secret of at least 32 characters. Unknown-email login still performs a cost-10
bcrypt comparison with an unrelated dummy hash, removing the obvious fast missing-user
branch; this is not a claim of mathematically constant-time HTTP responses.

JWT avoids session lookups and can be verified by multiple servers. The tradeoff is
revocation: a stolen token or old role claim remains effective until expiry unless another
revocation design is added. Changing the database role requires a fresh login to get the
new claim.

## Bonus 8: OpenAPI and a docs page

OpenAPIHono registers routes with createRoute. Request validation and documentation share
Zod schemas. The docs include Bearer security, failure responses, restore, summary, admin
and upload. Multipart File validation is handled explicitly so a File is not incorrectly
validated as a JSON string; its binary schema is documented separately. Download docs
describe image bytes. `evidence/openapi.json` is a real snapshot. `/docs` loads Swagger UI
from its pinned major CDN URL and needs network access for those assets. The docs test
checks paths, security and multipart schema.

The student also completed the actual public Swagger login/Authorize/protected-route flow
on 6 December; see evidence/public-manual-demo.txt. The prior pending manual demo is now
complete, while student review of the submitted explanations remains pending.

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

Actual JSON Lines excerpt from the curl capture (no body, Authorization header or query
token):

```jsonl
{"method":"GET","path":"/health","status":200,"ms":1,"requestId":"26ecf296-9f55-4cc6-a38f-12d6ca8f81a5"}
{"method":"GET","path":"/missing","status":404,"ms":0,"requestId":"98176778-741f-4dc6-b174-9ee0858b98a4"}
```

The 404 request ID above also appears in its x-request-id header and error body in the
HTTP transcript below.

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
discarded; UUID filenames prevent path traversal. Old attachment cleanup is enqueued
atomically with metadata replacement and retried without leaving the cache stale; queue
records have independent IDs. Concurrent replacements compare the previous attachment key;
a losing upload returns 409 and removes its new file/blob. Files are written through
Deno.writeFile. Replacements and failed DB updates clean up the new file. Tests check
400/413/415, signature mismatch, exact boundary, byte-for-byte download, ownership,
replacement cleanup and metadata cache invalidation.

For remote DB deployments the same bytes are also stored in attachment_blobs. A new
instance can read from this bounded backup after its local directory disappears. Failed
backup insertion cleans up the local file, and deletion removes the backup. The
cold-instance test verifies both. Storing images in SQL increases DB size/transfer cost;
the 1 MB cap bounds that choice. Signature checking is stronger than trusting MIME but is
not a full image decoder or malware scanner.

A further independent public upload audit checked the exact 1,000,000-byte boundary and
byte-for-byte download, 1,000,001-byte rejection (413), bad MIME/signature (415), missing
file (400), metadata cache refresh and replacement with a small image. All 16 HTTP checks
passed; the original student's task and image were untouched. See
evidence/public-upload-boundaries.json.

## Bonus 13: WebSocket live updates

JWT is checked before upgrade. Sockets are keyed by user ID and removed on disconnect.
Mutation events contain {type,task} and go only to that user's sockets. The supplied React
UI now listens and reloads its list; its Vite proxy forwards WebSocket upgrades. It
reconnects after disconnect. Two actual browser tabs were tested: create in tab one
appeared in tab two without reload; advancing status in tab two appeared in tab one;
deletion in tab one disappeared in tab two. See `evidence/browser-demo.txt`. Automated
real sockets also check isolation from another user. The map is per process;
multi-instance fanout would need shared pub/sub and is not claimed here.

The public Render transport was independently checked with three actual WSS connections:
both clients of one user received the created event, while a second user's client received
zero events in the stated observation window. An invalid token returned 401. See
evidence/public-websocket-check.json.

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

Actual output from two invocations during the temporary every-minute schedule:

```jsonl
{"job":"purge","removed":0}
{"job":"purge","removed":0}
```

The full captured log is evidence/cron.log; removed=0 means the job ran but found no
eligible rows in that temporary database.

Hosting limit: on Render Free, 15 minutes of inactivity can stop the service. Deno.cron
cannot execute while that process is stopped; daily execution on that free host is not
guaranteed. The unit tests and real temporary minute-schedule logs above demonstrate the
handout's requested job proof. Continuous hosted scheduling would require an always-on
service or a separately configured scheduler; neither is claimed here. See
https://render.com/docs/free for the platform behavior.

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
deletion/restore and that refill race. Injected KV commit failures also exercise actual
PUT/DELETE/restore requests: committed SQL writes remain successful, safe diagnostics are
logged, and a dirty key bypasses cached data until invalidation succeeds. Cache read/fill
failures fall back to SQL; an SQL failure still propagates without a second DB read. An
older in-flight read cannot refill a dirty key.

The final pre-submission review found an overlapping invalidation failure: an older
successful invalidation could erase the dirty marker belonging to a newer failed one. An
in-flight read could then refill stale data. Each invalidation now owns a unique marker
and only clears that marker if it is still current. The deterministic regression uses real
KV and SQL with delayed operations; it failed before the fix and passes after. See
tests/cache_overlap_test.ts and evidence/pre-submission-review.txt.

The stored revisions and pending in-memory dirty keys have a space cost. The dirty marker
is process-local; a restart during a failed invalidation can retain an old KV value until
its 60-second TTL. Separate server instances need shared invalidation and coordination for
cross-instance guarantees; this implementation does not claim crash-safe or distributed
cache consistency.

## Bonus 17: Docker

The GitHub Actions docker job built and ran the image as user deno, created a named
volume, registered a user, replaced the container and verified duplicate registration
returned 409. Actual outputs are in evidence/docker. Latest recorded image size: 102913686
bytes, user: deno. The dependency-install layer precedes source copies to reuse cache. A
smaller runtime-only manifest/build stage could avoid shipping tooling dependencies; no
unmeasured size saving is claimed.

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

The CI curl request was sent before and after replacing the container while reusing the
volume. Here the disposable JSON request body is represented by REGISTER_BODY to keep
credential values out of the public README:

```sh
curl -sS -o register.json -w '%{http_code}' -X POST localhost:8000/auth/register -H 'content-type: application/json' -d "$REGISTER_BODY"
# Stop/remove tasks-first, then start tasks-second with the same tasksdata volume.
curl -sS -o duplicate.json -w '%{http_code}' -X POST localhost:8000/auth/register -H 'content-type: application/json' -d "$REGISTER_BODY"
```

Actual response bodies preserved in the Docker artifacts from the first verified Docker
run:

```json
{ "id": 1, "email": "docker@example.com" }
```

```json
{
  "error": "email already registered",
  "issues": [],
  "requestId": "1e08c37b-c3ea-4e0a-8e26-38750a404901"
}
```

Actual observed statuses:

```text
First register: 201. Same email after container replacement: 409.
```

The latest reviewed implementation was also rebuilt and tested; its actual job excerpt is:

```text
Run: https://github.com/mertsengel125-coder/mis233-assignment5-tasks-api/actions/runs/47586544692
2026-12-06T00:13:46.0589576Z First register: 201. Same email after container replacement: 409.
2026-12-06T00:13:46.1041320Z Image size: 102913686 bytes; user: deno
```

The original response bodies above are from run 47062953354; the latest excerpt identifies
run 47586544692 (implementation d20b267). No response body was reconstructed or invented.

## Bonus 18: Continuous integration

CI runs formatting, lint, type-check and tests on pushes/PRs, then Docker after
verification succeeds. A separate ci-proof-red branch deliberately asserts 1 equals 2; its
test step failed while preceding checks succeeded. Main excludes that test and is the
submission branch.

- Green run (verification + Docker):
  https://github.com/mertsengel125-coder/mis233-assignment5-tasks-api/actions/runs/47586544692
- Intentional red run:
  https://github.com/mertsengel125-coder/mis233-assignment5-tasks-api/actions/runs/47063329991

These are genuine recorded runs. The green link verifies implementation commit d20b267,
including all 95 tests, real WebSocket integration, Docker build, non-root execution and
volume persistence. The previous 91-test audit run is also preserved:
https://github.com/mertsengel125-coder/mis233-assignment5-tasks-api/actions/runs/47159835894.
Later documentation-only commits may have separate CI runs.

## Bonus 19: Deploy

Public API: https://mis233-assignment5-tasks-api.onrender.com Public docs:
https://mis233-assignment5-tasks-api.onrender.com/docs

The student signed in to Deno Deploy but its console displayed **New signups are closed**
and refused new organizations. The student relayed course guidance allowing a Docker image
on Render or Fly.io instead; this submission uses Render's Docker deployment with Turso.
This is not presented as a deployment on Deno Deploy.

Actual setup on 6 December 2026:

1. Create a free Turso libSQL database in the Frankfurt region and a read/write DB token.
2. Link the GitHub main branch to a Render Web Service using Docker and the root
   Dockerfile.
3. Select Frankfurt and Free compute. Supply DATABASE_URL and DATABASE_AUTH_TOKEN,
   APP_ENV=production, PORT=8000, POOL_SIZE=3, a generated independent JWT_SECRET,
   UPLOAD_DIR=/data/uploads, KV_PATH=/data/cache.sqlite, CRON_ENABLED=true and
   CRON_SCHEDULE=`0 3 * * *`. Secrets are stored in Render configuration, not Git.
4. Use /readyz as the health check. Startup applied generated migrations to the remote DB.
5. Render showed Deploy succeeded / Live for source 3817e13. Public health and readiness
   returned 200. Student Swagger checks and independent public HTTP/WSS checks followed.
6. The student restarted the service and reported Live again. Independent curl reads then
   returned the same task2 metadata and the same 338637-byte attachment, with SHA256
   `4376305a3af12b2178c4469cc4f1dbcb479b1c55b09771a45b87c565e9df7f4d`.

Evidence: evidence/public-manual-demo.txt (student actions),
evidence/public-gap-check.json (32 assistant curl requests),
evidence/public-websocket-check.json (actual public WSS), and
evidence/public-restart-check.json (before/after image and metadata comparison). The
reported platform restart was not independently fetched through Render's API. Matching
bytes after restart do not alone prove local disk loss or identify the serving storage
layer; the separate cold-directory integration test exercises the DB fallback explicitly.
Public curl commands and actual outputs are included at the end of this README.

Render Free has ephemeral local files; users/tasks and attachment backups live in Turso.
Its idle sleep pauses in-process cron; see Bonus 14. The local KV/rate counters and socket
map are per process; no distributed cache consistency or cross-instance pub/sub is
claimed.

## Bonus 20: Git repository

The repository above is public as requested. Main retains separate commits for the
starter, required session implementation, bonus services, tests/CI, and
evidence/documentation. The intentional CI failure is isolated in its branch. .env,
database files, uploads, dependencies and coverage are ignored. History contains real work
on 3, 5 and 6 December 2026. Student review and further changes are recorded at their real
times; no author dates were rewritten.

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
9. **Committed write followed by KV failure (5 December review).** The regression test
   `KV invalidation failure cannot turn committed writes into 500 or serve stale tasks`
   failed with `AssertionError: Values are not equal.` and actual `500`, expected `200`.
   SQL had committed before cache invalidation threw. A process-local dirty marker now
   bypasses the old entry, retries invalidation on reads, and blocks stale refill. Cache
   outages no longer turn committed mutations into 500; three fault-injection tests cover
   updates/deletion/restore, read/fill failures and in-flight reads. Restart/distributed
   limitations are stated in Bonus 16 rather than claiming stronger guarantees.

10. **Deno Deploy account restriction (6 December).** The student's console displayed
    `New signups are closed` and said new organizations cannot be created. Course guidance
    relayed by the student permitted Docker on Render/Fly.io. The existing tested
    Dockerfile was deployed on Render with remote Turso; public readiness returned 200.
    Render Free's ephemeral storage and idle-sleep limits are explicitly documented above.
11. **Swagger examples versus actual responses.** During the student's manual checks, the
    `Example Value` section was initially mistaken for an executed response. The student
    then checked `Server response` after Execute and observed real status/body results.
    These actions are attributed to the student in the manual evidence file.

12. **Overlapping cache invalidations (final 6 December review).** A new fault/race
    regression reported `AssertionError: Values are not equal.` with actual
    `Study MIS233`, expected `Latest committed row`. An older successful invalidation had
    cleared a newer failure marker, allowing an old read to refill the cache. Each
    invalidation now owns a unique marker; a success clears only its own current marker.
    The regression and all 95 tests pass after the fix.

## Measured SQL results

Recorded list median: **0.118375 ms before**, **0.096291 ms after**, with 31 samples each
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

Captured: 2026-12-04T23:03:10.158Z. Disposable test database. Token and password values
are deliberately redacted; statuses and non-secret output are unchanged.

## GET /health

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/health'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 26ecf296-9f55-4cc6-a38f-12d6ca8f81a5
content-length: 11
date: Fri, 04 Dec 2026 23:03:10 GMT

{"ok":true}
```

## GET /healthz

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/healthz'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: ff4e03ee-d183-487c-8815-bedc42acebb3
content-length: 11
date: Fri, 04 Dec 2026 23:03:10 GMT

{"ok":true}
```

## GET /readyz

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/readyz'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 4cf27227-3cbe-43d9-bcfa-1654a9d2f612
content-length: 14
date: Fri, 04 Dec 2026 23:03:10 GMT

{"ready":true}
```

## POST /auth/register

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:49507/auth/register' '-H' 'content-type: application/json' '-d' '{"email":"evidence@example.com","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 201 Created
content-type: application/json
x-request-id: c53d589c-bc45-486c-a45c-14aed6450d3c
content-length: 39
date: Fri, 04 Dec 2026 23:03:10 GMT

{"id":3,"email":"evidence@example.com"}
```

## POST /auth/login

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:49507/auth/login' '-H' 'content-type: application/json' '-d' '{"email":"evidence@example.com","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 673dbd52-ebba-4fe0-bbef-c15a493b4d33
content-length: 172
date: Fri, 04 Dec 2026 23:03:10 GMT

{"token":"[REDACTED_TEMPORARY_TOKEN]"}
```

## POST /api/tasks

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:49507/api/tasks' '-H' 'content-type: application/json' '-d' '{"title":"Finish MIS233 evidence","dueDate":1796428800}' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 201 Created
content-type: application/json
x-request-id: 207fbcaa-66df-47d6-a2c5-642cfaa4400e
content-length: 187
date: Fri, 04 Dec 2026 23:03:10 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796425390}
```

## GET /api/tasks?page=1&limit=2

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/api/tasks?page=1&limit=2' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 0b6d4412-d854-4755-b396-f1a00d67d732
content-length: 406
date: Fri, 04 Dec 2026 23:03:10 GMT

{"items":[{"id":21,"userId":3,"title":"Welcome to MIS233!","dueDate":null,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796425390},{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796425390}],"page":1,"limit":2,"total":2}
```

## GET /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 35e6551f-aba3-4878-9188-f0aaaed889d9
content-length: 187
date: Fri, 04 Dec 2026 23:03:10 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796425390}
```

## PUT /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'PUT' 'http://127.0.0.1:49507/api/tasks/22' '-H' 'content-type: application/json' '-d' '{"title":"Finish MIS233 evidence","status":"done","priority":"high"}' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 341636d6-15a9-429a-a6e7-cec89ffdb4a5
content-length: 185
date: Fri, 04 Dec 2026 23:03:10 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796425390,"attachment":null,"status":"done","priority":"high","createdAt":1796425390}
```

## GET /api/me/summary

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/api/me/summary' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: f713be8e-53ce-40ff-8548-8f5812fb1091
content-length: 35
date: Fri, 04 Dec 2026 23:03:10 GMT

{"todo":1,"in-progress":0,"done":1}
```

## DELETE /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'DELETE' 'http://127.0.0.1:49507/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: defd0f5b-7d0f-4185-b794-c366396f3dd6
content-length: 11
date: Fri, 04 Dec 2026 23:03:10 GMT

{"ok":true}
```

## GET /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 404 Not Found
content-type: application/json
x-request-id: e620262e-0377-4387-a70e-1515abfc34ca
content-length: 84
date: Fri, 04 Dec 2026 23:03:10 GMT

{"error":"not found","issues":[],"requestId":"e620262e-0377-4387-a70e-1515abfc34ca"}
```

## POST /api/tasks/22/restore

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:49507/api/tasks/22/restore' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 939c1071-5b3d-4b6f-993e-b6130633b933
content-length: 185
date: Fri, 04 Dec 2026 23:03:10 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796425390,"attachment":null,"status":"done","priority":"high","createdAt":1796425390}
```

## POST /api/tasks/22/attachment

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:49507/api/tasks/22/attachment' '-H' "Authorization: Bearer $TOKEN" '-F' 'file=@/var/folders/pp/91f25qg95m1b3_4vjq23_38c0000gn/T/tasks-test-640f4e94ee22de9a/sample.png;type=image/png'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: aed745e0-424d-4536-9ad5-312e3aff130d
content-length: 223
date: Fri, 04 Dec 2026 23:03:10 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796425390,"attachment":"9acdf089-3951-43e7-b1c2-64001a4224c4.png","status":"done","priority":"high","createdAt":1796425390}
```

## GET attachment: exact binary round-trip

```sh
curl -sS -o download.png -w '%{http_code} %{size_download}' 'http://127.0.0.1:49507/api/tasks/22/attachment' -H "Authorization: Bearer $TOKEN"
```

```text
200 68
bytes identical to uploaded PNG: true
```

## POST /auth/login

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:49507/auth/login' '-H' 'content-type: application/json' '-d' '{"email":"admin@demo.example","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 3006236e-05ca-4374-9ead-f6ded8f3c45f
content-length: 173
date: Fri, 04 Dec 2026 23:03:10 GMT

{"token":"[REDACTED_TEMPORARY_TOKEN]"}
```

## GET /api/admin/users

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/api/admin/users' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: f4bf8eac-6b5e-4ed9-aedd-c3f91690b523
content-length: 162
date: Fri, 04 Dec 2026 23:03:10 GMT

[{"id":1,"email":"admin@demo.example","role":"admin"},{"id":2,"email":"student@demo.example","role":"user"},{"id":3,"email":"evidence@example.com","role":"user"}]
```

## GET /api/tasks?limit=101

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/api/tasks?limit=101' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 400 Bad Request
content-type: application/json
x-request-id: cc26efaf-a384-40ad-8883-69fc88f91e70
content-length: 159
date: Fri, 04 Dec 2026 23:03:10 GMT

{"error":"validation failed","issues":[{"path":["limit"],"message":"Too big: expected number to be <=100"}],"requestId":"cc26efaf-a384-40ad-8883-69fc88f91e70"}
```

## GET /api/admin/users

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/api/admin/users' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 403 Forbidden
content-type: application/json
x-request-id: f34d366e-c256-48d0-9a0a-dd52ed49318c
content-length: 84
date: Fri, 04 Dec 2026 23:03:10 GMT

{"error":"forbidden","issues":[],"requestId":"f34d366e-c256-48d0-9a0a-dd52ed49318c"}
```

## GET /missing

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:49507/missing'
```

```text
HTTP/1.1 404 Not Found
content-type: application/json
x-request-id: 98176778-741f-4dc6-b174-9ee0858b98a4
content-length: 84
date: Fri, 04 Dec 2026 23:03:10 GMT

{"error":"not found","issues":[],"requestId":"98176778-741f-4dc6-b174-9ee0858b98a4"}
```

## Public deployment: actual curl evidence (6 December 2026)

These commands express the actual curl requests recorded in public-gap-check.json. The
generated password and returned JWT are redacted; use your own disposable account and
login token to reproduce. Statuses and non-secret response fields are unchanged. The
capture used curl status output; the status labels below do not invent HTTP headers.

```text
Request: curl -sS -X GET 'https://mis233-assignment5-tasks-api.onrender.com/health'
Actual HTTP status: 200
Actual JSON response:
{
  "ok": true
}

Request: curl -sS -X GET 'https://mis233-assignment5-tasks-api.onrender.com/readyz'
Actual HTTP status: 200
Actual JSON response:
{
  "ready": true
}

Request: curl -sS -X POST 'https://mis233-assignment5-tasks-api.onrender.com/auth/register' -H 'content-type: application/json' -d '{"email": "audit-ec7b5819bc6b@example.com", "password": "[REDACTED_GENERATED_PASSWORD]"}'
Actual HTTP status: 201
Actual JSON response:
{
  "id": 3,
  "email": "audit-ec7b5819bc6b@example.com"
}

Request: curl -sS -X POST 'https://mis233-assignment5-tasks-api.onrender.com/auth/login' -H 'content-type: application/json' -d '{"email": "audit-ec7b5819bc6b@example.com", "password": "[REDACTED_GENERATED_PASSWORD]"}'
Actual HTTP status: 200
Actual JSON response:
{
  "token": "[REDACTED]"
}

Request: curl -sS -X GET 'https://mis233-assignment5-tasks-api.onrender.com/api/tasks'
Actual HTTP status: 401
Actual JSON response:
{
  "error": "unauthorized",
  "issues": [],
  "requestId": "5c904114-60ef-490c-87b2-9b6d11403808"
}

Request: curl -sS -X GET 'https://mis233-assignment5-tasks-api.onrender.com/api/tasks?limit=101' -H "Authorization: Bearer $AUDIT_TOKEN"
Actual HTTP status: 400
Actual JSON response:
{
  "error": "validation failed",
  "issues": [
    {
      "path": [
        "limit"
      ],
      "message": "Too big: expected number to be <=100"
    }
  ],
  "requestId": "eeb9dd68-6bae-44c1-a83b-43178aec753d"
}
```
