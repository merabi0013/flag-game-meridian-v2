# Setting up accounts with Supabase

Without this the game runs in guest mode. With it you get Google and Discord
sign-in, saved history, global leaderboards and the admin panel.

## 1. Create the project
On https://supabase.com create a new project and pick a nearby region.
Keep the database password somewhere private.

## 2. Create the database
Open **SQL Editor**, paste all of [`supabase/schema.sql`](supabase/schema.sql), press **Run**.

## 3. Allow your site
**Authentication → URL Configuration**
- Site URL: `https://merabi0013.github.io/flag-game-meridian-v2/`
- Redirect URLs: `https://merabi0013.github.io/flag-game-meridian-v2/**`
  (add `http://localhost:5173/**` only while developing)

## 4. Sign-in providers
Under **Authentication → Sign In / Providers**, open each provider. It shows a
callback URL like `https://<project-ref>.supabase.co/auth/v1/callback`.

- **Google:** in Google Cloud Console → Credentials, create an OAuth client of
  type *Web application*. Add the callback URL under *Authorized redirect URIs*.
- **Discord:** in the Discord Developer Portal, create an application and add the
  callback URL under *OAuth2 → Redirects*.

Paste each client ID and client secret into the Supabase provider page, and
nowhere else.

## 5. Connect the website
In GitHub: **Settings → Secrets and variables → Actions → Variables**, add

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | the `sb_publishable_...` key |

Both are public by design. **Never** use the `sb_secret_...` or `service_role`
key: it bypasses every rule. Then run the deploy workflow (or push).

## 6. Make yourself administrator
Sign in once on the site, then run in the SQL Editor:

```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'you@example.com');
```

## Good to know
- Free projects are paused after a week with little database activity. Restore
  from the Supabase dashboard.
- Scores are computed in the browser. The database rejects impossible values,
  but a determined player can still cheat.
