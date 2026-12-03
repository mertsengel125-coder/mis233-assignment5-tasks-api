# Final API: real curl evidence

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
