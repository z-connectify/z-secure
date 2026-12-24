# z-secure — Production Deployment, Admin Provisioning & Operations Runbook

> **Domain:** `https://z-secure.info`  
> **Repository:** `z-connectify` (Private GitHub Repository)  
> **Hosting Standard:** Cloudflare Pages (`DEPLOY-001` / `DEC-04`)  
> **Backend Services:** Firebase Authentication + Cloud Firestore (`members/{uid}`, `syncMeta/{uid}`, & `admins/{uid}`) + User-Owned Google Drive API v3 (`drive.file`)  
> **Designated Admin Identity:** `avijit.connectify@gmail.com` (`ADMIN-002` / `DEC-07`)

---

## 1. Environment Variables & Build Contract

z-secure is a static client-side SPA + PWA. **NEVER place server secrets, OAuth client secrets, or Firebase Admin service account private keys in any `VITE_*` variable or client bundle.**

| Variable | Required | Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_APP_DOMAIN` | Optional | Public | Canonical domain (`https://z-secure.info`) |
| `VITE_GOOGLE_OAUTH_CLIENT_ID` | Recommended for Prod | Public OAuth Web Client ID | Enables isolated Google Identity Services (GIS) `drive.file` token requests so users can connect a **different** Google Drive account without changing their Firebase Auth identity (`AUTH-003`). When omitted, z-secure falls back to Firebase Google popup with an explicit account-switch notice. |

### Local & CI Build Commands (Bun)
```bash
bun install --frozen-lockfile
bun run lint        # Runs typecheck + ESLint (src, vite.config.ts) + ESLint (firestore.rules)
bun run test        # Vitest: Crypto, Drive Sync, SyncManager OCC/backoff, Backup, Merge & OAuth
bun run build       # Produces static bundle + PWA manifest + Workbox SW in dist/
```

---

## 2. Cloudflare Pages Deployment (`https://z-secure.info`)

1. **Connect Repository:**
   - Open Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
   - Select private repository `z-connectify` and production branch (`main`).
2. **Build Settings:**
   - **Framework preset:** Vite
   - **Build command:** `bun run build`
   - **Build output directory:** `dist`
   - **Bun version:** `1.4.x` (matches `bun.lock` and `.github/workflows/ci.yml`)
   - **Environment variables (Production & Preview):**
     - `VITE_APP_DOMAIN=https://z-secure.info`
     - `VITE_GOOGLE_OAUTH_CLIENT_ID=<your-public-google-oauth-web-client-id>.apps.googleusercontent.com`
3. **Custom Domain & TLS (`z-secure.info`):**
   - Attach `z-secure.info` (and optionally redirect `www.z-secure.info` → `https://z-secure.info` via Bulk Redirect / Page Rule).
   - Enable **Always Use HTTPS**, **Minimum TLS Version 1.2**, and **Automatic HTTPS Rewrites**.
4. **Security Headers & SPA Fallback Verification (`AT-DEPLOY-01`):**
   - Vite automatically copies `public/_headers` and `public/_redirects` into `dist/`.
   - After deployment, verify headers and SPA deep-link routing:
     ```bash
     curl -sI https://z-secure.info/vault/settings | grep -iE 'HTTP/|strict-transport-security|content-security-policy|x-content-type-options|referrer-policy|cross-origin-opener-policy|permissions-policy'
     ```
   - Confirm:
     - HTTP `200` on hard refresh of `/vault/settings`, `/admin`, `/privacy-policy`, `/terms`.
     - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
     - `Cross-Origin-Opener-Policy: same-origin-allow-popups` (required so Google OAuth popups communicate back cleanly)
     - `Content-Security-Policy` includes `frame-ancestors 'none'`, `object-src 'none'`, `accounts.google.com`, `apis.google.com`, `*.googleapis.com`, `*.firebaseapp.com`.

---

## 3. Firebase Authentication & Firestore Setup

1. **Firebase Project & Database:**
   - Ensure `firebase-applet-config.json` matches your production Firebase project (`gen-lang-client-0064314713` or your dedicated production Firebase project) and Firestore Database ID.
2. **Enable Auth Providers (Firebase Console → Authentication → Sign-in method):**
   - Enable **Google** sign-in provider.
   - Enable **Email/Password** → toggle **Email link (passwordless sign-in)** ON.
3. **Authorized Domains (Firebase Console → Authentication → Settings → Authorized domains):**
   - Add `z-secure.info` (and `localhost` for local dev).
4. **Deploy Firestore Security Rules (`firestore.rules`):**
   - Validate before deploy:
     ```bash
     bun run lint:rules
     ```
   - Deploy rules via Firebase CLI (`firebase deploy --only firestore:rules`) or AI Studio Firebase deploy tool.
   - **Rule Guarantees Verified:**
     - `members/{uid}` accepts strictly `{ displayName, joinedAt }` (`hasOnly`), requires `email_verified == true`, requires `joinedAt == request.time` on create, and makes `joinedAt` immutable on update.
     - `syncMeta/{uid}` is strictly owner-only (`request.auth.uid == uid`), disables `list`, accepts strictly `{ version, updatedAt }` (`hasOnly`), enforces `updatedAt == request.time`, and requires monotonic `version > existing().version` on update (zero banking data, keys, emails, or Drive IDs).
     - `admins/{uid}` is strictly read-only for the owner (`request.auth.uid == uid`) and **denies all client writes (`create`/`update`/`delete`)**.
     - All unlisted paths fall into the default-deny catch-all.

---

## 4. Admin Provisioning (`admins/{uid}`)

While `firestore.rules` includes a verified Google Sign-In bootstrap fallback for `avijit.connectify@gmail.com` (`sign_in_provider == 'google.com'` AND `email_verified == true`), production best practice is to explicitly provision the server-side `admins/{uid}` record:

1. Sign in once at `https://z-secure.info/auth` using Google Sign-In as `avijit.connectify@gmail.com`.
2. Copy the user's Firebase UID from **Firebase Console → Authentication → Users**.
3. Create document `admins/<UID>` in Firestore (via Firebase Console or an offline Firebase Admin SDK script) with exact fields:
   ```json
   {
     "role": "admin",
     "email": "avijit.connectify@gmail.com",
     "provisionedAt": "<server timestamp>"
   }
   ```
4. **Revoking an Admin:** Delete `admins/<UID>` or change `role` away from `"admin"` (e.g., `"revoked"`). Note that `avijit.connectify@gmail.com` retains bootstrap access unless also removed from `firestore.rules`.

---

## 5. Google Cloud OAuth & Google Drive API v3 Verification

1. **Enable API:** In Google Cloud Console → **APIs & Services → Library**, enable **Google Drive API**.
2. **OAuth Consent Screen:**
   - User Type: **External**.
   - App name: `z-secure`, User support email & Developer contact: `avijit.connectify@gmail.com`.
   - App domain: Home page `https://z-secure.info`, Privacy Policy `https://z-secure.info/privacy-policy`, Terms `https://z-secure.info/terms`.
   - Scopes: Add strictly **`https://www.googleapis.com/auth/drive.file`** (Non-sensitive per-file access; never add broad `drive` or `drive.readonly` scopes).
3. **OAuth 2.0 Web Client ID (for `VITE_GOOGLE_OAUTH_CLIENT_ID`):**
   - Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID → Web application**.
   - **Authorized JavaScript origins:**
     - `https://z-secure.info`
     - `http://localhost:3000` (local development)
   - Copy the generated **Client ID** (`...apps.googleusercontent.com`) into Cloudflare Pages `VITE_GOOGLE_OAUTH_CLIENT_ID`. Do **not** copy or deploy the Client Secret.
4. **Publishing Status:** Move OAuth consent screen from **Testing** to **In Production** (complete Google's lightweight brand verification for `z-secure.info` if prompted).

---

## 6. Operational Runbooks (Backup, Conflict, MEK Rotation & Recovery)

### A. User Suspected Old Backup or Device Exposure (Full MEK Rotation)
1. Unlock vault on a trusted device and navigate to **Vault Security & Settings → Full Master Encryption Key (MEK) Rotation**.
2. Click **Rotate Vault Encryption Key**, record the newly generated 14×4 Crockford Base32 Recovery Key offline, verify Group 14 checksum, and enter current Master PIN/Passphrase.
3. z-secure generates a brand-new 256-bit MEK, re-encrypts the vault with a fresh 96-bit IV, replaces the Recovery Key wrapper, refreshes `envelopeMacB64`, and syncs the rotated revision to Google Drive.

### B. Drive Sync Conflict Recovery (`SYNC_CONFLICT`)
1. Open **Google Drive Sync & Storage Health**.
2. Click **Export Local Backup First** to save a local `.zsecure` safety copy.
3. Prefer **Interactive Record-Level Merge** to decrypt the remote revision locally, inspect the account/card diff table, and commit the merged vault (the previous remote vault is automatically archived under `z-secure/backups/`).

### C. Google Drive Storage Full (`STORAGE_FULL`)
1. Local access and editing remain completely unblocked; existing remote Drive files are never deleted.
2. Users can either free space at `https://one.google.com/storage` and click **Retry Sync**, export a local `.zsecure` archive, or switch to another Google Drive account via **Connect Another Google Account**.

### D. Browser Local Storage Full (`QuotaExceededError`)
1. If IndexedDB rejects a write, z-secure preserves the unlocked in-memory session and displays a high-priority warning.
2. Immediately open **Backups & Restore → Download `.zsecure` Backup**, then free browser/device disk space.

---

## 7. Troubleshooting Guide

| Symptom | Likely Cause | Resolution |
| :--- | :--- | :--- |
| Email-Link sign-in fails with `auth/unauthorized-continue-uri` | `z-secure.info` missing from Firebase Authorized Domains | Add `z-secure.info` in Firebase Console → Authentication → Settings → Authorized domains. |
| Google Sign-In or GIS popup closes immediately or throws COOP error | Hosting missing `Cross-Origin-Opener-Policy: same-origin-allow-popups` or origin missing from Google Cloud OAuth Client | Confirm `public/_headers` is active on Cloudflare Pages and `https://z-secure.info` is listed under Authorized JavaScript origins. |
| Switching Google Drive account asks to switch Firebase sign-in too | `VITE_GOOGLE_OAUTH_CLIENT_ID` is empty in build environment | Set `VITE_GOOGLE_OAUTH_CLIENT_ID` in Cloudflare Pages env vars and trigger a fresh build. |
| `/admin` shows "Access Restricted" for `avijit.connectify@gmail.com` | User signed in with Email-Link instead of Google Sign-In before `admins/{uid}` was created | Sign in with Google or create `admins/{uid}` (`{ role: "admin" }`) in Firestore Console. |
| Drive quota card shows `Unavailable (UNKNOWN)` | Google Drive API omitted `storageQuota` fields under current Workspace policy/token | Expected honest behavior — z-secure never fabricates quota estimates; cloud sync still operates normally. |

---

## 8. Honest Security Boundaries & Limitations

- **Client-Side Threat Model:** No browser web app can guarantee protection against an actively compromised OS, malicious browser extensions, hardware keyloggers, or physical memory dumps while the vault is unlocked.
- **JavaScript Memory Lifetime:** z-secure nulls unlocked React states and zeroizes temporary `Uint8Array` key buffers in `finally` blocks, but JavaScript garbage collection cannot guarantee immediate physical RAM erasure.
- **Clipboard History:** Best-effort clipboard clearing overwrites the active clipboard after the configured timer while the tab is focused, but OS-level clipboard history managers (Windows Clipboard History, macOS utilities, mobile keyboards) may retain copied values.
- **6-Digit PIN Offline Strength:** A 6-digit numeric PIN (`1,000,000` combinations) protected by PBKDF2-HMAC-SHA-256 (`600,000` iterations) is vulnerable to determined offline GPU brute-force attacks if an attacker obtains `vault.json` or a `.zsecure` file. Users requiring strong offline brute-force resistance should enable **Strong Passphrase Mode** (`>= 12` chars, 3 character classes).
- **Non-PCI-DSS Personal Vault:** z-secure is a personal credential manager, not a PCI-DSS certified payment processor. CVV and ATM PIN storage are opt-in only with explicit risk disclosure and are unconditionally excluded from printable sheets, previews, search, and Safe Share.

---

## 9. Launch Readiness Checklist (Phase 4)

- [x] **Build & CI Stability:** `bun install --frozen-lockfile`, `bun run lint`, `bun run test` (47 tests across 6 suites), and `bun run build` pass with zero errors and zero warnings.
- [x] **Security & Zero-Knowledge Hardening:** `drive.file` runtime scope allowlist, constant-time Recovery Key verification, strict `firestore.rules` (`members/{uid}`, `syncMeta/{uid}`, `admins/{uid}`, default deny) deployed.
- [x] **Privacy & Console Hygiene:** Zero mock vault data, zero hardcoded test accounts, and sanitized console logging (no UIDs, emails, provider info, or raw Firestore error payloads emitted).
- [x] **Sync Stability & Recovery:** Monotonic OCC version tracking, Web Locks + `BroadcastChannel` cross-tab coordination, offline queue pause/auto-drain, equal-jitter backoff retries, inline `401`/`403` reconnect banners, and `AppErrorBoundary` safe recovery.
- [x] **High-Trust UI Alignment:** Unboxed zero-pill `AES-256-GCM` encryption status, last Drive sync timestamp, and zero-server-financial-data notice in Vault shell footer, Sync Health, and Settings.
- [ ] **Operator Pre-Launch Actions (External):** Configure `VITE_GOOGLE_OAUTH_CLIENT_ID` on Cloudflare Pages, add `z-secure.info` to Firebase Authorized Domains and Google OAuth Authorized Origins, move Google OAuth consent screen to **In Production**, verify live `public/_headers` via `curl`, and provision explicit `admins/<UID>` doc for `avijit.connectify@gmail.com`.

