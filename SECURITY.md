# Security

This repository is public. **No credential is ever committed to it.**

## Where secrets live
* Google and Discord client secrets: the Supabase dashboard only.
* Database password and `sb_secret_` / `service_role` keys: never in this repository or the website.
* The project URL and `sb_publishable_` key are public. Access rules are enforced in `supabase/schema.sql`.

## Adding a new credential
1. Keep it on the server side (Supabase secrets, or repository **Secrets** for Actions).
2. Never give it a `VITE_` prefix: those values are published with the site.
3. Any new table needs row level security, explicit grants and a test in `tests/supabase.test.js`.

## If a secret leaks
Revoke or rotate it with the provider first. Deleting the commit is not enough.

## Reporting a problem
Use the repository's **Security** tab to report privately, not a public issue.
