# Security

This repository is public. **No credential is ever committed to it.**

## Where secrets live
* Locally: `server/.env` (ignored by git).
* In production: the hosting provider's environment variable settings.
* For GitHub Actions: repository **Secrets**, never Variables or workflow files.

Secrets: `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_SECRET`. Keep `ADMIN_EMAILS` and the
database (it holds players' emails) private too.

## Adding a new credential
1. Read it from `process.env` in `server/` only.
2. Add its name, with an empty value, to `server/.env.example`.
3. Never give it a `VITE_` prefix: those values are published with the site.
4. Never give it a default value in code.

## If a secret leaks
Revoke or rotate it with the provider first. Deleting the commit is not enough.

## Reporting a problem
Use the repository's **Security** tab to report privately, not a public issue.
