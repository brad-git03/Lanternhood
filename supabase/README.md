# Supabase Setup for The Last Lantern

1. **Create a Supabase project** at https://supabase.com/dashboard.
2. **Run the SQL migration**:
   - Open **SQL Editor** in your Supabase dashboard and run [001_auth_and_cloud_saves.sql](migrations/001_auth_and_cloud_saves.sql).
3. **Configure Email Verification**:
   - Go to **Authentication → Providers → Email** and ensure **Confirm email** is enabled.
   - Go to **Authentication → URL Configuration**:
     - Set **Site URL** to your production web URL (e.g. `https://your-app.workers.dev`).
     - Add local dev (`http://localhost:5173`) and your production URL to **Redirect URLs**.
4. **Configure environment variables**:
   - Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_PUBLIC_SITE_URL`.
   - For Cloudflare Workers deployment, set the same `VITE_*` variables in your build environment.
