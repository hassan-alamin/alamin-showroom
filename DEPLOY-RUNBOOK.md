# نشر الموقع مجانًا — Render + Supabase
### Deployment runbook: click-by-click, in the order the clicks happen

Three free accounts, one email. No card, nothing paid.

| # | Account | Why |
|---|---------|-----|
| 1 | GitHub | holds the code; Render and Supabase both sign in with it |
| 2 | Supabase | Postgres database + image storage |
| 3 | Render | runs the Node app and gives the public link |

**Short Arabic note you can forward to Hassan:**

> عشان الموقع يطلع على النت ببلاش محتاج ٣ حسابات مجانية بنفس الإيميل (GitHub وSupabase وRender)، وأنا هعمل كل الخطوات. هتوصلك رسايل تأكيد على الإيميل تفتحها، وفي الآخر هتطلعلك كلمة سر للوحة التحكم ولينك الموقع.

---

## Part A — GitHub (the code lives here)

**1.** Open `https://github.com/signup`
- Email: Hassan's email
- Password: any strong password (write it down)
- Username: e.g. `hassan-alamin`
- Solve the puzzle, then type the **6-digit code** GitHub emails you.

**2.** Go to `https://github.com/new`
- Repository name: `alamin-showroom`
- Visibility: **Public**
- Leave "Add a README" unchecked → **Create repository**

**3.** On the empty repo page click **"uploading an existing file"**.

**4.** Unzip `alamin-app-render-supabase.zip` on the computer, open the `alamin-app` folder, select **everything inside it** (`app.js`, `config.js`, `db.js`, `lib`, `public`, `scripts`, `views`, `package.json`, `render.yaml`, …) and drag it into the browser window. Wait for all files to list, then **Commit changes**.

> The repo root must show `package.json` directly. If you see a folder `alamin-app` instead, you dragged the folder itself: delete it and drag the files inside it.

---

## Part B — Supabase (database + images)

**5.** `https://supabase.com/dashboard` → **Sign in with GitHub** → Authorize.

**6.** **New project**
- Organization: your default one
- Project name: `alamin`
- Database Password: click **Generate**, then **copy it somewhere safe** (you need it in step 10)
- Region: **Central EU (Frankfurt)**
- Plan: **Free** → **Create new project**
- Wait 1–2 minutes until the project is ready.

**7.** Left menu → **Storage** → **New bucket**
- Bucket name: `product-images`
- **Public bucket: ON**
- **Create bucket**

**8.** **Connect** (button at the top of the dashboard) → copy the **Project URL**, it looks like `https://abcdefghijkl.supabase.co`

**9.** **Settings → API Keys** → tab **"Publishable and secret API keys"** → copy the **secret key**, it starts with `sb_secret_`
*(If the project only shows legacy keys, copy `service_role` instead — the app accepts either.)*

**10.** **Connect** → choose **Session pooler** → copy the connection string and replace `[YOUR-PASSWORD]` with the database password from step 6:

```
postgresql://postgres.abcdefghijkl:YOUR-DB-PASSWORD@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
```

> Session pooler, port **5432** — not the direct connection (Render can't reach IPv6) and not the 6543 transaction pooler.

**Values you should now have:**

| Value | Looks like |
|---|---|
| Project URL | `https://abcdefghijkl.supabase.co` |
| Secret key | `sb_secret_xxxxxxxxxxxx` |
| Session-pooler URL | `postgresql://postgres.abcdefghijkl:…@aws-0-eu-central-1.pooler.supabase.com:5432/postgres` |

---

## Part C — Render (runs the app)

**11.** `https://dashboard.render.com` → **Sign in with GitHub** → Authorize.

**12.** **New +** → **Web Service** → pick the `alamin-showroom` repository.

**13.** Fill the form exactly:

| Field | Value |
|---|---|
| Name | `alamin-showroom` (if taken, `alamin-showroom-eg`) |
| Language | `Node` |
| Branch | `main` |
| Root Directory | *(leave empty)* |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Instance Type | `Free` |
| Region | `Frankfurt (EU Central)` |

**14.** Open **Advanced** → set **Health Check Path** to `/healthz`.

**15.** Still in Advanced → **Environment Variables** → use **"Add from .env"** and paste this block, replacing the three `PASTE_…` values from Part B:

```
NODE_ENV=production
DATABASE_URL=PASTE_SESSION_POOLER_URL
SUPABASE_URL=PASTE_PROJECT_URL
SUPABASE_SECRET_KEY=PASTE_SECRET_KEY
SUPABASE_BUCKET=product-images
SESSION_SECRET=IdcZmQN8h9oI8817YE4ZgU0OB5pnjC0Sin3rAgZ9EtaSb6Gi
ADMIN_USER=admin
ADMIN_PASSWORD=Alamin#Souq2026
```

**16.** **Deploy Web Service** → watch **Logs** until you see:

```
[db] تم إنشاء حساب الأدمن: admin
[db] تم إدخال 3 منتجات تجريبية
[alamin] شغال على http://localhost:10000
[alamin] الصور: Supabase Storage (product-images)
```

and the badge turns **Live** (first build ≈ 2–4 minutes).

**17.** Open the URL at the top of the page: `https://alamin-showroom.onrender.com`

---

## Part D — Check it works (2 minutes)

**18.** Storefront: the home page shows the shop name, the three sample products with condition badges, and the WhatsApp button.

**19.** Admin: `https://alamin-showroom.onrender.com/admin` → `admin` / `Alamin#Souq2026`
- Add a product with a photo → it must appear on the storefront.
- Edit it, hide it (it disappears from the store), delete it.
- If the photo shows up, Supabase Storage is working.

**20.** Tell Hassan the link and the admin password. He can delete the 3 sample products and add the real ones from his phone.

---

## Part E — afterwards

**Change the admin password:** Render → the service → **Environment** → edit `ADMIN_PASSWORD` → **Save** (it redeploys; if it doesn't, **Manual Deploy → Deploy latest commit**). The app writes the new password to the database on every boot, so the env var is the source of truth.

**Store facts** (name, phones, branches, hours, delivery note, categories) stay in `config.js` — edit the file on GitHub (pencil icon → Commit) and Render redeploys automatically.

**Free-tier limits, plainly:**
- The site **sleeps after 15 minutes** with no visitors; the next visit takes up to a minute to load. Fine for sharing and testing, not for a busy shop.
- Supabase **pauses a free project after ~7 quiet days** → the site shows an error until you open the Supabase dashboard and click **Resume project**. A few visits a day keeps it awake.
- Limits: 500 MB database, 1 GB images, 750 instance-hours/month (one always-awake service uses almost all of them).
- Free subdomain only (`.onrender.com`), no `alamin.com` — that needs a domain + paid hosting (~EGP 233/month, the earlier quote).
- The repo is public, so the code is readable by anyone. No passwords or keys are in it — they live in Render's environment variables.

**If something goes wrong:**

| Symptom | Cause | Fix |
|---|---|---|
| Build fails: "no such file package.json" | files were uploaded inside a folder | repo root must contain `package.json` |
| Log: `ADMIN_PASSWORD مش موجود` | env var missing | add it in Environment |
| Log: `DATABASE_URL مش موجود` | env var missing | paste the session-pooler string |
| Log: `connect ECONNREFUSED` / `ETIMEDOUT` on 5432 | direct connection string used | use **Session pooler** (port 5432) |
| Log: `SUPABASE_URL و SUPABASE_SECRET_KEY مش موجودين` | storage keys missing | add both env vars |
| Login bounces back to the login page | cookies blocked | the site must be opened over `https://` (Render gives that) |
| Images 404 after upload | bucket not public | Storage → `product-images` → make it public |
| Site error after a week of silence | Supabase paused the project | dashboard → **Resume project** |
