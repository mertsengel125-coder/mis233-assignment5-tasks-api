# Final API: real curl evidence

Arif Mert Şengel — 2024501012

Captured: 2026-12-03T17:12:02.958Z. Disposable test database. Token and password values
are deliberately redacted; statuses and non-secret output are unchanged.

## GET /health

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/health'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: e0490602-b4d0-494a-8b02-daeede712055
content-length: 11
date: Thu, 03 Dec 2026 17:12:02 GMT

{"ok":true}
```

## GET /healthz

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/healthz'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 07af3ae4-19c5-4261-8e8d-528f1f0f36fa
content-length: 11
date: Thu, 03 Dec 2026 17:12:02 GMT

{"ok":true}
```

## GET /readyz

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/readyz'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 0497c4b6-49bf-4e57-8ec8-95a7706d25d2
content-length: 14
date: Thu, 03 Dec 2026 17:12:02 GMT

{"ready":true}
```

## POST /auth/register

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:57296/auth/register' '-H' 'content-type: application/json' '-d' '{"email":"evidence@example.com","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 201 Created
content-type: application/json
x-request-id: b0a82e8a-1702-46f5-b481-8c4aa9b40e43
content-length: 39
date: Thu, 03 Dec 2026 17:12:02 GMT

{"id":3,"email":"evidence@example.com"}
```

## POST /auth/login

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:57296/auth/login' '-H' 'content-type: application/json' '-d' '{"email":"evidence@example.com","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 1cef318c-bb62-44f2-a1cf-82791504bdff
content-length: 172
date: Thu, 03 Dec 2026 17:12:02 GMT

{"token":"[REDACTED_TEMPORARY_TOKEN]"}
```

## POST /api/tasks

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:57296/api/tasks' '-H' 'content-type: application/json' '-d' '{"title":"Finish MIS233 evidence","dueDate":1796428800}' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 201 Created
content-type: application/json
x-request-id: 2affdf19-0994-4705-9f78-09e0a1357e36
content-length: 187
date: Thu, 03 Dec 2026 17:12:02 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796317923}
```

## GET /api/tasks?page=1&limit=2

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/api/tasks?page=1&limit=2' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: e6691530-f75c-40d0-881c-93b5a04c879b
content-length: 406
date: Thu, 03 Dec 2026 17:12:02 GMT

{"items":[{"id":21,"userId":3,"title":"Welcome to MIS233!","dueDate":null,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796317923},{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796317923}],"page":1,"limit":2,"total":2}
```

## GET /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: b7880c15-b1c6-47e1-a937-757e8998206c
content-length: 187
date: Thu, 03 Dec 2026 17:12:02 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":1796428800,"deletedAt":null,"completedAt":null,"attachment":null,"status":"todo","priority":"medium","createdAt":1796317923}
```

## PUT /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'PUT' 'http://127.0.0.1:57296/api/tasks/22' '-H' 'content-type: application/json' '-d' '{"title":"Finish MIS233 evidence","status":"done","priority":"high"}' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 741301ff-2ee2-402d-aab3-61bf345f45db
content-length: 185
date: Thu, 03 Dec 2026 17:12:02 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796317923,"attachment":null,"status":"done","priority":"high","createdAt":1796317923}
```

## GET /api/me/summary

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/api/me/summary' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: bad88f4d-3857-4e4b-b086-44a3e6eb27e6
content-length: 35
date: Thu, 03 Dec 2026 17:12:02 GMT

{"todo":1,"in-progress":0,"done":1}
```

## DELETE /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'DELETE' 'http://127.0.0.1:57296/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 7e67f003-13e3-4bb0-9c6c-5382ed9b3c42
content-length: 11
date: Thu, 03 Dec 2026 17:12:02 GMT

{"ok":true}
```

## GET /api/tasks/22

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/api/tasks/22' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 404 Not Found
content-type: application/json
x-request-id: 9e565f54-e43f-42bd-a56a-e874d66686e0
content-length: 84
date: Thu, 03 Dec 2026 17:12:02 GMT

{"error":"not found","issues":[],"requestId":"9e565f54-e43f-42bd-a56a-e874d66686e0"}
```

## POST /api/tasks/22/restore

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:57296/api/tasks/22/restore' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 54df695a-433b-4fc4-a77f-26850679442d
content-length: 185
date: Thu, 03 Dec 2026 17:12:02 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796317923,"attachment":null,"status":"done","priority":"high","createdAt":1796317923}
```

## POST /api/tasks/22/attachment

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:57296/api/tasks/22/attachment' '-H' "Authorization: Bearer $TOKEN" '-F' 'file=@/var/folders/pp/91f25qg95m1b3_4vjq23_38c0000gn/T/tasks-test-9fd10004108b92b9/sample.png;type=image/png'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 79bf31b2-664a-45c0-882f-15d74084a933
content-length: 223
date: Thu, 03 Dec 2026 17:12:02 GMT

{"id":22,"userId":3,"title":"Finish MIS233 evidence","dueDate":null,"deletedAt":null,"completedAt":1796317923,"attachment":"13c8457e-c0ad-460b-9bad-286937126746.png","status":"done","priority":"high","createdAt":1796317923}
```

## GET attachment: exact binary round-trip

```sh
curl -sS -o download.png -w '%{http_code} %{size_download}' 'http://127.0.0.1:57296/api/tasks/22/attachment' -H "Authorization: Bearer $TOKEN"
```

```text
200 68
bytes identical to uploaded PNG: true
```

## POST /auth/login

```sh
curl '--silent' '--show-error' '-i' '-X' 'POST' 'http://127.0.0.1:57296/auth/login' '-H' 'content-type: application/json' '-d' '{"email":"admin@demo.example","password":"[REDACTED_DEMO_PASSWORD]"}'
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: ed67864b-6797-4e2b-a201-da1c6810e521
content-length: 173
date: Thu, 03 Dec 2026 17:12:02 GMT

{"token":"[REDACTED_TEMPORARY_TOKEN]"}
```

## GET /api/admin/users

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/api/admin/users' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 200 OK
content-type: application/json
x-request-id: 27f3b4b7-5187-423a-9b23-6bc79818da73
content-length: 162
date: Thu, 03 Dec 2026 17:12:02 GMT

[{"id":1,"email":"admin@demo.example","role":"admin"},{"id":2,"email":"student@demo.example","role":"user"},{"id":3,"email":"evidence@example.com","role":"user"}]
```

## GET /api/tasks?limit=101

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/api/tasks?limit=101' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 400 Bad Request
content-type: application/json
x-request-id: d82fdd50-3415-4c27-92bf-1110e7bb1d9c
content-length: 159
date: Thu, 03 Dec 2026 17:12:02 GMT

{"error":"validation failed","issues":[{"path":["limit"],"message":"Too big: expected number to be <=100"}],"requestId":"d82fdd50-3415-4c27-92bf-1110e7bb1d9c"}
```

## GET /api/admin/users

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/api/admin/users' '-H' "Authorization: Bearer $TOKEN"
```

```text
HTTP/1.1 403 Forbidden
content-type: application/json
x-request-id: 2f2e4392-3326-4860-b399-ac7750c5392f
content-length: 84
date: Thu, 03 Dec 2026 17:12:02 GMT

{"error":"forbidden","issues":[],"requestId":"2f2e4392-3326-4860-b399-ac7750c5392f"}
```

## GET /missing

```sh
curl '--silent' '--show-error' '-i' '-X' 'GET' 'http://127.0.0.1:57296/missing'
```

```text
HTTP/1.1 404 Not Found
content-type: application/json
x-request-id: f0c7c116-9ade-4aad-84c3-c79199e8c744
content-length: 84
date: Thu, 03 Dec 2026 17:12:02 GMT

{"error":"not found","issues":[],"requestId":"f0c7c116-9ade-4aad-84c3-c79199e8c744"}
```
