# Google Sign-In (tomorrow morning checklist)

App wiring is ready (`GoogleAuthButton`, `/auth/callback`, `NEXT_PUBLIC_GOOGLE_AUTH`).

## Supabase dashboard

1. Authentication → Providers → **Google** → Enable
2. Create OAuth client in Google Cloud Console (Web)
3. Authorized redirect URI:
   `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
4. Paste Client ID + Secret into Supabase Google provider
5. Authentication → URL configuration:
   - Site URL: production app origin
   - Redirect URLs include:
     - `http://localhost:3000/auth/callback`
     - `https://<your-domain>/auth/callback`

## App env

```env
NEXT_PUBLIC_GOOGLE_AUTH=true
```

Local `.env.local` and Vercel env. Restart `next dev` after changing.

## Verify

1. `/login` → Google button active (not “coming soon”)
2. Completes OAuth → lands on `/` with session
3. New Google users get `profiles.plan = FREE` except `nevzatkyak5@gmail.com` → PREMIUM
