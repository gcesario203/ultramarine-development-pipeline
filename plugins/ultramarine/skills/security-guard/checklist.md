# Security checklist

Each item says what to look for and what makes it a real finding. Without that second part it is a suspicion, or nothing. The codes are the OWASP Top 10:2025 (A) and API Security Top 10 2023 (API).

## General: every project

- **Secrets** (A07; A04 for a cryptographic key). Look for keys, passwords, tokens and connection strings in code, configuration, tests, images, CI files and logs, and for secret-like file names in the Git history. Search in a way that does not print the value. Finding: a literal value in a tracked file or an image, a tracked file that holds secrets, or a secret written to a log or a response. If it may be a placeholder, say so. A variable name, or an untracked `.env`, is not a finding. A leaked secret must be replaced; deleting it is not enough.
- **Exposed artifacts** (A02, API9). Look for what is served or shipped: `.git`, `.env`, backups, dumps, source maps, debug or test routes, API documentation, admin panels, old API versions. Finding: a route, static folder or build rule that delivers it, and what it reveals.
- **Injection** (A05). Look for outside text that joins a query (SQL, NoSQL, LDAP), a shell command, a path, a template, a header, a log line or `eval`. Finding: the value reaches the interpreter without parameters or an allowlist. A parameterized query is not a finding.
- **Cryptography** (A04). Look at how passwords are stored, how tokens are generated, and which data travels or rests in clear. Finding: a password with a fast or unsalted hash, a security token from a predictable generator, certificate checks turned off, or a homemade or obsolete algorithm protecting something. MD5 for a cache key is not a finding.
- **Dependencies and build** (A03, A08). Look for a missing lockfile, packages from unknown sources, scripts downloaded and run, CI actions on a movable tag, updates or serialized objects accepted without verification. Finding: outside code or data runs without an integrity check, or a version that the project's own audit output reports. An advisory recalled from memory, or a version that is only old, is a suspicion: name the audit command that would confirm it.
- **Errors and records** (A09, A10). Look at what happens when a check throws, and at what is logged. Finding: a failure that lets the request continue, a response with a stack trace or internals, or a login, permission change, money movement or deletion that leaves no record. Other actions without a record are not a finding.
- **Design** (A06, API6). Look for flows that can be repeated, skipped or automated: coupon, payment, booking, invitation, vote. Finding: a sequence of valid requests that gives someone more than the rule allows.

## API

- **Identity from the client** (A01, API1). Look for user, tenant, role, price or status read from the body, query, header or an unsigned cookie. Finding: the server uses it to decide who acts or whose data changes, when the session already knows. An administrator's route that names another user is not a finding if the role is checked.
- **Other people's objects, IDOR or BOLA** (A01, API1). For every ID that arrives, look for the ownership check, in reading, changing, deleting, exporting, files and nested objects. Finding: a query or service that uses the ID without the owner or tenant, reachable by a common user. An ID that is hard to guess is not a check.
- **Roles** (A01, API5). Compare each administrative or sensitive route with its siblings. Finding: the check is missing on the server, exists only on the screen, or trusts a role the client can change.
- **Mass assignment and excess data** (API3). Look for a whole body copied into a record, and a whole record returned. Finding: a named field that the user should not set, such as `role` or `balance`, or should not see, such as a password hash.
- **Tokens and sessions** (A07, API2). Look at signature, algorithm, expiry, audience, storage, rotation and revocation. Finding: a token accepted without verified signature or expiry, a session that stays valid on the server after logout or password change, or a session ID that does not change at login. A short-lived access token with a refresh token that can be revoked is not a finding.
- **E-mail change, password and reset** (A07, API2). Look for the current password or a new confirmation before changing e-mail or password, and at the reset link: random, short-lived, single use, tied to the account. Finding: a stolen session or a guessed, reused or redirected link becomes the whole account, or the answer tells whether an account exists.
- **Upload** (A01, A05). Look at size, type by content, name, destination and how the file is served. Finding: the sender chooses the path, an active file such as HTML or SVG opens on the application's origin, a file can run on the server, or private files open without a check.
- **CORS** (A02, API8). Finding: any origin is reflected or accepted together with credentials, or an allowlist can be fooled by a suffix or prefix. `*` on a public API without credentials is not a finding.
- **CSRF** (A01). Applies only when the browser sends the credential by itself, as with cookies. Finding: a request that changes state and has no token, origin check or `SameSite` that covers it. A token in the `Authorization` header is not exposed to CSRF.
- **Rate limit and consumption** (A07, API4). Look at login, reset, codes, sending of messages, search, export, page size, body size. Finding: a login or a short code without a limit per account or per code in the application, whatever the proxy does, because an attacker changes address. For other routes, repetition that costs money or exhausts the service without a limit in code or in the proxy file; if the repository points to a proxy that is not in it, it is a suspicion.
- **Requests made by the server, SSRF** (API7, A01). Look for URLs, hosts or redirects that come from outside. Finding: the user chooses the destination and can reach the internal network or cloud metadata.
- **Answers from other systems** (API10). Look at webhooks and integrations. Finding: a webhook without a verified signature, or outside data stored or executed without validation.

## Frontend

- **Hidden is not protected** (A01, API5). For each button, route or field that is hidden, disabled or validated on the screen, open the endpoint. Finding: the server accepts it anyway; cite both files and report it as one flaw. If the server refuses, there is no finding.
- **XSS** (A05). Look for `innerHTML`, `dangerouslySetInnerHTML`, `v-html`, templates without escaping, Markdown turned into HTML, and links with a `javascript:` address. Finding: text that another person can write, or that comes from the address of a link, arrives there without sanitizing. Text put in by the framework's normal binding is not a finding.
- **Browser storage** (A04, A07). Look at `localStorage`, `sessionStorage`, IndexedDB and cookies without `HttpOnly`. Finding: a session token that a script can read, or personal data still there after logout. LOW without an XSS that reaches it.
- **Public variables** (A02). Look at `NEXT_PUBLIC_`, `VITE_`, `REACT_APP_` and values fixed at build time. Finding: a secret that goes to the browser. A key made to be public, such as a publishable key, is not a finding.
- **Cache after logout** (A01, A02). Look at `Cache-Control` on private answers, the service worker, state kept in memory or on disk, and the back button. Finding: the next person on the device, or a shared cache, sees private data.
- **Redirects and messages** (A01). Look for a return address taken from the URL and `postMessage` without checking the origin. Finding: another site receives a token or makes the page act.

## Infrastructure

- **Containers** (A02). Look for a process running as root, a secret in an image layer or build argument, the Docker socket mounted, privileged mode, and database or admin ports published. Finding: the line, and what someone gains from it. Root alone, with no other path, is LOW.
- **Proxy** (A02, API8). Look at headers the application trusts, such as `X-Forwarded-For` or a user header, at routes that bypass authentication, at TLS, and at security headers. Finding: the client can send a trusted header that the proxy does not overwrite, or a private route is reachable directly.
- **Cloud and CI** (A02, A08). Look for public buckets, wide permissions, and pipelines that give secrets to code from an outside pull request. Finding: the permission and who can use it.
- **Environments** (A02). Look for debug mode, default accounts and test data that production also loads. Finding: the production configuration that turns them on.
