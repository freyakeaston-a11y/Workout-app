# Pulse

A social workout tracker for you and your friends, built as a phone web app. You add it to your home screen and it works like a normal app.

- **Feed** (home): what everyone you follow is doing today, their workouts, runs, swims and meals, with level-ups when someone beats a personal best. React and comment on anything.
- **Notifications**: tap the bell next to a friend to get a phone notification whenever they post.
- **Log**: your own workouts ("Arms", "Legs"…) with exercises, sets, reps and weight. Every exercise keeps its history, a progress chart and a goal you set.
- **Run**: distance, time, splits per km, where you ran, and a photo of your route.
- **Swim**: pool length, number of lengths and time.
- **Food**: photo of breakfast, lunch or dinner, macros and a note. Don't know the macros? Tap **Estimate for me** and AI fills them in from the photo.
- **Week**: plan which workout you'll do on which day, and see your friends' weeks.
- **Sleep and steps**: pulled from your Apple Watch or Oura ring through athletedata, or added by hand.
- **Privacy**: anything can be marked **Only me**. People have to accept your follow request before you see their posts.

Units are kg and km.

---

## Setting it up (about 30 minutes, no coding)

You'll create four free accounts and copy a few keys between them. Keep a notes file open to paste keys into as you go.

### 1. Supabase (accounts, data and photos)

1. Go to [supabase.com](https://supabase.com), sign up and click **New project**. Pick any name and a strong database password. Choose the region closest to you.
2. When it's ready, open **SQL Editor** in the left menu, click **New query**, paste everything from [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql), and click **Run**. You should see "Success". Then click **New query** again, paste everything from [`supabase/migrations/0002_grants.sql`](supabase/migrations/0002_grants.sql), and click **Run** (this lets the app read and save its data). Do the same once more with [`supabase/migrations/0003_macros_sharing_health.sql`](supabase/migrations/0003_macros_sharing_health.sql) (macro tracker, saved meals, sharing workouts, sleep stages). Then [`supabase/migrations/0004_split_muscles.sql`](supabase/migrations/0004_split_muscles.sql) (four-day split, muscle groups). Then [`supabase/migrations/0005_device_workouts_links.sql`](supabase/migrations/0005_device_workouts_links.sql) (Oura workouts, share links). Then [`supabase/migrations/0006_dashboard_privacy_activities.sql`](supabase/migrations/0006_dashboard_privacy_activities.sql) (scores, water, health issues, activities, per-person privacy, archiving, copying weeks). Then [`supabase/migrations/0007_fibre.sql`](supabase/migrations/0007_fibre.sql) (fibre). Then [`supabase/migrations/0008_planner_checkins_goals.sql`](supabase/migrations/0008_planner_checkins_goals.sql) (check-ins, goals, life reminders, week modes). Then [`supabase/migrations/0009_calendar.sql`](supabase/migrations/0009_calendar.sql) (Apple Calendar and Time to self). Then [`supabase/migrations/0010_meals_shopping.sql`](supabase/migrations/0010_meals_shopping.sql) (meal suggestions, ingredients, shopping list). Then [`supabase/migrations/0011_daily_inputs.sql`](supabase/migrations/0011_daily_inputs.sql) (more inputs and how you feel). Then [`supabase/migrations/0012_battle_goal.sql`](supabase/migrations/0012_battle_goal.sql) (Battle, quick add buttons, health goal). Then [`supabase/migrations/0013_equipment.sql`](supabase/migrations/0013_equipment.sql) (barbell or dumbbell). Each file is safe to run again.
3. Now copy three values **out of** Supabase into your notes file. You don't paste anything back into Supabase: these go into Vercel in step 4.
   - Click **Connect** at the top of the page and copy the **Project URL** (it looks like `https://abcdefgh.supabase.co`) → this is `NEXT_PUBLIC_SUPABASE_URL`
   - Go to **Project Settings → API Keys**. Copy the **publishable** key (starts with `sb_publishable_`) → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - On the same page, copy the **secret** key (starts with `sb_secret_`; click to reveal it, or create one if there isn't one) → `SUPABASE_SERVICE_ROLE_KEY`. Keep this one secret.
   - If you see a **Legacy** tab with `anon` and `service_role` keys instead, those work too: `anon` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `service_role` → `SUPABASE_SERVICE_ROLE_KEY`.
4. Optional but easier: **Authentication → Sign In / Providers → Email**, turn off **Confirm email** so people can sign in straight away.

### 2. Anthropic (food macro estimates)

1. Go to [console.anthropic.com](https://console.anthropic.com), sign up and add a little credit (5 dollars lasts a long time).
2. **API keys → Create key**. Copy it → `ANTHROPIC_API_KEY`.

Each food estimate costs about one cent. Each sleep sync costs a fraction of a cent.

### 3. Push notification keys

You need a pair of "VAPID" keys. If you have a computer with Node installed, run `npm run vapid` in this folder. Otherwise ask Claude to generate a pair for you. Copy:
- Public key → `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- Private key → `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` → `mailto:` followed by your email

Also make up a long random password for `CRON_SECRET`.

### 4. Vercel (puts the app online)

1. Go to [vercel.com](https://vercel.com) and sign up with your GitHub account.
2. Click **Add New → Project**, pick the **workout-app** repository and click **Import**.
3. Open **Environment Variables** and add every key from your notes (the full list is in [`.env.example`](.env.example)). For `NEXT_PUBLIC_APP_URL`, leave it out for now (the app uses its Vercel address automatically).
4. Click **Deploy**. When it finishes, copy your app's address (like `https://workout-app-xyz.vercel.app`).
5. Go to **Settings → Environment Variables**, set `NEXT_PUBLIC_APP_URL` to that address, then **Deployments → ⋯ → Redeploy**.
6. Back in Supabase, **Authentication → URL Configuration**: set **Site URL** to the same address.

### 5. Put it on your phone

1. Open your app's address in **Safari** on your iPhone.
2. Tap **Share → Add to Home Screen**.
3. Open Pulse from the home screen and create your account.
4. Go to **Me → Phone notifications → Turn on**. (On iPhone this only works from the home screen icon.)

### 6. Connect your Apple Watch or Oura ring

Pulse gets sleep and steps from [athletedata](https://www.athletedata.health), which links Apple Health, Oura, Garmin, WHOOP and others. athletedata is a paid service with a 7-day free trial.

1. Sign up at [athletedata.health](https://www.athletedata.health) and link your Oura ring and/or Apple Health there, following their instructions.
2. In Pulse, go to **Me → Sleep and steps → Connect athletedata**, sign in, and approve.
3. Pulse pulls the last two weeks straight away, then syncs every morning (around 6 AM New York time). Tap the refresh button any time to sync now.

Each person connects their own athletedata account. If you'd rather not use athletedata, you can type sleep and steps in on the same screen.

### 7. Add your friends

Go to **Friends → Share** and send the invite. Once they've signed up:
1. They search for your username and tap **Follow**.
2. You accept on the Friends tab, then tap **Follow back** so you see their posts too.
3. Tap the bell next to anyone you want notifications for.

---

## For developers

Next.js 15 (App Router) + Supabase (Postgres with row level security, auth, storage) + Tailwind 4. Server actions in `src/app/actions`. Privacy is enforced in the database (`supabase/migrations/0001_init.sql`): posts are visible to the owner and accepted followers unless marked private.

- **Macro estimates**: `src/app/actions/macros.ts`, Claude (`claude-opus-5-5`) with structured output. A server-side fallback model is enabled in case a request is declined.
- **athletedata**: `src/lib/athletedata.ts`. athletedata is an MCP server, so the app is an MCP client: OAuth 2.1 with PKCE and dynamic client registration, then it calls the sleep and step tools and uses Claude to turn their text output into rows in `daily_health`. Tokens live in the `integrations` table, which only the service role can read.
- **Push**: Web Push with VAPID (`src/lib/notify.ts`, `public/sw.js`).
- **Cron**: `vercel.json` calls `/api/cron/health` daily.

```bash
cp .env.example .env.local   # fill it in
npm install
npm run dev
```
