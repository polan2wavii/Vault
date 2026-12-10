# Vault

Vault is a small zero-knowledge credential manager. You sign in with an account password. A separate master password, which never leaves the browser, encrypts each saved login before it is sent to the API. The server stores ciphertext. It cannot read a saved password, and it cannot reset the master password.

This repository is a portfolio project: Django REST Framework, React, PostgreSQL, and JWT auth, with the crypto happening in the browser.

## Security model

Two secrets, on purpose:

| Secret | Where it goes | What it protects |
| --- | --- | --- |
| Account password | Sent once to `POST /api/auth/token/` or `/api/auth/register/`. Django stores a **PBKDF2-SHA256** hash (870,000 iterations on Django 5.1), not the password. | Proves who you are to the API. |
| Master password | Stays in the browser. It is never a request field, and it is not written to `localStorage`. | Derives the AES key that encrypts vault entries. |

What the browser does, in `frontend/src/utils/crypto.js`:

- Draws a **16-byte salt** with `crypto.getRandomValues` the first time a vault is created, and stores that salt on the server so the same key can be derived later.
- Derives an **AES-256-GCM** key with **PBKDF2-SHA256, 250,000 iterations** via the Web Crypto API. No third-party crypto library.
- Encrypts a known verifier string and each vault entry (`app`, `username`, `password`, `notes`) with a **new 12-byte IV** per encryption. The same plaintext encrypted twice does not reuse an IV.
- On unlock, decrypts the verifier locally. A wrong master password fails the GCM authentication tag. The server never checks the master password.

What PostgreSQL holds for each user:

- `VaultProfile`: salt, verifier IV, verifier ciphertext. There is no master-password column.
- `VaultEntry`: owner, IV, ciphertext. There is no plaintext username, password, or notes column.

Search runs against decrypted entries in the browser. The query is not sent to the API.

Losing the master password is permanent. That is what zero-knowledge means here, not a missing reset feature.

## Architecture

```
┌─────────────┐        HTTP JSON          ┌──────────────────┐        ┌────────────┐
│   React SPA │ ────────────────────────► │  Django REST API │ ─────► │ PostgreSQL │
│  (Vite)     │ ◄──────────────────────── │  JWT + Gunicorn  │ ◄───── │            │
└─────────────┘   ciphertext, salt, and   └──────────────────┘        └────────────┘
                   verifier only
```

**Backend.** Django 5 and Django REST Framework. `djangorestframework-simplejwt` issues a 15-minute access token and a 7-day refresh token. Refresh tokens rotate, and the previous refresh token is blacklisted. `POST /api/auth/token/blacklist/` revokes the current refresh token on logout. Vault querysets are filtered with `owner=request.user`, so another account gets 404 for a guessed id on read, update, and delete. Auth endpoints are rate-limited to 10 requests per minute. `DATABASE_URL` selects SQLite locally and PostgreSQL in Docker.

**Frontend.** React 18, React Router, TanStack Query. The access token is memory-only. The refresh token is in `localStorage`, and the client stores the rotated refresh token the server returns (without that, blacklisting would log you out on the next refresh). Decrypted entries sit in the React Query cache and are removed when you lock the vault or sign out. The generated-password button uses `crypto.getRandomValues`, not `Math.random`.

**Docker Compose.** Postgres 16, Gunicorn, and an nginx-served React build. The compose file does not contain a Django secret: the backend generates one on first boot and keeps it in a volume. `DJANGO_DEBUG` is `False`. With debug off, Django refuses to start if `DJANGO_SECRET_KEY` is missing, shorter than 32 bytes, or one of the known placeholders. Published ports are bound to `127.0.0.1`. The database password in the compose file (`vault`) is a local development credential.

## Running locally

Requires Python 3.12 and Node 20.

**API**

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py runserver
```

The example env turns debug on and uses SQLite. Replace `DJANGO_SECRET_KEY` if you want; the placeholder is rejected when debug is off.

**Web app** (second terminal)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` (or `http://127.0.0.1:5173`; both origins are allowed). The dev server calls `http://localhost:8000/api` (see `frontend/.env.example`). Create an account, then choose a master password. Those are different secrets. Reloading the page keeps you signed in and asks for the master password again, because the AES key is only in memory.

## Running with Docker Compose

```bash
docker compose up --build
```

- App: `http://localhost:5173`
- API: `http://localhost:8000/api/health/`
- Postgres: `127.0.0.1:5432`, user `vault`, password `vault`, database `vault`

To bring your own signing key instead of the generated one:

```bash
export DJANGO_SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"
docker compose up --build
```

Set `DJANGO_BEHIND_HTTPS=True` only when a proxy terminates TLS. It turns on the secure-cookie, redirect, and HSTS flags. The compose stack itself is plain HTTP on localhost.

## Tests and CI

```bash
cd backend && python manage.py test
cd frontend && npm test && npm run lint && npm run build
```

Backend tests cover registration, login, refresh rotation and blacklisting, rate limiting, vault CRUD, and ownership: one user cannot read, update, or delete another user's entries or encryption profile, and plaintext credential fields posted to the API are not stored. Frontend tests cover PBKDF2 + AES-GCM round-trip, a unique IV per encryption, verifier rejection, and password generation.

GitHub Actions (`.github/workflows/ci.yml`) runs the backend tests and the frontend test, lint, and production build on every push and pull request.

`python manage.py test` raises the auth rate limit for the test process only. The running API still allows 10 auth requests per minute.

## API

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health/` | no | Liveness probe. No user data. |
| POST | `/api/auth/register/` | no | Create an account. |
| POST | `/api/auth/token/` | no | Account password in, access + refresh JWTs out. |
| POST | `/api/auth/token/refresh/` | no | Rotate the refresh token. The previous one is blacklisted. |
| POST | `/api/auth/token/blacklist/` | no | Revoke a refresh token (logout). |
| GET | `/api/auth/me/` | yes | Current user. |
| GET | `/api/vault/profile/` | yes | This user's salt and verifier, or 404 if the vault is not set up. |
| POST | `/api/vault/profile/` | yes | Create salt and verifier once. A second call is rejected. |
| GET, POST | `/api/vault/entries/` | yes | List or create this user's ciphertext. |
| GET, PUT, PATCH, DELETE | `/api/vault/entries/{id}/` | yes | Read or change one ciphertext row owned by the caller. |

Django admin is mounted at `/admin/` for the account tables. Vault ciphertext is read-only there. Admin does not have the master password, so it cannot decrypt entries.

## Limitations

- **Refresh token in `localStorage`.** An XSS bug in the frontend could steal it. Logout blacklists it, and rotation blacklists the previous one, but the access token is a normal stateless JWT and stays valid until it expires (15 minutes). An httpOnly cookie would close the theft path and is not what this project does.
- **PBKDF2 at 250,000 iterations.** That is the work factor the client uses. OWASP's 2023 baseline for PBKDF2-HMAC-SHA256 is 600,000. Web Crypto does not offer Argon2. Changing `PBKDF2_ITERATIONS` would make existing vaults unable to unlock; there is no re-encryption flow.
- **No master-password recovery and no master-password change.** Both would require a designed re-encryption of every entry. They are not implemented.
- **No server-side check that a blob is well-formed AES-GCM.** The API stores the strings the client sends. Isolation and "no plaintext columns" are tested; cryptographic validity of those strings is the client's job.
- **Compose is a local stack**, not a hardened deployment. The database password is in `docker-compose.yml`. Do not put this compose file on a public network.
- **No end-to-end browser tests.** The API is covered with Django `APITestCase`. The crypto helpers are covered with Node's test runner.
