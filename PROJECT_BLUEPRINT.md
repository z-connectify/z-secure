# z-secure — Final Approved Product Blueprint & System Architecture

> **Phase:** Phase 2 of 3 — Audited & Finalized Specification (Ready for Phase 3 Approval)  
> **Project Name:** z-secure  
> **Domain:** `https://z-secure.info`  
> **Repository:** `z-connectify` (private GitHub repository intended)  
> **Admin Identity:** `avijit.connectify@gmail.com`  
> **Production Static Host:** Cloudflare Pages (`public/_headers` + `public/_redirects`)  
> **Status:** Finalized Blueprint — Audited against all Phase 1 documents, security invariants, and traceability requirements.

---

## 1. Executive Summary

**z-secure** is a privacy-first personal banking credential vault for managing sensitive financial access records—bank account details, Internet Banking links, user IDs, login credentials, transaction credentials, debit/credit cards, and verified bank support contacts—through a modern wallet-inspired web application and installable Progressive Web App (PWA).

### Core Product Guarantees & Honest Boundaries (`PROD-001`)
1. **Zero-Knowledge Operator Posture**: Plaintext banking credentials, card numbers, optional CVVs/ATM PINs, Master PINs/passphrases, unwrapped Master Encryption Keys (MEKs), and recovery secrets are **never** transmitted to, stored in, or readable by the z-secure operator or Firebase Firestore.
2. **Client-Side Authenticated Encryption**: All sensitive vault payloads are encrypted in the browser using Web Crypto (`AES-256-GCM` with fresh 96-bit CSPRNG nonces, per-wrapper key versioning, `PBKDF2-HMAC-SHA-256` key wrapping, and an `HKDF`-derived `HMAC-SHA-256` envelope header MAC) before persistence to IndexedDB, Google Drive, or `.zsecure` backup files (`CRYPTO-001`, `CRYPTO-002`).
3. **User-Owned Cloud Storage**: Encrypted vault files live exclusively inside the user's own Google Drive under a dedicated `z-secure/` directory accessed with the least-privilege `drive.file` OAuth scope (`DRIVE-001`, `AUTH-004`).
4. **Honest Security Communication**: z-secure never claims data is encrypted, synchronized, backed up, or securely wiped unless verified by runtime execution. It explicitly communicates offline brute-force limits of a 6-digit PIN (`CRYPTO-003`), browser memory/GC realities (`CRYPTO-006`), `drive.file` quota visibility limits (`STORAGE-001`), non-PCI-DSS status (`PROD-003`), and the fact that browser crypto cannot defeat active XSS or a compromised OS (`DECISIONS_AND_CONSTRAINTS.md`).

### Confirmed & Locked Product Decisions (Phase 1 + Phase 2 Final)
| Decision ID | Decision Area | Locked Choice | Traceability |
| :--- | :--- | :--- | :--- |
| `DEC-01` | Primary Account Identity | **Firebase Passwordless Email-Link Sign-In + Google Sign-In (`signInWithPopup`)** (Email-Link explicitly labeled as a magic link, never a numeric OTP) | `AUTH-001` |
| `DEC-02` | High-Risk Card Fields (CVV & ATM PIN) | **Excluded by default with explicit opt-in risk + non-PCI-DSS warning**; disabling opt-in clears stored values immediately; **always excluded from Emergency Printable Sheets**, Dashboard previews, Search, Safe Share, Expiry Reminders, logs, and Firestore | `PROD-003`, `PROD-008` |
| `DEC-03` | Vault Unlock Credential | **Six-digit numeric Master PIN** (custom accessible keypad) **plus optional stronger Passphrase mode (`>= 12` chars, 3 character classes)** with transparent offline guessing warning | `CRYPTO-003` |
| `DEC-04` | Hosting & Backend Model | **Static SPA (React + TypeScript + Vite + PWA) hosted on Cloudflare Pages** (`public/_headers` CSP/HSTS/COOP + `public/_redirects`) + **Firebase Auth/Firestore** + **optional serverless admin scripts** outside SPA bundle | `DEPLOY-001`, `ADMIN-002` |
| `DEC-05` | Envelope Authentication & PIN Change | Per-wrapper `wrapperKeyVersion` AAD isolation + keyed `HMAC-SHA-256` envelope header MAC (`envelopeMacB64`) so PIN change rewraps MEK without rewriting payload ciphertext and without breaking offline Recovery Keys | `CRYPTO-001`, `CRYPTO-005` |
| `DEC-06` | Google Drive Scope & Authority | Least-privilege `https://www.googleapis.com/auth/drive.file` only; `vault.json` (plus its own Drive `version` & `appProperties`) is the single authoritative conflict source (`vault_meta.json` is advisory) | `AUTH-004`, `DRIVE-001`, `SYNC-001` |
| `DEC-07` | Admin Authorization Rules | `firestore.rules` requires `email_verified == true` AND `(exists(/admins/$(uid)) && get(/admins/$(uid)).data.role == 'admin')` OR verified Google Sign-In (`sign_in_provider == 'google.com'`) as `avijit.connectify@gmail.com`; zero client writes to `admins/{uid}` | `ADMIN-002`, `ADMIN-003` |

---

## 2. Complete Product Feature Inventory (Audited & Complete)

| Req ID | Feature Area | Final Approved Specification | Audit Disposition |
| :--- | :--- | :--- | :--- |
| `PROD-001` | Product Scope & Honest Claims | Privacy-first personal banking credential vault at `https://z-secure.info`. Strict truthfulness invariant on encryption, sync, backup, clipboard clearing, and browser threat boundaries. | Fully Specified |
| `UX-001` | Public Landing Page (`/`) | Responsive 100vh hero, primary CTA, sign-in/vault entry points, Apple Wallet-inspired sample cards using **100% fictional data**, client-side encryption explainer, inline SVG security architecture diagram, Drive scope & limitation breakdown, honest trust section, FAQ accordion, footer links to `/privacy-policy` and `/terms`. | Fully Specified |
| `UX-002` | Visual System & Dual Theme | Obsidian Dark (`#07090E`) & Crisp Light (`#F8FAFC`) dual-theme via Tailwind v4 `@custom-variant dark`, Zero-Pill metadata discipline, single-elevation cards, `Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono` (`tabular-nums`). | Fully Specified |
| `UX-003` | Responsive Layouts | Mobile (`<768px`), Tablet (`768–1023px`), Desktop (`>=1024px`). Desktop sidebar (6 items + conditional Admin), mobile compact bar (`52px`) + bottom dock (`60px`, <=15% sticky viewport cap), zero horizontal overflow. | Revised in Phase 2 (`AUD-08`) |
| `UX-004` | Complete 19-Screen Coverage | All 19 screens specified with populated, empty, loading, locked, offline, error, and confirmation states, including `/404` and Error Boundary `/error`. | Fully Specified |
| `UX-005` | Accessibility | WCAG 2.1 AA contrast, full keyboard support (PIN pad digits/Enter/Escape/modal focus trap), `aria-live` announcements, color-independent status indicators, `prefers-reduced-motion` support. | Fully Specified |
| `AUTH-001` | Account Authentication | Real Firebase Auth: Passwordless Email-Link Sign-In (magic link, never OTP) and Google Sign-In (`signInWithPopup`). Session loading gate and actionable error recovery. | Fully Specified |
| `AUTH-002` | Session Lifecycle & Reauth | Provider-aware reauthentication rules: Master PIN/Passphrase verification for local credential changes; Google popup reauth when online (`>15 min` session age) or fresh Email-Link/typed confirmation for destructive remote/account deletions. | Revised in Phase 2 (`AUD-07`) |
| `AUTH-003` | Identity vs. Drive Separation | Clearly distinguishes Firebase App Identity (`user.email`) from Connected Google Drive Vault Owner (`driveOwnerEmail`). Displays both prominently and partitions IndexedDB caches cleanly. | Revised in Phase 2 (`AUD-06`) |
| `AUTH-004` | Google OAuth (`drive.file`) | Client-side OAuth access token obtained via Google Identity / Firebase `GoogleAuthProvider` (`https://www.googleapis.com/auth/drive.file`). Held strictly in volatile JS memory—never persisted in storage or cookies. | Fully Specified |
| `CRYPTO-001` | Authenticated Encrypted Envelope | Versioned JSON envelope (`cryptoVersion: 1`, `schemaVersion: 1`) using Web Crypto `AES-256-GCM` (fresh 96-bit IV, 128-bit tag, canonical payload AAD) + `HKDF`-derived `HMAC-SHA-256` `envelopeMacB64` authenticating header/wrappers/ciphertext + unauthenticated `envelopeSha256B64` pre-unlock idempotency digest. | Revised in Phase 2 (`AUD-01`) |
| `CRYPTO-002` | MEK & Independent Key Wrapping | Random 256-bit MEK encrypts vault payload. MEK wrapped independently by Primary KEK (`PBKDF2-HMAC-SHA-256`, 32-byte salt, `600,000` iterations default) and Recovery KEK (`HKDF-SHA-256`), each binding its own `wrapperKeyVersion` in wrapper AAD. | Revised in Phase 2 (`AUD-01`) |
| `CRYPTO-003` | Master PIN & Passphrase Mode | Custom accessible 6-digit numeric keypad + optional high-entropy Passphrase mode (`>= 12` chars, >= 3 character classes). Generic unlock errors, local progressive backoff, and honest disclosure that 6-digit PINs cannot resist offline GPU brute-force. | Fully Specified |
| `CRYPTO-004` | High-Entropy Recovery Secret | Independent 256-bit CSPRNG Recovery Secret encoded in exact 32-char Crockford Base32 (52 chars + 4-char SHA-256 checksum = **56 chars in 14 hyphenated groups of 4**), verified via 2-group challenge during onboarding, never derived from email/UID/sub. | Revised in Phase 2 (`AUD-02`) |
| `CRYPTO-005` | PIN Change & Paranoid Mode | PIN/passphrase change rewraps MEK (`wrappers.primary` + `primary.wrapperKeyVersion` + refreshed `envelopeMacB64`) without rewriting payload ciphertext and **without invalidating the offline Recovery Key**. Paranoid Mode irreversibly removes `wrappers.recovery` only after 3 checkboxes + `"DISABLE RECOVERY"` + current credential verification. | Revised in Phase 2 (`AUD-01`) |
| `CRYPTO-006` | Memory Lifecycle & Auto-Lock | Unwrapped MEK & decrypted records held strictly in closure/React memory; purged on Lock, configurable inactivity timeout (`1/5/10/15/30 min`), optional tab-hidden lock, account switch, or sign-out, with honest JS GC caveats. | Fully Specified |
| `PROD-002` | Banking Account CRUD | Full CRUD: bank identity/theme, holder name, nickname, account type, masked account number, IFSC, branch, `https://` Internet Banking URL, user ID, login password, transaction credential, customer ID, optional registered phone, encrypted notes, category (`Personal`, `Family`, `Business`), tags, favorite, archive, timestamps. | Fully Specified |
| `PROD-003` | Debit & Credit Cards | Multiple linked or standalone cards: holder, nickname, type (`Debit/Credit/Prepaid`), network (`Visa/Mastercard/RuPay/Amex/Diners/Other`), encrypted/masked card number (`•••• 1234`), expiry `MM/YY`, notes. CVV & ATM PIN excluded by default (`null`), opt-in only with explicit risk + non-PCI-DSS warning, cleared immediately if toggled off, and **always excluded from Emergency Printable Sheets**. | Revised in Phase 2 (`AUD-03`) |
| `PROD-004` | Verified Indian Bank Directory | Curated searchable directory of major Indian banks (e.g., SBI, HDFC, ICICI, Axis, Kotak, BoB, PNB, Canara) with monogram/logo, verified `https://` official website & netbanking URL, official toll-free phone (or `null`), `sourceUrl`, and `lastVerifiedDate`. Zero fabricated data. | Revised in Phase 2 (`AUD-11`) |
| `PROD-005` | Vault Dashboard & Organization | KPI summary (tabular numerals), live search across non-secret fields only, category/favorite/archive filters, Apple Wallet interactive stack + Grid/List views, recently accessed list (encrypted/in-memory), duplicate/archive/delete with confirmation. | Fully Specified |
| `PROD-006` | Reveal & Clipboard Controls | Sensitive fields masked by default; per-field Reveal/Hide with 20s auto-remask; manual copy with best-effort configurable clear (`15s/30s/60s/Off`, default 30s) and explicit OS clipboard-history caveat. | Fully Specified |
| `PROD-007` | Safe Share | Sanitized text summary (`Bank Name`, `Account Holder`, `Account Number`, `IFSC`, `Branch`, optional `Account Type` / `Official URL`) strictly excluding passwords, transaction credentials, user IDs, customer IDs, phone, notes, card numbers, CVVs, ATM PINs, and recovery keys; mandatory live preview modal before copy/share. | Fully Specified |
| `PROD-008` | Encrypted Backups, Restore & Print | Export/import `.zsecure` files (`<= 10 MB`, strict `zod` + SHA-256 + GCM/HMAC verification, timestamp/revision diff warning, explicit Replace vs. Record-Level Merge confirmation), Drive snapshot restore, and opt-in Emergency Printable Sheet with plaintext warning gate (**always excluding CVV and ATM PIN**). | Revised in Phase 2 (`AUD-03`) |
| `PROD-009` | User Settings | Manage display name (`members/{uid}`), Master PIN/Passphrase, test/rotate Recovery Key, Paranoid Mode, inactivity timeout, lock-on-tab-hidden, clipboard timer, expiry reminder window, theme, PWA install, Drive controls, Lock/Sign Out, and distinct deletion flows. | Fully Specified |
| `PROD-010` | Expiry Reminders | Computes upcoming card expiries (`30/60/90` days) locally inside unlocked vault using non-secret metadata only (nickname, network, last 4 digits, `MM/YY`). Never exposes full card number, CVV, or ATM PIN. | Fully Specified |
| `PROD-011` | Privacy, Terms & Deletion | Dedicated `/privacy-policy` and `/terms` with honest dependency disclosures (Firebase, Google Drive, Cloudflare Pages, browser storage) and distinct confirmed deletion actions (Local Cache Wipe, Remote Drive Vault Delete, Firestore Directory Entry Delete). | Fully Specified |
| `DRIVE-001` | Google Drive Vault Storage | App-owned `z-secure/` folder containing authoritative `vault.json` (with `appProperties.{revision, envelopeSha256}`), advisory `vault_meta.json`, and `backups/` retaining up to 3 latest timestamped encrypted snapshots. | Revised in Phase 2 (`AUD-05`) |
| `DRIVE-002` | Discovery, Duplicates & Missing File | `appProperties` discovery, cached Drive file IDs per account, duplicate `vault.json` detection routing to `SYNC_CONFLICT` (never silent deletion), `404` missing-file recovery guidance, and mandatory confirmation modal before destructive Drive deletions. | Fully Specified |
| `SYNC-001` | Conflict-Safe Synchronization | Local-first encrypted commit, authoritative `vault.json` pre-flight revision/digest check, backup-before-overwrite snapshot, non-fatal post-write pruning, idempotent retry matching `envelopeSha256B64`, and strict distinction between local save and confirmed cloud save. | Revised in Phase 2 (`AUD-05`) |
| `SYNC-002` | Conflict Resolution & Queue | Durable `syncQueue` in IndexedDB surviving offline/reloads; interactive `SYNC_CONFLICT` modal offering Export Local Backup First, Keep Local (archive remote), Use Remote (archive/export local), or Record-Level Merge. | Fully Specified |
| `STORAGE-001` | 11-State Storage Health | Evidence-based states (`HEALTHY`, `LOW_STORAGE`, `STORAGE_FULL`, `PERMISSION_REQUIRED`, `AUTHENTICATION_EXPIRED`, `NETWORK_UNAVAILABLE`, `RATE_LIMITED`, `SYNC_PENDING`, `SYNC_CONFLICT`, `SYNC_FAILED`, `UNKNOWN`). Reports `UNKNOWN` when Drive quota is unavailable—never guesses. | Fully Specified |
| `STORAGE-002` | Storage Recovery & Account Switch | Recovery actions (`https://one.google.com/storage`, Retry Sync, Reconnect Account, Connect Another Google Account, View Sanitized Sync Details), atomic Local-to-Drive key promotion, non-blocking local vault access during storage errors. | Revised in Phase 2 (`AUD-06`) |
| `STORAGE-003` | IndexedDB Cache & PWA | Versioned `z-secure-local-db` (`idb`) storing ciphertext envelopes only, safe migrations, browser eviction warnings when unsynced, installable PWA (`PWAInstallButton` + iOS instructions), and Workbox `NetworkOnly` exclusion for Drive/OAuth/Firebase/Firestore. | Fully Specified |
| `ADMIN-001` | Minimal Firestore Directory | `members/{uid}` storing strictly `{ displayName, joinedAt }` only—zero banking data, emails, credentials, or keys in Firestore. | Fully Specified |
| `ADMIN-002` | Verified Admin Portal (`/admin`) | Restricted to verified `avijit.connectify@gmail.com` (`admins/{uid}` `role == 'admin'` OR verified Google Sign-In bootstrap). Displays total count + cursor-paginated `{ displayName, joinedAt }` table; non-admins trigger zero admin queries. | Revised in Phase 2 (`AUD-04`) |
| `ADMIN-003` | Hardened `firestore.rules` | Default-deny catch-all, Eight Pillars validation (`isValidId`, `isValidMember`, `email_verified == true`, `request.time` immutability), zero client writes to `admins/{uid}`, linted with `@firebase/eslint-plugin-security-rules` and Dirty Dozen unit tested. | Revised in Phase 2 (`AUD-04`) |
| `TEST-001` | Automated & Acceptance QA | Complete test matrix (`AT-CRYPTO-01`–`10`, `AT-AUTH-01`–`03`, `AT-PROD-02`–`11`, `AT-DRIVE-01`–`04`, `AT-SYNC-01`–`05`, `AT-STOR-01`–`04`, `AT-ADMIN-01`–`04`, `AT-SEC-01`–`02`, `AT-UX-01`–`05`, `AT-DEPLOY-01`–`02`) with zero orphan requirements or dangling test IDs. | Revised in Phase 2 (`AUD-10`) |
| `DEPLOY-001` | Deployment & Security Headers | Private repo `z-connectify`, Cloudflare Pages hosting for `https://z-secure.info`, `.env.example` (zero secrets), `public/_headers` (CSP, HSTS, COOP, Referrer-Policy, Permissions-Policy), `public/_redirects` SPA fallback, GitHub Actions CI. | Revised in Phase 2 (`AUD-09`) |

---

## 3. Application Route Map (Canonical — 19 Screens)

| Route | Access Level | Screen / Purpose | Primary Req IDs |
| :--- | :--- | :--- | :--- |
| `/` | Public | Landing page (hero, fictional wallet cards, architecture SVG, Drive limits, FAQ, footer) | `UX-001`, `PROD-001` |
| `/auth` | Public (redirects if authed) | Sign-in screen (Google Sign-In + Firebase Passwordless Email-Link) & callback completion | `AUTH-001`, `AUTH-002` |
| `/onboarding` | Authenticated (no vault yet) | Drive connection step, Master PIN/Passphrase setup, 14-group Recovery Key & challenge | `CRYPTO-002`, `CRYPTO-004`, `DRIVE-001` |
| `/unlock` | Authenticated (vault locked) | Full-screen Master PIN keypad / Passphrase unlock, Recovery Key reset, account switch | `CRYPTO-003`, `AUTH-002` |
| `/vault` | Authenticated + Unlocked | Unified Vault Overview & Bank Accounts (KPIs, Wallet card stack, grid/list, search, expiry reminders, sync strip) | `PROD-005`, `PROD-010`, `STORAGE-001` |
| `/vault/accounts/new` | Authenticated + Unlocked | Create Bank Account form (with Verified Indian Bank Directory picker) | `PROD-002`, `PROD-004` |
| `/vault/accounts/:id` | Authenticated + Unlocked | Sensitive Credential Detail View (masked fields, reveal/copy, Safe Share, linked cards) | `PROD-002`, `PROD-006`, `PROD-007` |
| `/vault/accounts/:id/edit` | Authenticated + Unlocked | Edit Bank Account form | `PROD-002` |
| `/vault/cards` | Authenticated + Unlocked | Debit & Credit Cards wallet gallery & list | `PROD-003`, `PROD-005` |
| `/vault/cards/new` | Authenticated + Unlocked | Create Payment Card form (CVV & ATM PIN excluded by default with opt-in risk gate) | `PROD-003` |
| `/vault/cards/:id/edit` | Authenticated + Unlocked | Edit Payment Card form | `PROD-003` |
| `/vault/directory` | Authenticated + Unlocked | Searchable Verified Indian Banking Directory | `PROD-004` |
| `/vault/backups` | Authenticated + Unlocked | Encrypted Backups (`.zsecure` export/import), Drive snapshot restore, Opt-in Emergency Printable Sheet | `PROD-008`, `DRIVE-001` |
| `/vault/sync` | Authenticated + Unlocked | Google Drive Storage Health (11 states), Account Binding, Conflict Resolution, Sanitized Diagnostics | `STORAGE-001`, `STORAGE-002`, `SYNC-001`, `SYNC-002` |
| `/vault/settings` | Authenticated + Unlocked | Profile, Change PIN/Passphrase, Test/Rotate Recovery Key, Paranoid Mode, Auto-Lock, Theme, PWA, Danger Zone | `PROD-009`, `CRYPTO-005`, `PROD-011` |
| `/admin` | Verified Admin Only | Admin Member Directory (`{ displayName, joinedAt }` only) + Privacy Scope attestation | `ADMIN-001`, `ADMIN-002`, `ADMIN-003` |
| `/privacy-policy` | Public | Privacy Policy & Honest Dependency Disclosures | `PROD-011` |
| `/terms` | Public | Terms of Service & Non-Custodial / Non-PCI-DSS Disclaimers | `PROD-011` |
| `/error` | Public / Any | Generic Error Boundary Recovery Screen (zero secret/stack leaks) | `UX-004` |
| `*` (`/404`) | Public / Any | Not Found Screen with safe return links | `UX-004` |

---

## 4. System Architecture Diagram

```mermaid
flowchart TB
    subgraph Browser["Client Browser / Installable PWA (Trusted Execution Boundary — Vulnerable to Active XSS / Malicious Extensions)"]
        UI["React 19 + TypeScript + Tailwind v4 UI<br/>(Landing, Auth, PIN/Passphrase Pad, Vault Workspace, Admin)"]
        MEM["Volatile JS Memory Only<br/>• Non-Extractable MEK CryptoKey + Envelope MAC Key<br/>• Decrypted VaultPayload<br/>• Google Drive OAuth Access Token"]
        CRYPTO["Web Crypto Engine<br/>• AES-256-GCM (96-bit IV, 128-bit Tag, AAD)<br/>• PBKDF2-HMAC-SHA-256 (600k iters, 32B salt)<br/>• HKDF-SHA-256 Recovery Wrap + Envelope HMAC-SHA-256<br/>• 256-bit Crockford Base32 Recovery Key (14×4 + checksum)"]
        SYNC["Conflict-Safe Sync & 11-State Health Engine<br/>• Authoritative vault.json Revision/Digest Check<br/>• Pre-Write Snapshot Manager<br/>• Local-to-Drive Key Promotion"]
        IDB[("IndexedDB: z-secure-local-db<br/>• vaultEnvelopes (Ciphertext Only)<br/>• syncQueue (Durable Pending Edits)<br/>• driveBinding & securityThrottle")]
        SW["PWA Service Worker (Workbox)<br/>• Static App Shell Precache Only<br/>• Strict NetworkOnly: Drive, OAuth, Firebase Auth, Firestore"]
    end

    subgraph Identity["Firebase Auth & Google OAuth"]
        FBA["Firebase Authentication<br/>• Google Sign-In (Popup)<br/>• Passwordless Email-Link"]
        OAUTH["Google OAuth 2.0<br/>• Least-Privilege Scope: drive.file"]
    end

    subgraph UserDrive["User-Owned Google Drive (Cloud Storage Boundary)"]
        DRV["Google Drive API v3<br/>z-secure/<br/>├── vault.json (Authoritative Encrypted Envelope + appProperties)<br/>├── vault_meta.json (Advisory Sync Metadata)<br/>└── backups/ (Latest 3 Pre-Write Encrypted Snapshots)"]
    end

    subgraph FirebaseCloud["Firebase Firestore (Operator-Managed Minimal Metadata)"]
        FS[("Firestore Database<br/>• members/{uid}: {displayName, joinedAt}<br/>• admins/{uid}: {role: 'admin', provisionedAt}<br/>• Enforced by Hardened firestore.rules")]
        ADMIN_SCRIPT["Optional Serverless Admin Script<br/>(Trusted CLI / Cloud Function — Outside SPA)"]
    end

    subgraph Edge["Cloudflare Pages Edge (https://z-secure.info)"]
        CDN["Static SPA Assets + _redirects<br/>+ _headers (CSP, HSTS, COOP, Referrer-Policy)"]
    end

    CDN -.->|"HTTPS + Strict Headers"| Browser
    UI <--> MEM
    MEM <--> CRYPTO
    CRYPTO <--> IDB
    UI --> SYNC
    SYNC <--> IDB
    SYNC <-->|"HTTPS + In-Memory Bearer Token"| DRV
    UI <-->|"Auth / Reauth"| FBA
    UI <-->|"drive.file Consent"| OAUTH
    UI <-->|"Auth-Gated Minimal Directory"| FS
    ADMIN_SCRIPT -.->|"Privileged Role Provisioning"| FS
    SW -.->|"Static Assets Only"| UI
```

---

## 5. Data-Flow Diagrams

### 5.1 Authoritative Conflict-Safe Write & Sync Flow
```mermaid
sequenceDiagram
    actor User
    participant UI as Vault UI
    participant Crypto as Web Crypto (MEK + MAC Key in RAM)
    participant IDB as IndexedDB (Encrypted)
    participant Sync as Sync Engine
    participant Drive as Google Drive API v3

    User->>UI: Save edited bank account or card
    UI->>Crypto: Encrypt VaultPayload (AES-256-GCM + fresh 96-bit IV) + compute HMAC-SHA-256 envelopeMacB64
    Crypto-->>UI: EncryptedVaultEnvelope (rev N+1)
    UI->>IDB: Atomic write encrypted envelope + syncQueue entry
    IDB-->>UI: Local commit confirmed
    UI-->>User: "Saved locally (encrypted) · Syncing to Google Drive..."

    Sync->>Drive: GET vault.json metadata (version, appProperties) &/or envelope
    alt Remote envelopeSha256B64 === local envelopeSha256B64
        Sync->>IDB: Idempotent reconcile (clear queue, update lastConfirmedSyncAt)
        Sync-->>User: Status: HEALTHY
    else Remote revision === local baseRemoteRevision (or no remote file yet)
        opt Existing remote vault.json present
            Sync->>Drive: Upload pre-update snapshot to z-secure/backups/
            Note right of Drive: If 403 storageQuotaExceeded here, ABORT safely without touching vault.json
        end
        Sync->>Drive: PATCH/POST vault.json (with appProperties.revision & envelopeSha256)
        Drive-->>Sync: 200 OK (Authoritative Cloud Write Confirmed)
        Sync->>Drive: Non-fatal prune backups/ beyond latest 3 + update advisory vault_meta.json
        Sync->>IDB: Update baseRemoteRevision = N+1, clear syncQueue, record lastConfirmedSyncAt
        Sync-->>User: Status: HEALTHY ("Synced to Google Drive")
    else Remote revision > local baseRemoteRevision (or duplicate vault.json detected)
        Sync-->>User: Status: SYNC_CONFLICT (No blind overwrite; open Conflict Resolution UI)
    else Drive returns 403 storageQuotaExceeded / 401 / 429 / Network Error / 5xx
        Sync->>IDB: Retain local encrypted envelope & syncQueue untouched
        Sync-->>User: Status: STORAGE_FULL / AUTHENTICATION_EXPIRED / RATE_LIMITED / NETWORK_UNAVAILABLE / SYNC_FAILED
    end
```

### 5.2 Key Derivation, Verification & Unlock Flow
```mermaid
sequenceDiagram
    actor User
    participant Unlock as Unlock UI (6-Digit Keypad / Passphrase)
    participant IDB as IndexedDB
    participant Crypto as Web Crypto Engine
    participant RAM as Volatile Memory

    User->>Unlock: Enter Master PIN or Passphrase
    Unlock->>IDB: Load EncryptedVaultEnvelope
    Unlock->>Crypto: Validate zod schema + unauthenticated envelopeSha256B64 pre-check
    Unlock->>Crypto: PBKDF2-HMAC-SHA-256(secret, primary.kdf.salt, primary.kdf.iterations)
    Crypto->>Crypto: AES-256-GCM Unwrap MEK (AAD includes primary.wrapperKeyVersion)
    alt Primary Unwrap Succeeded
        Crypto->>Crypto: Derive Envelope MAC Key via HKDF-SHA-256(MEK, "z-secure-envelope-mac-v1")
        Crypto->>Crypto: Verify constant-time HMAC-SHA-256 envelopeMacB64 over canonical header + wrappers + payload
        Crypto->>Crypto: AES-256-GCM Decrypt payload (AAD: cryptoVersion, schemaVersion, vaultId)
        Crypto->>Crypto: Validate decrypted JSON with VaultPayloadSchema
        Crypto-->>RAM: Store non-extractable MEK + MAC Key + VaultPayload; zero raw MEK bytes
        Unlock-->>User: Open Vault Dashboard (reset local backoff throttle)
    else Auth Tag or MAC Invalid
        Crypto-->>Unlock: DecryptionError (zero plaintext returned)
        Unlock-->>User: Increment local throttle delay; show generic "Incorrect PIN or passphrase"
    end
```

---

## 6. Trust Boundaries

| Boundary | Trusted Inside | Untrusted / Threat Surface Outside | Controls Enforced |
| :--- | :--- | :--- | :--- |
| **B1: Browser Runtime ↔ Local Storage (IndexedDB)** | Volatile RAM MEK, MAC key, decrypted records while unlocked | Physical device capture, local browser profile extraction, browser disk eviction | Ciphertext-only IndexedDB persistence (`CRYPTO-006`); zero MEK/PIN/plaintext/OAuth tokens persisted; eviction warnings when `syncQueue` non-empty. |
| **B2: Browser Client ↔ Google Drive** | Local encryption, HMAC verification, conflict checks | Compromised Google account, tampered Drive files, offline copy of `vault.json` | AES-256-GCM + keyed `envelopeMacB64` anti-rollback/tamper check + PBKDF2 (`600k` iters) + optional Passphrase mode; `drive.file` least-privilege scope. |
| **B3: Browser Client ↔ Firebase / Firestore** | Verified Firebase Auth user session | Direct Firestore API calls bypassing SPA, spoofed emails, privilege escalation payloads | Hardened Eight-Pillars `firestore.rules` with `email_verified == true`, `admins/{uid}` `role == 'admin'` check, `allow write: if false;` on `admins`, zero banking secrets in Firestore. |
| **B4: Browser Client ↔ External Bank Portals** | Curated verified Indian bank directory & strict URL parser | Phishing links, `javascript:`/`data:` URI injection, reverse tabnabbing | Strict `https:`-only URL validation, `rel="noopener noreferrer"`, explicit external link indicator, Cloudflare Pages CSP headers. |
| **B5: Device / OS / Browser Extensions** | **OUT OF TRUST BOUNDARY** | OS malware, keyloggers, screen capture, malicious extensions, active XSS | Explicitly disclosed residual risk (`SECURITY_ARCHITECTURE.md`); mitigated via defense-in-depth (strict CSP, React escaping, minimal audited deps). |

---

## 7. Non-Functional Requirements & Governance

- **Performance**: PBKDF2 (`600,000` iterations) unlock completes in ~250–900ms on modern devices; routine UI transitions settle in `<= 200ms`.
- **Offline Availability**: Installed PWA serves cached static app shell offline; cached encrypted IndexedDB vault unlocks and edits locally while offline, queuing encrypted syncs safely.
- **Accessibility**: WCAG 2.1 AA contrast across Dark and Light themes, keyboard-complete PIN pad and modals, screen-reader labels without leaking masked secrets, and `prefers-reduced-motion` support.
- **Change Control**: Governed by `DECISIONS_AND_CONSTRAINTS.md` §7. Any change to crypto envelopes, security invariants, or Firestore authorization rules requires updating the specification and acceptance tests first.
