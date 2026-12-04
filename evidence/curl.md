# Final API: real curl evidence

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
