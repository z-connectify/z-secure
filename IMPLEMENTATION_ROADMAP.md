# z-secure — Final Implementation Roadmap & Production Deployment Gates

> **Phase:** Phase 2 of 3 — Audited & Finalized Specification (STOP after Phase 2; await separate Phase 3 approval)  
> **Primary Requirements:** `DEPLOY-001`, `TEST-001`, All `PROD-*`, `UX-*`, `AUTH-*`, `CRYPTO-*`, `DRIVE-*`, `SYNC-*`, `STORAGE-*`, `ADMIN-*`  
> **Phase 2 Corrections Applied:** Removed all dangling acceptance test references (`AUD-10`), locked Cloudflare Pages (`_headers` + `_redirects`) hosting (`AUD-09`), aligned Phase 3 milestones with `AUD-01`–`AUD-08`.

---

## 1. Three-Phase Governance Overview

- **Phase 1 (Complete)**: Initial product blueprint, UI/UX specification, security architecture, data & sync spec, roadmap, acceptance tests, decisions & constraints.
- **Phase 2 (Current — Complete upon Delivery)**: Independent architectural & security audit resolving all 11 findings (`AUD-01` through `AUD-11`), locking Cloudflare Pages hosting, admin authorization rules, per-wrapper key versioning + `envelopeMacB64`, 14-group Crockford Base32 Recovery Keys, authoritative `vault.json` sync, and permanent CVV/ATM PIN print exclusion. **Zero source code or live configuration modified during Phase 2.**
- **Phase 3 (Awaiting Explicit Phase 3 Instruction)**: Ordered execution/reconciliation of Milestones M1 through M9 below, gated by automated Vitest crypto/sync tests, ESLint security-rules verification, Dirty Dozen Red Team checks, and production build checks.

---

## 2. Ordered Implementation Milestones

### Milestone M1: Project Foundation, Dual-Theme Design System & Routing Shell
- **Depends On**: Phase 2 Final Sign-Off & Phase 3 Approval
- **Scope**:
  - Maintain `metadata.json` (`z-secure`), `index.html` meta/OG tags, and font loading (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`).
  - Verify dependencies (`firebase`, `react-router-dom`, `idb`, `zod`, `vite-plugin-pwa`, `vitest`, `@firebase/eslint-plugin-security-rules`, `@firebase/rules-unit-testing`).
  - Configure Tailwind v4 dual-theme tokens (`@custom-variant dark` in `src/index.css`), Zero-Pill metadata discipline, single-elevation cards, modals, responsive desktop sidebar (6 canonical items + conditional Admin) and mobile compact bar (`52px`) + bottom dock (`60px`, <= 15% sticky cap).
  - Wire all 19 routes plus global `AppErrorBoundary` (`/error`) and `/404`.
- **Req IDs**: `PROD-001`, `UX-002`, `UX-003`, `UX-004`, `UX-005`, `DEPLOY-001`
- **Definition of Done**: Theme toggles cleanly (`Obsidian Dark` / `Crisp Light` / `System`) with WCAG AA contrast; zero horizontal overflow at `375px`, `768px`, and `1440px`; `tsc --noEmit` and `vite build` pass.
- **Required Tests**: `AT-UX-01`, `AT-UX-02`, `AT-UX-03`, `AT-UX-04`, `AT-UX-05`.

### Milestone M2: Public Landing Page & Legal/Trust Views
- **Depends On**: M1
- **Scope**:
  - Build `/` landing page: 3-zone top bar, 100vh split hero with **100% fictional** Apple Wallet demo cards, bento feature overview, inline SVG security architecture diagram, Google Drive `drive.file` limitations explainer, honest trust matrix, FAQ accordion, quiet footer.
  - Build `/privacy-policy` and `/terms` with accurate disclosures (zero-knowledge posture, non-PCI-DSS notice, Cloudflare Pages / Firebase / Google dependencies, deletion semantics, pre-commercial legal review notice).
- **Req IDs**: `UX-001`, `PROD-001`, `PROD-011`
- **Definition of Done**: Zero real credentials in public views; all claims verifiable; reduced-motion supported.
- **Required Tests**: `AT-UX-01`, `AT-PROD-11`.

### Milestone M3: Web Crypto Engine, Per-Wrapper Versioning & Envelope MAC (`AUD-01`, `AUD-02`)
- **Depends On**: M1
- **Scope**:
  - Implement Web Crypto engine: `AES-256-GCM` (fresh 96-bit IV, 128-bit tag, canonical payload AAD), `PBKDF2-HMAC-SHA-256` (32-byte salt, `600,000` iterations default), `HKDF-SHA-256` recovery key wrapping, and `HKDF-SHA-256`-derived `HMAC-SHA-256` **`envelopeMacB64`** authenticating full envelope metadata + wrappers + payload (`AUD-01`).
  - Implement independent per-wrapper `wrapperKeyVersion` AAD binding so Master PIN / Passphrase changes increment only `wrappers.primary.wrapperKeyVersion` without rewriting `payload.ciphertextB64` and without invalidating offline Recovery Keys (`AUD-01`).
  - Implement exact 32-char Crockford Base32 256-bit Recovery Key generator & normalizing checksum validator (`56` chars formatted in `14` groups of `4`, `AUD-02`).
  - Implement Paranoid Mode recovery wrapper removal, Full MEK Rotation, `VaultSessionContext` volatile RAM lifecycle (inactivity auto-lock + optional tab-hidden lock), custom 6-digit keypad + Passphrase mode, and local progressive backoff.
- **Req IDs**: `CRYPTO-001`, `CRYPTO-002`, `CRYPTO-003`, `CRYPTO-004`, `CRYPTO-005`, `CRYPTO-006`
- **Definition of Done**: 100% pass rate on all crypto unit tests covering round-trip, nonce uniqueness, tamper/rollback rejection, PIN-change recovery preservation, Paranoid Mode, and zero plaintext persistence.
- **Required Tests**: `AT-CRYPTO-01` through `AT-CRYPTO-10`.

### Milestone M4: IndexedDB Encrypted Cache, Local-to-Drive Promotion & PWA (`AUD-06`)
- **Depends On**: M3
- **Scope**:
  - Implement `z-secure-local-db` (`idb`) with `vaultEnvelopes`, `syncQueue`, `driveBinding`, `securityThrottle`, per-account `accountKey` partitioning, and atomic Local-to-Drive `accountKey` promotion (`AUD-06`).
  - Configure `vite-plugin-pwa`: compliant Web App Manifest (`192px`, `512px`, `maskable`, `180px` Apple touch icon), `maximumFileSizeToCacheInBytes` budget, and Workbox `NetworkOnly` strict exclusions for Google Drive, OAuth, Firebase Auth, and Firestore.
  - Implement `usePWAInstall`, `PWAInstallButton` (with iOS Safari guide), and `useOnlineStatus` inline indicator.
- **Req IDs**: `STORAGE-003`
- **Definition of Done**: Installable PWA verified; Cache Storage holds zero Drive/OAuth/Auth/vault responses; IndexedDB stores ciphertext envelopes only; offline unlock & edit work smoothly.
- **Required Tests**: `AT-STOR-03`, `AT-STOR-04`, `AT-SEC-01`.

### Milestone M5: Firebase Auth, Hardened Firestore Rules & Verified `/admin` (`AUD-04`, `AUD-07`)
- **Depends On**: M1
- **Scope**:
  - Verify Firebase Auth + Firestore configuration and Google OAuth (`drive.file`).
  - Implement Google Sign-In (`signInWithPopup`) + Firebase Passwordless Email-Link Sign-In (never labeled as OTP) + provider-aware reauthentication rules (`AUD-07`).
  - Enforce hardened `firestore.rules` with `email_verified == true`, `exists(/admins/$(uid)) && get(/admins/$(uid)).data.role == 'admin'` OR verified Google Sign-In as `avijit.connectify@gmail.com` (`AUD-04`), `allow write: if false;` on `admins/{uid}`, strict `hasOnly(['displayName', 'joinedAt'])` + `request.time` validation on `members/{uid}`, default-deny catch-all, ESLint `@firebase/eslint-plugin-security-rules` (0 errors), and Dirty Dozen Red Team verification.
  - Implement minimal `members/{uid}` upsert and strictly gated `/admin` directory (`getCountFromServer` + cursor pagination showing `{ displayName, joinedAt }` only).
- **Req IDs**: `AUTH-001`, `AUTH-002`, `ADMIN-001`, `ADMIN-002`, `ADMIN-003`
- **Definition of Done**: Zero ESLint rules errors; non-admin `list /members` and `write /admins` return `PERMISSION_DENIED`; non-admins on `/admin` trigger zero Firestore admin queries.
- **Required Tests**: `AT-AUTH-01`, `AT-AUTH-02`, `AT-ADMIN-01` through `AT-ADMIN-04`.

### Milestone M6: Google Drive API v3, Authoritative Conflict-Safe Sync & 11-State Health (`AUD-05`, `AUD-06`)
- **Depends On**: M3, M4, M5
- **Scope**:
  - Maintain strictly in-memory Drive OAuth access token (`AUTH-004`) with side-by-side App Identity vs. Drive Owner UI (`AUTH-003`).
  - Implement `driveService`: `z-secure/` `appProperties` discovery, authoritative `vault.json` (`appProperties.{revision, envelopeSha256}`), advisory `vault_meta.json`, duplicate detection, `404` missing-file recovery, backup-before-write snapshot, non-fatal 3-snapshot rotation, and confirmed remote folder deletion.
  - Implement 11-state Storage Health engine (`HEALTHY` through `UNKNOWN`, returning `UNKNOWN` when Drive omits quota), idempotent retries, Local-to-Drive promotion (`AUD-06`), `/vault/sync` recovery dashboard (`https://one.google.com/storage`), and Conflict Resolution UI (Export Local, Keep Local, Use Remote, Record-Level Merge).
- **Req IDs**: `AUTH-003`, `AUTH-004`, `DRIVE-001`, `DRIVE-002`, `SYNC-001`, `SYNC-002`, `STORAGE-001`, `STORAGE-002`
- **Definition of Done**: All 11 health states verified; stale `vault_meta.json` never causes blind overwrite; pending edits survive `STORAGE_FULL`, `401`, `429`, and offline reloads; local vault remains non-blocking during storage errors.
- **Required Tests**: `AT-AUTH-03`, `AT-DRIVE-01` through `AT-DRIVE-04`, `AT-SYNC-01` through `AT-SYNC-05`, `AT-STOR-01`, `AT-STOR-02`.

### Milestone M7: Vault Core Features (Accounts, Cards, Verified Directory, Safe Share, Reminders) (`AUD-03`)
- **Depends On**: M3, M4, M6
- **Scope**:
  - Build `/vault` Overview (KPIs, Wallet card stack, Grid/List, non-secret search, filters, recently accessed, mobile Directory/Backups quick links).
  - Build Bank Account CRUD (`/vault/accounts/*`) and Card CRUD (`/vault/cards/*`, CVV & ATM PIN excluded by default with explicit opt-in risk + non-PCI-DSS warning; disabling opt-in immediately nulls stored `cvv`/`atmPin`, `AUD-03`).
  - Maintain verified Indian Banking Directory (`/vault/directory`) with official `https://` URLs, support numbers, `sourceUrl`, `lastVerifiedDate`, and `monogram`.
  - Build Sensitive Credential Detail View (20s auto-remask, 30s best-effort clipboard clear with OS caveat), Safe Share modal (strict secret exclusion + preview), and privacy-preserving Card Expiry Reminders.
- **Req IDs**: `PROD-002`, `PROD-003`, `PROD-004`, `PROD-005`, `PROD-006`, `PROD-007`, `PROD-010`
- **Definition of Done**: Zero secrets in previews, search indices, Safe Share, expiry reminders, URLs, or console logs.
- **Required Tests**: `AT-PROD-02` through `AT-PROD-07`, `AT-PROD-10`, `AT-SEC-01`, `AT-SEC-02`.

### Milestone M8: Encrypted Backups, Restore, Emergency Printable Sheet & Settings (`AUD-03`)
- **Depends On**: M6, M7
- **Scope**:
  - Build `/vault/backups`: `.zsecure` export, validated import (`<= 10 MB`, `zod`, SHA-256 + `envelopeMacB64` + GCM verify, newer-vault diff warning, Replace vs. Record-Level Merge confirmation), Drive snapshot inspect/restore, and opt-in Emergency Printable Sheet with plaintext warning gate (**unconditionally excluding CVV and ATM PIN**, `AUD-03`).
  - Build `/vault/settings`: Display name sync, Change PIN/Passphrase (MEK rewrap preserving offline Recovery Key), Test/Rotate Recovery Key, Paranoid Mode multi-step gate, auto-lock/clipboard/expiry controls, Dual-Theme switcher, `PWAInstallButton`, legal links, Lock/Sign-Out, and confirmed Danger Zone actions.
- **Req IDs**: `PROD-008`, `PROD-009`, `PROD-011`, `CRYPTO-005`
- **Definition of Done**: Malformed/tampered backups rejected cleanly; CVV/ATM PIN never printed; Paranoid Mode removes recovery wrapper only after 3 checkboxes + `"DISABLE RECOVERY"` + current credential.
- **Required Tests**: `AT-PROD-08`, `AT-PROD-09`, `AT-CRYPTO-05`, `AT-CRYPTO-07`, `AT-CRYPTO-10`.

### Milestone M9: End-to-End QA, Security Hardening, CI/CD & Cloudflare Pages Deployment (`AUD-09`)
- **Depends On**: M1–M8
- **Scope**:
  - Execute full Vitest test suite, Firestore rules ESLint + Dirty Dozen checks, secret-leak scan across logs/DOM/storage/SW cache, and production `vite build` + `tsc --noEmit`.
  - Verify `.env.example` (zero secrets), Cloudflare Pages `public/_headers` (CSP, HSTS, `COOP: same-origin-allow-popups`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`), `public/_redirects` (`/* /index.html 200`), and `.github/workflows/ci.yml`.
  - Complete production checklist for `https://z-secure.info` (Cloudflare Pages custom domain + TLS, Firebase Authorized Domains + Email-Link provider toggle, Google Cloud OAuth verified consent screen + JS origins).
- **Req IDs**: `TEST-001`, `DEPLOY-001`
- **Definition of Done**: 100% pass rate on all P0/P1 acceptance tests, zero TypeScript/lint/rules errors, verified staging preview prior to `z-secure.info` launch.
- **Required Tests**: Full regression + `AT-DEPLOY-01`, `AT-DEPLOY-02`.

---

## 3. Production Deployment Checklist (`DEPLOY-001` — Cloudflare Pages)

1. **Crypto Gate**: 100% pass on `AT-CRYPTO-01` through `AT-CRYPTO-10` (including `envelopeMacB64` tamper rejection and PIN-change offline Recovery Key preservation).
2. **Firestore Security Gate**: 0 ESLint `@firebase/eslint-plugin-security-rules` issues; `AT-ADMIN-01`–`04` verified; `admins/{uid}` provisioned securely for `avijit.connectify@gmail.com`.
3. **Zero-Leak Gate**: Verified zero plaintext secrets, MEKs, PINs, or OAuth tokens in `localStorage`, `sessionStorage`, IndexedDB, Service Worker Cache Storage, URLs, or `console.*`.
4. **Drive Resilience Gate**: Verified under simulated `401`, `403 storageQuotaExceeded`, `403 insufficientPermissions`, `404`, `429`, `500`, stale `vault_meta.json`, Local-to-Drive binding, offline, and simultaneous-edit `SYNC_CONFLICT`.
5. **Bank Directory Verification Gate**: Every bank entry in `src/data/indianBanks.ts` has verified `https://` URLs, `sourceUrl`, and `lastVerifiedDate` (zero fabricated entries).
6. **Cloudflare Pages & Auth Console Gate**:
   - Connect private GitHub repo `z-connectify` to Cloudflare Pages (`npm run build` → `dist/`).
   - Attach custom domain `https://z-secure.info` with Strict TLS and verify `public/_headers` + `public/_redirects` active at the edge.
   - Add `z-secure.info` to Firebase Console → Authentication → Settings → Authorized Domains, and enable **Email Link (passwordless sign-in)**.
   - Add `https://z-secure.info` to Google Cloud Console → OAuth 2.0 Web Client Authorized JavaScript Origins and complete Google OAuth verification for public `drive.file` access.
