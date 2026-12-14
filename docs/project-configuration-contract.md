# Project configuration contract

`validateProjectConfiguration(input, {role})` is the pure input-logic boundary
for `POST /api/projects`. It returns normalized configuration for the storage
adapter:

```js
{
  name,                 // trimmed, 1-80 characters
  domain,               // lowercase hostname with optional :1-65535 port
  network,              // 'testnet' by default, or 'mainnet'
  umamiWebsiteId?,      // lowercase canonical UUID, operator only
}
```

Names must be strings after trimming; arrays, booleans, blank values and names
over 80 characters are rejected. Domains are hostnames without a scheme,
path, query or credentials. DNS labels, `localhost`, IPv4 addresses and
optional ports from 1 through 65535 are accepted; malformed labels and
ambiguous values are rejected. Hostnames are lowercased. The optional Umami
website UUID is a canonical UUID. A non-operator attempting to supply a
non-empty binding receives status 403 with the existing ownership message;
malformed configuration receives status 400 with the existing generic message.

The validator does not check uniqueness, generate API keys, authorize project
ownership, or write a database row. The Express adapter retains those checks
and returns the existing 409 duplicate-site and 429 project-limit responses.
Errors never echo input values or secrets. A normalized fixture such as
`{name:'  Payments  ', domain:'Api.Example.TEST:443'}` returns
`{name:'Payments', domain:'api.example.test:443', network:'testnet'}`.

Umami website bindings are enforced by the existing schema initialization with
the partial unique expression index
`projects_umami_website_id_unique` on `lower(umami_website_id)`. The operator
precheck is only an early response; the insert constraint is authoritative, so
concurrent requests (including UUID case variants) produce one project and one
HTTP 409 response. If an existing database already contains case-insensitive
duplicates, initialization fails clearly and leaves all rows untouched; an
operator must resolve those rows deliberately before retrying. The application
does not delete, normalize, or select a winner automatically.

## Authorized settings updates

`buildProjectUpdate(current, input)` accepts only a non-empty sparse patch of
`name`, `domain`, and `network`. It reuses the same normalization and rejects
unknown fields, credentials, identity fields, `umamiWebsiteId`, empty values,
and malformed types. Omitted fields are not reset. `PATCH /api/projects/:id`
performs the existing access check, locks and rechecks the project row inside a
transaction, then updates only the validated columns. It returns the sanitized
project object and preserves owner, key, enrollment, Umami metadata and stored
metrics. An already linked Umami website blocks a canonical domain change with
409; changing only case to the same canonical domain is allowed. Authorization
and unknown-project responses remain 404.
