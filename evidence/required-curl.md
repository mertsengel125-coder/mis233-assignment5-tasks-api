# Required API checkpoint: actual curl output

Captured from the session-auth checkpoint before bonuses. Demo credentials only.

```sh
'curl' '--silent' '--show-error' '--fail-with-body' '-X' 'GET' 'http://localhost:8000/health'
```

```json
{ "ok": true }
```

```sh
'curl' '--silent' '--show-error' '--fail-with-body' '-X' 'POST' 'http://localhost:8000/auth/register' '-H' 'content-type: application/json' '-d' '{"email":"checkpoint@example.com","password":"demoPass123"}'
```

```json
{ "id": 1, "email": "checkpoint@example.com" }
```

```sh
'curl' '--silent' '--show-error' '--fail-with-body' '-X' 'POST' 'http://localhost:8000/auth/login' '-H' 'content-type: application/json' '-d' '{"email":"checkpoint@example.com","password":"demoPass123"}'
```

```json
{ "token": "dad39e6b-7b13-4887-bd47-7ba3b2825809" }
```

```sh
'curl' '--silent' '--show-error' '--fail-with-body' '-X' 'POST' 'http://localhost:8000/api/tasks' '-H' 'content-type: application/json' '-d' '{"title":"Prepare MIS233 evidence"}' '-H' 'Authorization: Bearer dad39e6b-7b13-4887-bd47-7ba3b2825809'
```

```json
{
  "id": 1,
  "userId": 1,
  "title": "Prepare MIS233 evidence",
  "status": "todo",
  "priority": "medium",
  "createdAt": 1796284009
}
```

```sh
'curl' '--silent' '--show-error' '--fail-with-body' '-X' 'GET' 'http://localhost:8000/api/tasks' '-H' 'Authorization: Bearer dad39e6b-7b13-4887-bd47-7ba3b2825809'
```

```json
{
  "items": [
    {
      "id": 1,
      "userId": 1,
      "title": "Prepare MIS233 evidence",
      "status": "todo",
      "priority": "medium",
      "createdAt": 1796284009
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 1
}
```

```sh
'curl' '--silent' '--show-error' '--fail-with-body' '-X' 'GET' 'http://localhost:8000/api/tasks/1' '-H' 'Authorization: Bearer dad39e6b-7b13-4887-bd47-7ba3b2825809'
```

```json
{
  "id": 1,
  "userId": 1,
  "title": "Prepare MIS233 evidence",
  "status": "todo",
  "priority": "medium",
  "createdAt": 1796284009
}
```

```sh
'curl' '--silent' '--show-error' '--fail-with-body' '-X' 'PUT' 'http://localhost:8000/api/tasks/1' '-H' 'content-type: application/json' '-d' '{"title":"Prepare MIS233 evidence","status":"done","priority":"high"}' '-H' 'Authorization: Bearer dad39e6b-7b13-4887-bd47-7ba3b2825809'
```

```json
{
  "id": 1,
  "userId": 1,
  "title": "Prepare MIS233 evidence",
  "status": "done",
  "priority": "high",
  "createdAt": 1796284009
}
```

```sh
'curl' '--silent' '--show-error' '--fail-with-body' '-X' 'DELETE' 'http://localhost:8000/api/tasks/1' '-H' 'Authorization: Bearer dad39e6b-7b13-4887-bd47-7ba3b2825809'
```

```json
{ "ok": true }
```
