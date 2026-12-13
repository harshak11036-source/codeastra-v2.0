# Deploying BriefReady on Vercel + Supabase

## Compatibility at a glance

| Piece | Platform | Status | Notes |
| --- | --- | --- | --- |
| React frontend | Vercel | Ready | `vercel.json` builds `frontend/dist`, adds SPA routing and security headers |
| PostgreSQL | Supabase | Ready | Sync SQLAlchemy/psycopg2 via the pooled `DATABASE_URL` with `?sslmode=require` |
| Audio storage | Supabase Storage | Ready | Enabled automatically when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set |
| FastAPI backend | Vercel | Not recommended as-is | AI calls can exceed function limits and per-instance state is not shared |
| FastAPI backend | Render / Railway / Fly / VM | Ready | `backend/Dockerfile` + `render.yaml` included |

Recommended split: **Vercel frontend + Supabase Postgres/Storage + backend on an
always-on container host**. The backend is a normal ASGI app, not a serverless
function.

---

## 1. Frontend on Vercel

1. Import the repository into Vercel.
2. Keep **Root Directory** as the repository root. `vercel.json` runs
   `npm --prefix frontend ci`, builds with `npm --prefix frontend run build`,
   and publishes `frontend/dist` with an SPA fallback.
3. Add the environment variable:

   | Name | Value |
   | --- | --- |
   | `VITE_API_URL` | `https://your-api-host.example.com` |

   Use the API origin only. Do not append `/api/v1`; the app adds it. Leave the
   variable unset only when the frontend and API share an origin.

4. Deploy. `VITE_API_URL` is compiled into the bundle, so changing it requires
   a redeploy.

If you prefer the Vercel dashboard's Root Directory = `frontend`, disable the
root `vercel.json` build settings and use Build Command `npm run build`, Output
Directory `dist`, plus the SPA rewrite.

### CORS

Set the backend's `FRONTEND_URL` to the frontend origin:

```env
FRONTEND_URL=https://your-app.vercel.app
```

Comma-separated values cover production and named preview deployments:

```env
FRONTEND_URL=https://your-app.vercel.app,https://your-app-git-main.vercel.app
```

For dynamic preview hostnames, use a regex instead of listing every URL:

```env
CORS_ORIGIN_REGEX=^https://your-app-.*\.vercel\.app$
```

Origins must include the scheme, have no trailing slash, and be HTTPS in
production.

---

## 2. Database on Supabase

1. Create a Supabase project.
2. Open **Project Settings → Database → Connection string**.
3. Copy a pooled connection string and append `?sslmode=require`.

Use the **Session pooler** (port `5432`) for the long-running backend:

```env
DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
```

The **Transaction pooler** (port `6543`) is only needed if you deliberately run
the API as serverless functions.

Recommended pool settings for a small instance:

```env
DATABASE_POOL_SIZE=5
DATABASE_MAX_OVERFLOW=5
```

Schema management:

- Alembic migrations are included in `backend/alembic/`.
- On a fresh database, apply migrations before the first request:

  ```bash
  cd backend
  alembic upgrade head
  ```

  or set `RUN_MIGRATIONS=true` on the backend host once. The app also uses a
  PostgreSQL advisory lock so concurrent instances do not race.
- `AUTO_CREATE_TABLES=true` remains the zero-setup local-development path.
  Set it to `false` in production and use migrations.
- If you already have tables from the prototype, take a backup first. Revision
  `20261211_0002` adds `profiles.token_version` and any missing query indexes
  idempotently, so `alembic upgrade head` upgrades an existing database without
  recreating it. The older `20261211_0001` baseline remains `checkfirst` and
  will not alter existing tables.

The app uses its own JWT auth (`profiles` table). Supabase Auth and RLS are not
used; the backend connects as the database owner.

---

## 3. Supabase Storage for voice uploads

Set these on the backend:

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
SUPABASE_STORAGE_BUCKET=briefready-uploads
```

When both values are present, `storage_service`:

- creates the private bucket on first upload if it does not exist,
- stores recordings under `<user-id>/<uuid>.<ext>`,
- reads/deletes them through the Supabase Storage API.

Keep the service-role key server-side only. Never expose it to the Vercel
frontend or commit it.

If Supabase Storage is not configured, uploads fall back to
`UPLOAD_STORAGE_PATH`. That requires a persistent disk on the backend host
(Render disks, a Railway volume, a Fly volume, or a VM volume). Without a disk,
files disappear on redeploy.

Uploads use short-lived signed URLs (`VOICE_UPLOAD_URL_EXPIRE_MINUTES`, default
60 minutes), so the browser never needs the service-role key.

---

## 4. Backend on Render / Railway / Fly / a VM

### Docker (recommended)

`backend/Dockerfile` runs the API with Uvicorn and proxy-header support:

```bash
docker build -t briefready-api backend
docker run --env-file .env -p 8000:8000 briefready-api
```

`render.yaml` is a ready blueprint for Render (Docker runtime, health check,
production defaults). Create a new Blueprint from the repository and fill in the
`sync: false` secrets.

### Native Python

- **Root directory:** `backend`
- **Build:** `pip install -r requirements.txt` (add `-r requirements-dev.txt`
  only if you need test/dev tools)
- **Release command:** `alembic upgrade head`
- **Start:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips '*'`
- **Python:** 3.12

### Required environment variables

```env
APP_ENV=production
DEBUG=false
SECRET_KEY=<at least 32 random characters>
ENCRYPTION_KEY=<Fernet key>
DATABASE_URL=<Supabase pooled URL with sslmode=require>
FRONTEND_URL=https://your-app.vercel.app
PUBLIC_API_URL=https://your-api-host.example.com
TRUST_PROXY_HEADERS=true
COOKIE_SECURE=true
AUTO_CREATE_TABLES=false
RUN_MIGRATIONS=false
```

`PUBLIC_API_URL` is optional but recommended behind proxies: it makes signed
upload URLs point at the public HTTPS origin. If omitted, the app derives the
origin from the request.

Generate secrets:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Optional server-wide AI keys (users can also add their own in Settings):

```env
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GOOGLE_API_KEY=
GROQ_API_KEY=
TOGETHER_API_KEY=
NVIDIA_API_KEY=
```

Voice transcription requires `GROQ_API_KEY` or `OPENAI_API_KEY` (server-wide or
saved per user). Everything else works without AI keys, including manual
transcript entry and requirement extraction from pasted text (extraction still
needs an AI provider key).

PDF export works without WeasyPrint's native libraries: the service falls back
to ReportLab. The Docker image intentionally skips the native Pango/Cairo stack;
install it if you want WeasyPrint's HTML-fidelity rendering.

---

## 5. Why the backend is not a drop-in Vercel deployment

- There is no `api/index.py` Python entrypoint or Vercel function config.
- AI extraction, generation, and chat calls can take 30–90 seconds, which can
  exceed serverless duration limits.
- Each function instance creates its own database pool. With Supabase this needs
  `DATABASE_POOL_SIZE=1`, `DATABASE_MAX_OVERFLOW=0`, and the transaction pooler.
- In-memory rate limiting and signed-upload state are per instance.
- Serverless filesystems are ephemeral; Supabase Storage solves that part, but
  the latency/duration issues remain.

A small always-on container is the correct deployment shape for this codebase.

---

## 6. Security and production defaults included

- Passwords are bcrypt-hashed; legacy `sha256_crypt` hashes are upgraded on the
  next successful login.
- Access and refresh tokens carry a token version. Changing a password revokes
  all existing sessions.
- The SPA authenticates with bearer tokens in `localStorage`. Auth cookies are
  `HttpOnly` + `Secure` with `SameSite=Lax` by default; set
  `COOKIE_SAMESITE=none` only if you deliberately need cross-site cookie auth.
- Auth endpoints have a stricter per-IP rate limit; other API routes have a
  general limit. Health checks are exempt.
- Upload slots are signed JWTs bound to one transcript and user, expire
  automatically, and can be used once.
- Upload size and audio MIME types are enforced server-side.
- `APP_ENV=production` refuses `DEBUG=true`, weak secrets, insecure cookies, and
  non-HTTPS CORS origins at startup. Localhost origins are development-only and
  are not added to the production allowlist.
- Responses include `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`, and HSTS in production.
- Vercel serves hashed assets with immutable caching and disables source maps.

---

## 7. Post-deploy verification

```bash
curl https://your-api-host.example.com/health/live
# {"status":"alive",...}

curl https://your-api-host.example.com/health/ready
# {"status":"healthy","database":"ok",...}

curl -I https://your-api-host.example.com/
# CORS headers for https://your-app.vercel.app
```

Then open the Vercel URL and run through:

1. Register → logout → login.
2. Create a brief → extract requirements → review.
3. Record or upload audio → transcript → extract (with a Groq/OpenAI key).
4. Generate checklist and estimate → export PDF/DOCX/CSV/ZIP.
5. Refresh the page after 30+ minutes to confirm token refresh works.

If the browser reports CORS errors, confirm `FRONTEND_URL` exactly matches the
browser origin (scheme + host, no trailing slash) and that the backend restarted
after the change. If uploads fail, check `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, the bucket policy, and `PUBLIC_API_URL`.

---

## 8. Deployment checklist

- [ ] Supabase project created; pooled `DATABASE_URL` with `sslmode=require`
- [ ] `SECRET_KEY` and `ENCRYPTION_KEY` generated and stored as secrets
- [ ] `APP_ENV=production`, `DEBUG=false`
- [ ] `AUTO_CREATE_TABLES=false`; migrations applied (`alembic upgrade head`)
- [ ] `FRONTEND_URL` / `CORS_ORIGIN_REGEX` cover the Vercel domains
- [ ] `PUBLIC_API_URL` set to the public API origin
- [ ] `TRUST_PROXY_HEADERS=true` only behind a proxy
- [ ] Supabase Storage bucket configured, or a persistent disk mounted
- [ ] `GROQ_API_KEY` or `OPENAI_API_KEY` set for voice transcription
- [ ] Vercel `VITE_API_URL` points at the API origin (no `/api/v1`)
- [ ] `/health/ready` returns 200 on the backend
- [ ] Register/login and one full brief flow tested on the deployed URLs
