# Deploy Finance Tracker (frontend + backend)

## Live URLs

| Part | Host |
|------|------|
| Frontend | https://harpreetsingh79005.github.io/Finance-Tracker/ |
| Backend API | Your Railway public URL (see below) |

## 1. Backend on Railway

1. Open https://railway.app and sign in with GitHub.
2. **New Project** → **Deploy from GitHub repo** → select **Finance-Tracker**.
3. Click the new service → **Settings** → **Root Directory** → `backend` → Save.
4. **Variables** → add (from Railway MySQL plugin or your existing DB):

   | Variable | Example |
   |----------|---------|
   | `DB_HOST` | `xxxx.proxy.rlwy.net` |
   | `DB_PORT` | `49751` |
   | `DB_USER` | `root` |
   | `DB_PASSWORD` | *(from Railway MySQL)* |
   | `DB_NAME` | `railway` |
   | `DB_SSL` | `true` |
   | `JWT_SECRET` | long random string |
   | `FRONTEND_URL` | `https://harpreetsingh79005.github.io` |
   | `PORT` | `5000` |

5. **Settings** → **Networking** → **Generate Domain** → copy URL (e.g. `https://finance-tracker-production.up.railway.app`).
6. Test: open `https://YOUR-RAILWAY-URL/api/health` — should show `{"ok":true,...}`.

### MySQL on Railway (if you need a new database)

1. In the project → **+ New** → **Database** → **MySQL**.
2. Click MySQL service → **Connect** → copy variables into the backend service above.

## 2. Connect frontend to backend

1. GitHub repo → **Settings** → **Secrets and variables** → **Actions** → **Variables**.
2. Add **Repository variable**:
   - Name: `VITE_API_URL`
   - Value: your Railway URL (no trailing slash)
3. **Actions** → **Deploy frontend (GitHub Pages)** → **Run workflow**.

Wait for green checkmark, then hard-refresh the site.

## 3. Demo login (for visitors)

After deploy, anyone can try:

- Email: `demo@finance.com`
- Password: `password123`

Or sign up with a new account — data is stored per user in MySQL.

## Local development

```bash
npm run dev:all
```

Frontend: http://localhost:5173/Finance-Tracker/  
API: http://localhost:5000
