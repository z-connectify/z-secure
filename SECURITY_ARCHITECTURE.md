# z-secure — Final Security Architecture & Threat Model

> **Phase:** Phase 2 of 3 — Audited & Finalized Specification  
> **Primary Requirements:** `CRYPTO-001`–`CRYPTO-006`, `AUTH-001`–`AUTH-004`, `ADMIN-001`–`ADMIN-003`, `DEPLOY-001`  
> **Phase 2 Critical & High Fixes Applied:**
> - `AUD-01` (Critical): Added per-wrapper `wrapperKeyVersion` AAD isolation so PIN changes never break offline Recovery Keys, plus keyed `HMAC-SHA-256` `envelopeMacB64` (HKDF-derived from MEK) authenticating all envelope metadata against revision rollback / `authMode` / `paranoidMode` tampering.
> - `AUD-02` (Critical): Standardized Recovery Key to exact 32-char Crockford Base32 (52 chars + 4-char SHA-256 checksum = 56 chars in 14×4 groups).
> - `AUD-03` (Critical): Enforced opt-in CVV/ATM PIN wipe-on-disable and unconditional exclusion from Emergency Printable Sheets.
> - `AUD-04` (Critical): Hardened `firestore.rules` `isAdmin()` to verify `get(/admins/$(uid)).data.role == 'admin'` alongside verified Google bootstrap for `avijit.connectify@gmail.com`.
> - `AUD-07` (High): Specified provider-aware reauthentication for Google vs. Email-Link users.
> - `AUD-09` (Medium): Finalized Cloudflare Pages CSP + `COOP: same-origin-allow-popups` + HSTS headers.

---

## 1. Realistic Threat Model

z-secure models real-world browser and cloud threats transparently without claiming impossible guarantees.

| Threat ID | Threat Scenario | Attack Vector / Capability | Mitigation Strategy | Residual Risk (Honest Disclosure) |
| :--- | :--- | :--- | :--- | :--- |
| **T-01** | **XSS or Compromised JS / Dependency** | Malicious script or compromised npm dependency executes inside `https://z-secure.info`. | Strict React escaping (zero `dangerouslySetInnerHTML`), `https:`-only URL validation, Cloudflare Pages edge CSP (`DEPLOY-001`), minimal audited deps. | **High Residual Risk**: Active JS in the app origin can read volatile RAM MEK, decrypted vault state, and Drive token while unlocked. Client-side crypto cannot defeat active XSS. |
| **T-02** | **Compromised Device / Malicious Extension** | OS malware, keylogger, screen recorder, or privileged browser extension inspects DOM, keys, or clipboard. | Masked-by-default fields, 20s auto-remask, best-effort 30s clipboard clear, inactivity auto-lock. | **Out of Scope**: No web app can defend against a compromised OS or host-level extension. Disclosed in `/terms`. |
| **T-03** | **Stolen Google Account / Tampered `vault.json`** | Attacker copies `z-secure/vault.json` or snapshots, or tampers with header fields (`revision`, `paranoidMode`, `authMode`). | AES-256-GCM payload encryption (256-bit MEK), PBKDF2-HMAC-SHA-256 (`>= 600,000` iterations, 32B salt), and keyed `HMAC-SHA-256` `envelopeMacB64` authenticating the entire envelope header + wrappers + ciphertext (`AUD-01`). | **Critical 6-Digit PIN Caveat**: A 6-digit numeric PIN has only $10^6$ combinations (~19.93 bits). Against a stolen `vault.json`, GPU brute-force can crack a 6-digit PIN offline in minutes to hours even at 600k PBKDF2 iterations. Users requiring strong offline confidentiality **must** use Passphrase Mode (`>= 12` chars). |
| **T-04** | **Stolen Application Session (Firebase Auth)** | Attacker hijacks an active Firebase session on a shared device. | Vault stays cryptographically locked behind Master PIN/Passphrase; MEK never persisted; Drive OAuth token is RAM-only; destructive remote/account deletions require provider-aware reauthentication/confirmation. | Attacker could read minimal `members/{uid}` (`displayName`, `joinedAt`), or copy encrypted IndexedDB envelope (subject to T-03). |
| **T-05** | **Offline Guessing of Weak 6-Digit PIN** | Attacker extracts IndexedDB or Drive `vault.json` and runs offline PBKDF2 guesses. | Local progressive delay deters casual device shoulder-surfing; Passphrase Mode (`>= 12` chars, 3 character classes) delivers strong offline resistance; honest onboarding/settings disclosure. | Client-side progressive backoff is **NOT** enforceable against an offline file copy. Never claimed as server-enforced rate limiting. |
| **T-06** | **Local Browser Profile Extraction or Eviction** | Forensic copy of IndexedDB, or OS/browser evicting IndexedDB under storage pressure. | Zero plaintext credentials, zero MEK, zero PINs, and zero OAuth tokens in IndexedDB/`localStorage`/`sessionStorage`. Explicit eviction warnings whenever `syncQueue` has unsynced edits. | Encrypted IndexedDB copy subject to T-03; unsynced local edits lost if browser site data is cleared before Drive sync. |
| **T-07** | **Drive API Errors, Partial Writes & Concurrent Edits** | Network drops, `403 storageQuotaExceeded`, `401`, `429`, partial `vault_meta.json` write, or multi-device offline edits. | `vault.json` authoritative conflict detection (`AUD-05`), pre-overwrite backup snapshot, idempotent retry matching `envelopeSha256B64`, never deleting remote vault/backups automatically on failure. | Extended Drive outage or full quota keeps recent edits local-only until resolved or exported via `.zsecure`. |
| **T-08** | **Malformed or Malicious `.zsecure` Backup** | Crafted import file attempting prototype pollution, OOM DoS, header spoofing, or silent overwrite. | Hard `10 MB` file cap, strict `zod` schema validation, SHA-256 corruption pre-check, AES-GCM unwrap + `envelopeMacB64` verification before parsing plaintext, mandatory diff & confirmation modal. | Corrupted/tampered archives rejected cleanly with zero mutation of active vault. |
| **T-09** | **Cross-Account Vault Mixing** | User switches Firebase or Google Drive account on a shared browser, or transitions from Local-Only to Drive. | Strict `accountKey` (`${firebaseUid}::${driveOwnerEmail \|\| 'local'}`) partitioning, atomic Local-to-Drive key promotion (`AUD-06`), immediate RAM wipe on sign-out, explicit side-by-side identity display (`AUTH-003`). | Dual-account binding is explicitly surfaced so users always see which Drive stores the vault. |
| **T-10** | **Privilege Escalation to `/admin` or Firestore** | Regular user modifies client JS or queries Firestore directly to list `members` or write `admins`. | Default-deny `firestore.rules`, `email_verified == true`, `admins/{uid}` `role == 'admin'` verification (`AUD-04`), `allow write: if false;` on `admins/{uid}`, `list /members` restricted to `isAdmin()`. | Admin compromise requires compromising the verified admin Google account or Firebase project IAM. |
| **T-11** | **Secret Leakage via Logs, Clipboard, URLs, Print, SW Cache** | Secrets emitted to `console.*`, URLs, Service Worker caches, clipboard history, or printed sheets. | Sanitized logging (zero vault payloads/tokens), zero secrets in URLs/analytics, Workbox `NetworkOnly` for Drive/OAuth/Firebase/Firestore, 30s best-effort clipboard clear, opt-in print warning gate that **always excludes CVV and ATM PIN** (`AUD-03`). | OS clipboard managers and OS screenshots cannot be blocked by browsers; honestly disclosed (`PROD-006`). |

---

## 2. Cryptographic Envelope Design (`CRYPTO-001`, `CRYPTO-002`, `AUD-01`, `AUD-02`)

All cryptographic operations execute strictly via the browser **Web Crypto API (`crypto.subtle` & `crypto.getRandomValues`)** in a Secure Context (`HTTPS` or `localhost`). If Web Crypto is unavailable, z-secure fails closed with an incompatibility screen—never falling back to plaintext or unvetted JS ciphers.

### 2.1 Cryptographic Primitives & Parameters
- **Symmetric Cipher**: `AES-256-GCM`
  - Key length: `256 bits` (`32 bytes`)
  - Nonce / IV: `96 bits` (`12 bytes`) freshly generated via `crypto.getRandomValues` on **every** payload encryption and **every** key wrap. Nonce reuse under the same key is strictly forbidden.
  - Authentication Tag: `128 bits` (`16 bytes`).
- **Primary KDF**: `PBKDF2` with `HMAC-SHA-256`
  - Salt: `256 bits` (`32 bytes`) CSPRNG random salt, regenerated on every PIN/passphrase change.
  - Work Factor: Default `600,000` iterations (stored explicitly in `wrappers.primary.kdf.iterations`), benchmarked to remain backward-compatible with future increases.
  - *Honest KDF Trade-off*: PBKDF2-HMAC-SHA-256 is natively accelerated across mobile/desktop Web Crypto without WASM OOM risk, but is **not memory-hard** like Argon2id. `cryptoVersion` + `kdf.algorithm` reserve a clean forward migration path to Argon2id in `cryptoVersion: 2`.
- **Recovery KDF & Subkey Derivation**: `HKDF-SHA-256`
  - Recovery KEK: `HKDF-SHA-256(ikm = recoveryRaw32Bytes, salt = recoverySalt32Bytes, info = "z-secure-recovery-wrap-v1")` → `AES-256-GCM` key.
  - Envelope MAC Key (`AUD-01`): `HKDF-SHA-256(ikm = rawMek32Bytes, salt = utf8(vaultId), info = "z-secure-envelope-mac-v1")` → non-extractable `HMAC-SHA-256` key (held in RAM alongside the non-extractable `AES-GCM` payload `CryptoKey`).

### 2.2 Key Hierarchy, Independent Per-Wrapper Versioning & Envelope MAC (`AUD-01`)
```text
                    ┌──────────────────────────────────────────┐
                    │   Master Encryption Key (MEK, 256-bit)   │
                    │   Generated once via CSPRNG (32 bytes)   │
                    └───────┬──────────────────────────┬───────┘
                            │                          │
        ┌───────────────────┼──────────────┐           └───────────────────────────┐
        ▼                   ▼              ▼                                       ▼
┌──────────────────┐ ┌──────────────┐ ┌───────────────────────────┐ ┌─────────────────────────────┐
│ Payload Cipher   │ │ Envelope MAC │ │ Primary Wrapper           │ │ Recovery Wrapper (Optional) │
│ AES-256-GCM      │ │ HMAC-SHA-256 │ │ PBKDF2-HMAC-SHA-256       │ │ HKDF-SHA-256                │
│ Fresh 96-bit IV  │ │ HKDF(MEK)    │ │ (PIN/Passphrase + 32B salt│ │ (256-bit Recovery Secret +  │
│ Payload AAD:     │ │ Authenticates│ │  + >=600k iterations)     │ │  32B salt)                  │
│ {cryptoVersion,  │ │ header +     │ │ Wrapper AAD binds:        │ │ Wrapper AAD binds:          │
│  schemaVersion,  │ │ wrappers +   │ │ {cryptoVersion, vaultId,  │ │ {cryptoVersion, vaultId,    │
│  vaultId}        │ │ payload IV & │ │  wrapperType: "primary",  │ │  wrapperType: "recovery",   │
│                  │ │ ciphertext   │ │  wrapperKeyVersion: P}    │ │  wrapperKeyVersion: R}      │
└──────────────────┘ └──────────────┘ └───────────────────────────┘ └─────────────────────────────┘
```

**Why This Resolves Both Phase 1 Critical Flaws (`AUD-01`):**
1. **PIN Change Never Breaks Offline Recovery Keys**: `wrappers.primary` tracks its own `wrapperKeyVersion` ($P$), and `wrappers.recovery` tracks its own `wrapperKeyVersion` ($R$). Changing the Master PIN or upgrading to Passphrase Mode increments $P \to P+1$ and rewraps `wrappers.primary` **without** touching `wrappers.recovery` ($R$) and **without** decrypting or re-encrypting `payload.ciphertextB64`! The user's saved offline 256-bit Recovery Key continues working reliably. Rotating the Recovery Key increments $R \to R+1$.
2. **Cryptographic Header & Anti-Rollback Protection**: Every envelope write or key rewrap computes `envelopeMacB64 = HMAC-SHA-256(envelopeMacKey, canonicalJson({ format, cryptoVersion, schemaVersion, vaultId, revision, paranoidMode, authMode, updatedAt, wrappers, payload }))`. Upon unlock (immediately after unwrapping `MEK`), `envelopeMacB64` is verified in constant time **before** accepting the envelope—cryptographically defeating Drive-side tampering of `revision`, `paranoidMode`, `authMode`, or wrapper metadata!
3. **Clear Separation of `envelopeSha256B64`**: The unkeyed `envelopeSha256B64` field is explicitly designated strictly as a **non-cryptographic corruption pre-check & pre-unlock sync idempotency digest** (usable before the vault is unlocked), never as a tamper-resistance control.

### 2.3 Independent 256-Bit Recovery Key Format (`CRYPTO-004`, `AUD-02`)
- **Entropy**: 32 bytes (`256 bits`) from `crypto.getRandomValues`—strictly independent of email, Firebase UID, Google `sub`, or timestamps.
- **Canonical Encoding**: Exact 32-character **Crockford Base32** alphabet: `0123456789ABCDEFGHJKMNPQRSTVWXYZ` (excludes `I`, `L`, `O`, `U`).
  - 256 bits encodes into exactly **52 Base32 characters**.
  - A 20-bit (**4 Base32 character**) checksum derived from `SHA-256(raw32Bytes)` is appended → **56 characters total**.
  - Displayed as **14 hyphenated groups of 4 characters** (`XXXX-XXXX-...-XXXX`).
  - Parser normalizes user input to uppercase, strips hyphens/whitespace, maps common transcription typos (`O→0`, `I→1`, `L→1`), validates 56-char length, and verifies the 4-char SHA-256 checksum before attempting HKDF unwrap.
- **Verification**: Onboarding mandates confirming 2 randomly chosen groups before activating the vault. Recovery Key is **never** persisted in plaintext anywhere.

---

## 3. Key Lifecycle, PIN Change, Paranoid Mode & High-Risk Card Policy

### 3.1 In-Memory Lifecycle & Auto-Lock (`CRYPTO-006`)
- On unlock, `rawMek` (32 bytes) is imported into a non-extractable `AES-GCM` `CryptoKey` and used to derive the non-extractable `HMAC-SHA-256` `envelopeMacKey`, then `rawMek.fill(0)` runs immediately in a `finally` block.
- Lock triggers: Manual **Lock Vault**, configurable inactivity timer (`1 / 5 / 10 / 15 / 30 min`), optional `visibilitychange` tab-hidden lock, account switch, or sign-out.
- On lock: `CryptoKey` references and decrypted `VaultPayload` are cleared to `null`, clipboard timer cancelled, navigation redirected to `/unlock`.
- *Honest JS GC Disclosure*: Clearing references minimizes exposure window, but JavaScript runtimes cannot guarantee immediate physical RAM zeroing of immutable strings.

### 3.2 PIN / Passphrase Change & Local Rate Limiting (`CRYPTO-003`, `CRYPTO-005`)
- **Local Anti-Guessing Throttle**: IndexedDB `securityThrottle` enforces progressive delays (`0s` for attempts 1–3, `15s` on 4th, `60s` on 5th, `5m` on 6th, `15m` on 7th+). Explicitly labeled as a local convenience deterrent, never server-enforced rate limiting.
- **PIN Change**: Requires verifying the current Master PIN/Passphrase (unwraps `rawMek` transiently in a `finally`-zeroed buffer), generates fresh 32B salt + 12B IV, increments `primary.wrapperKeyVersion`, rewraps `wrappers.primary`, recomputes `envelopeMacB64` + `envelopeSha256B64`, increments `revision`, and commits locally + syncs to Drive. `payload.ciphertextB64` and `wrappers.recovery` remain untouched.
- **Full MEK Rotation (Advanced)**: Generates a brand-new 256-bit MEK, re-encrypts `VaultPayload` with a fresh IV, and rewraps under both primary and recovery (if enabled) wrappers.

### 3.3 Paranoid Mode (`CRYPTO-005`)
- Activation requires: 3 explicit acknowledgement checkboxes + typed `"DISABLE RECOVERY"` + current Master credential verification.
- Removes `wrappers.recovery` (`null`), sets `paranoidMode: true`, recomputes `envelopeMacB64`, commits locally and syncs to Drive.
- Explicitly warns that older snapshots in `z-secure/backups/` may still contain the previous recovery wrapper, offering an optional confirmed Full MEK Rotation + confirmed backup purge.
- Permanently unrecoverable if Master PIN/Passphrase is forgotten while active.

### 3.4 High-Risk Card Data Policy (CVV & ATM PIN — `PROD-003`, `AUD-03`)
- **Locked Policy (`DEC-02`)**:
  1. `cvv` and `atmPin` are **excluded by default** (`null`, `highRiskConsentAccepted: false`).
  2. Opting in requires checking an explicit per-card risk consent accompanied by a non-PCI-DSS disclaimer (*"z-secure is a personal encrypted vault, not a PCI DSS-certified cardholder data environment"*).
  3. Toggling opt-in **off** immediately overwrites `cvv = null` and `atmPin = null` on save.
  4. **Unconditional Exclusions**: `cvv` and `atmPin` are **never** rendered in Dashboard previews, Search indices, Safe Share, Card Expiry Reminders, **Emergency Printable Sheets** (even if credentials are printed), console logs, URLs, or Firestore.

---

## 4. Authentication & Google OAuth Security (`AUTH-001`–`AUTH-004`, `AUD-07`)

### 4.1 Firebase Authentication & Provider-Aware Reauthentication (`AUD-07`)
- **Sign-In Methods**:
  1. **Google Sign-In**: `signInWithPopup(auth, googleProvider)` requesting `drive.file`.
  2. **Firebase Passwordless Email-Link Sign-In**: `sendSignInLinkToEmail` + `signInWithEmailLink`. Always labeled as an email sign-in link, never an OTP. Requires enabling Email-Link in Firebase Console and allowlisting `z-secure.info`.
- **Provider-Aware Reauthentication Policy**:
  - *Master PIN / Passphrase Change & Paranoid Mode*: Always verified cryptographically by unwrapping the local vault with the current Master credential (works seamlessly for both Google and Email-Link users, including offline).
  - *Delete Remote Google Drive Vault*: Requires active verified Drive OAuth token + typed confirmation phrase `"DELETE DRIVE VAULT"` (and Google popup reauth if token expired).
  - *Delete Firebase Account / Directory Entry*: For Google Sign-In users, invokes `reauthenticateWithPopup` if auth age `> 15 min`; for Email-Link users, confirms via fresh email-link reauth (or explicit confirmation modal for `members/{uid}` deletion).

### 4.2 Google Drive OAuth (`drive.file`)
- **Scope**: Strictly `https://www.googleapis.com/auth/drive.file` (plus standard identity email to display connected Drive owner).
- **Volatile Token Invariant**: Access token exists **strictly in JS module memory**, never in `localStorage`, `sessionStorage`, IndexedDB, cookies, or logs. Cleared on sign-out, disconnect, or HTTP `401`.
- **Zero Embedded Secrets**: Only public Firebase Web App config and public Google OAuth Web Client ID exist in client code; zero OAuth client secrets or Firebase Admin private keys ever enter the SPA or git repo.

---

## 5. Firestore Authorization & Admin Security (`ADMIN-001`–`ADMIN-003`, `AUD-04`)

### 5.1 Data Minimization Invariant
Firestore stores **ZERO** banking credentials, card numbers, PINs, encryption keys, recovery keys, or vault ciphertexts.
- `members/{uid}`: `{ displayName: string (1–80 chars), joinedAt: timestamp }`
- `admins/{uid}`: `{ role: 'admin', provisionedAt: timestamp }` (strictly unwritable from client: `allow write: if false;`)

### 5.2 Hardened `firestore.rules` Specification (`AUD-04`)
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    function isEmailVerified() {
      return isSignedIn() && request.auth.token.email_verified == true;
    }

    function isValidId(id) {
      return id is string && id.size() >= 1 && id.size() <= 128 && !id.matches('.*[/\\\\].*');
    }

    function isAdmin() {
      return isEmailVerified() && (
        (
          exists(/databases/$(database)/documents/admins/$(request.auth.uid))
          && get(/databases/$(database)/documents/admins/$(request.auth.uid)).data.role == 'admin'
        )
        || (
          request.auth.token.email == 'avijit.connectify@gmail.com'
          && request.auth.token.firebase.sign_in_provider == 'google.com'
        )
      );
    }

    function isValidMember(data) {
      return data.keys().hasAll(['displayName', 'joinedAt'])
        && data.keys().hasOnly(['displayName', 'joinedAt'])
        && data.displayName is string
        && data.displayName.size() >= 1
        && data.displayName.size() <= 80
        && data.joinedAt is timestamp;
    }

    match /members/{uid} {
      allow get: if isSignedIn() && isValidId(uid) && (request.auth.uid == uid || isAdmin());
      allow list: if isAdmin();
      allow create: if isEmailVerified() && isValidId(uid) && request.auth.uid == uid
        && isValidMember(request.resource.data)
        && request.resource.data.joinedAt == request.time;
      allow update: if isEmailVerified() && isValidId(uid) && request.auth.uid == uid
        && isValidMember(request.resource.data)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['displayName'])
        && request.resource.data.joinedAt == resource.data.joinedAt;
      allow delete: if isSignedIn() && isValidId(uid) && (request.auth.uid == uid || isAdmin());
    }

    match /admins/{uid} {
      allow get: if isSignedIn() && isValidId(uid) && request.auth.uid == uid;
      allow list, create, update, delete: if false;
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```
- **Enforcement Guarantee**: Even if a malicious user bypasses client routing to visit `/admin` or calls Firestore directly, `list /members` and writes to `admins/{uid}` are independently denied by Firestore.

---

## 6. Local Storage, Service Worker & Cloudflare Pages Edge Headers (`STORAGE-003`, `DEPLOY-001`, `AUD-09`)

### 6.1 Browser Storage Boundaries
- **IndexedDB (`z-secure-local-db`)**: Encrypted envelopes, encrypted/non-secret sync queue metadata, Drive binding IDs, local unlock throttle. Zero plaintext credentials or unwrapped keys.
- **`localStorage`**: Strictly theme (`dark`/`light`/`system`) and UI view mode (`stack`/`grid`/`list`) only.
- **`sessionStorage`**: Ephemeral email-link hint only (cleared immediately on completion). Zero tokens or secrets.

### 6.2 Service Worker Strict Exclusions
Workbox (`vite-plugin-pwa`) enforces `NetworkOnly` for:
- `https://www.googleapis.com/*`, `https://oauth2.googleapis.com/*`, `https://accounts.google.com/*`
- `https://identitytoolkit.googleapis.com/*`, `https://securetoken.googleapis.com/*`, `https://firestore.googleapis.com/*`
- Any request with an `Authorization` header.

### 6.3 Production Cloudflare Pages Headers (`public/_headers` — `AUD-09`)
```text
/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Content-Security-Policy: default-src 'self'; script-src 'self' https://apis.google.com https://accounts.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://*.googleusercontent.com; connect-src 'self' https://*.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://accounts.google.com; frame-src 'self' https://accounts.google.com https://*.firebaseapp.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
```
*(Note: `frame-ancestors 'none'` is applied strictly in Cloudflare Pages edge headers for `z-secure.info`, never breaking AI Studio's preview iframe during development. `Cross-Origin-Opener-Policy: same-origin-allow-popups` is required so Firebase `signInWithPopup` can communicate across origins cleanly.)*
