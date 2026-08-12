# Vault

A credential manager for storing usernames and passwords per app, built as a real full-stack project: **Django REST Framework** backend, **React** frontend, JWT auth, and end-to-end AES encryption.

## Architecture

```
┌─────────────┐        HTTPS/JSON         ┌──────────────────┐        ┌────────────┐
│   React SPA │ ────────────────────────► │  Django REST API │ ─────► │ PostgreSQL │
│  (Vite)     │ ◄──────────────────────── │  (JWT auth)      │ ◄───── │            │
└─────────────┘   only ciphertext ever    └──────────────────┘        └────────────┘
                   crosses this line
```

**The key design decision:** the backend is zero-knowledge. Django stores user accounts (for login) and opaque `{iv, ciphertext}` blobs (for vault entries) — it never receives, stores, or can derive your master password or plaintext credentials. All encryption and decryption happens in the browser with the Web Crypto API. A full database dump would give an attacker nothing usable without each user's master password.

Two separate secrets are in play, deliberately:
- **Account password** — proves who you are to the Django server (normal `bcrypt`-hashed auth via Django).
- **Master password** — never leaves the browser. It's run through PBKDF2 (250,000 iterations) to derive an AES-256 key that encrypts/decrypts your vault entries client-side.

## Stack

**Backend**
- Django 5 + Django REST Framework
- `djangorestframework-simplejwt` — JWT access/refresh tokens, refresh rotation + blacklisting
- PostgreSQL in production (via `docker-compose`), SQLite for local dev — same code, driven by `DATABASE_URL`
- `django-cors-headers` for the separate frontend origin
- Scoped rate limiting on auth endpoints

**Frontend**
- React 18 (function components + hooks)
- React Router for `/login`, `/register`, and the main app
- TanStack Query (React Query) for fetching/caching/mutating vault entries
- Web Crypto API (`crypto.subtle`) for PBKDF2 + AES-256-GCM — no third-party crypto library
- Vite

**Infra**
- Docker Compose (Postgres + Django/Gunicorn + Nginx-served React build)
- GitHub Actions CI: backend tests on every push, frontend lint + build

## Running locally (without Docker)

**Backend**
```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py createsuperuser   # optional, for /admin/
python manage.py runserver
```

**Frontend** (separate terminal)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Visit `http://localhost:5173`. It talks to the API at `http://localhost:8000/api` by default (see `frontend/.env.example`).

## Running with Docker Compose

```bash
docker compose up --build
```

This brings up Postgres, runs Django migrations automatically, and serves the built React app on `http://localhost:5173`, backed by the API on `http://localhost:8000`.

## API surface

| Method | Path                        | Auth | Purpose |
|--------|-----------------------------|------|---------|
| POST   | `/api/auth/register/`       | —    | Create an account |
| POST   | `/api/auth/token/`          | —    | Log in, get access + refresh JWTs |
| POST   | `/api/auth/token/refresh/`  | —    | Exchange a refresh token for a new access token |
| GET    | `/api/auth/me/`             | ✓    | Current user |
| GET    | `/api/vault/profile/`       | ✓    | Get this user's salt + verifier (404 if not set up) |
| POST   | `/api/vault/profile/`       | ✓    | One-time: create salt + verifier for a new vault |
| GET    | `/api/vault/entries/`       | ✓    | List this user's encrypted entries |
| POST   | `/api/vault/entries/`       | ✓    | Create an encrypted entry |
| PUT    | `/api/vault/entries/{id}/`  | ✓    | Update an encrypted entry |
| DELETE | `/api/vault/entries/{id}/`  | ✓    | Delete an entry |

Every vault endpoint is scoped to `request.user` at the queryset level, so one account can never read or modify another's rows even by guessing an id — this is covered directly in `backend/vault/tests.py`.

## Known limitations (worth naming, not hiding)

- **No password recovery.** Losing the master password means the vault entries are permanently unreadable — that's inherent to zero-knowledge encryption, not a bug, but it's worth being explicit about.
- **Refresh token in localStorage.** The access token is memory-only, but the refresh token is in `localStorage` for simplicity. A production deployment would issue it as an `httpOnly`, `Secure`, `SameSite=Strict` cookie instead so client-side JS can never read it, closing an XSS exfiltration path.
- **No password-strength meter** beyond a minimum length check on both account and master passwords.
- **No E2E tests.** Backend has unit/integration tests (Django `APITestCase`); frontend does not yet have tests (Vitest + React Testing Library would be the natural next addition).
- **This was scaffolded with AI assistance and has not been run end-to-end** (installed, migrated, and clicked through in a browser) by a human yet. Treat it as a strong starting point to build, test, and verify — not as something to deploy as-is.
