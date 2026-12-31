# Supabase Setup for The Last Lantern

1. **Create a Supabase project** at https://supabase.com/dashboard.
2. **Run the SQL migrations**:
   - Open **SQL Editor** in your Supabase dashboard and run [001_auth_and_cloud_saves.sql](migrations/001_auth_and_cloud_saves.sql).
   - For the System Admin Control Panel (`/admin`), also run [002_admin_panel.sql](migrations/002_admin_panel.sql) and [003_live_game_config.sql](migrations/003_live_game_config.sql) (global rates & feature rollout flags), then add your admin account to `public.admin_users`:
     ```sql
     insert into public.admin_users (user_id, role, notes)
     select id, 'superadmin', 'Primary admin'
     from auth.users
     where lower(email) = lower('your-admin-email@example.com')
     on conflict (user_id) do nothing;
     ```
   - For the player inbox and the admin Mail tab, also run [004_mail.sql](migrations/004_mail.sql).
   - For Redeem a Code and the superadmin Gift Codes tab, run [005_gift_codes.sql](migrations/005_gift_codes.sql) after Mail.
   - For Global Progress Wipe, Single-Account Progress Reset, and Wipe History in the Admin Panel, run [006_progress_reset.sql](migrations/006_progress_reset.sql) after Gift Codes.
   - For random class boxes, run [007_class_boxes.sql](migrations/007_class_boxes.sql) after Progress Reset.
3. **Configure Email Verification**:
   - Go to **Authentication → Providers → Email** and ensure **Confirm email** is enabled.
   - Go to **Authentication → URL Configuration**:
     - Set **Site URL** to your production web URL (e.g. `https://your-app.workers.dev`).
     - Add local dev (`http://localhost:5173`) and your production URL to **Redirect URLs**.
4. **Configure environment variables**:
   - Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_PUBLIC_SITE_URL`.
   - For Cloudflare Workers deployment, set the same `VITE_*` variables in your build environment.
