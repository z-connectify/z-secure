# z-secure — Final Decisions, Security Invariants, Constraints & Audit Control

> **Phase:** Phase 2 of 3 — Audited & Finalized Specification  
> **Purpose:** Authoritative decision ledger separating Confirmed & Fixed decisions, Decisions Resolved During Phase 2 Review, Unresolved Non-Blocking operational items, Blocking items (none remaining), Security Invariants, and Prohibited Shortcuts.

---

## 1. Fixed Project Identity (Immutable)

| Attribute | Fixed Value |
| :--- | :--- |
| Product Name | **z-secure** |
| Production Domain | `https://z-secure.info` |
| Source Repository | `z-connectify` (private GitHub repository intended) |
| Designated Admin Identity | `avijit.connectify@gmail.com` |
| Production Static Host | **Cloudflare Pages** (`public/_headers` + `public/_redirects`) |
| Workflow Governance | Phase 1 Blueprint → Phase 2 Audit & Finalization (Complete) → Phase 3 Implementation (Awaiting Separate Approval) |

---

## 2. Non-Negotiable Security Invariants

These invariants **cannot** be relaxed for convenience, speed, or aesthetics:

1. **Zero Plaintext Persistence**: Never store unwrapped MEKs, envelope MAC keys, Master PINs/passphrases, Recovery Secrets, OAuth access tokens, or plaintext banking/card records in IndexedDB, `localStorage`, `sessionStorage`, cookies, URLs, Service Worker caches, analytics, or Firestore.
2. **Authentic Encryption & Header Authentication (`AUD-01`)**: Every persisted vault envelope uses Web Crypto `AES-256-GCM` (fresh 96-bit IV, 128-bit tag, payload AAD) plus per-wrapper `wrapperKeyVersion` AAD isolation and a keyed `HMAC-SHA-256` `envelopeMacB64` authenticating header metadata, wrappers, and ciphertext. Fail closed if Web Crypto is unavailable.
3. **Honest Claims Invariant**: Never claim data is encrypted, cloud-synced, backed up, or securely wiped unless actually verified at runtime. Always disclose 6-digit PIN offline guessing risks, JS memory/OS clipboard caveats, `drive.file` quota limitations, and non-PCI-DSS status.
4. **Authoritative Cloud Conflict Protection (`AUD-05`)**: Always verify `vault.json` directly (never rely solely on advisory `vault_meta.json`), snapshot before overwriting, never blindly overwrite a newer remote vault, and never auto-delete remote files on failure.
5. **Independent 256-Bit Recovery Entropy (`AUD-02`)**: Recovery Keys use 256-bit CSPRNG entropy formatted in 32-char Crockford Base32 (`14` hyphenated groups of `4` including a 4-char SHA-256 checksum)—never derived from email, UID, or `sub`.
6. **Rule-Enforced Administration (`AUD-04`)**: `/admin` and `list /members` are enforced independently by `firestore.rules` (`email_verified == true` + `admins/{uid}` `role == 'admin'` OR verified Google Sign-In as `avijit.connectify@gmail.com`), with `allow write: if false;` on `admins/{uid}`.
7. **High-Risk Card Data Containment (`AUD-03`)**: CVV and ATM PIN are excluded by default (`null`), opt-in only with explicit risk + non-PCI-DSS warning, wiped to `null` immediately when toggled off, and **unconditionally excluded from Emergency Printable Sheets**, previews, Search, Safe Share, Expiry Reminders, logs, and Firestore.
8. **Zero Fabricated Banking Data & Zero Server Secrets in Frontend**: Every Indian Banking Directory entry carries a verified `sourceUrl` and `lastVerifiedDate`; zero private keys or OAuth client secrets enter frontend code, `VITE_*` vars, or git history.

---

## 3. Decision Ledger (Categorized per Phase 2 Governance)

### 3.1 Confirmed and Fixed Decisions (User-Confirmed in Phase 1 & Phase 2)
| ID | Decision Area | Locked Choice | Phase Confirmed |
| :--- | :--- | :--- | :--- |
| **DEC-01** | Primary Account Identity | Firebase Passwordless Email-Link Sign-In (magic link, never OTP) + Google Sign-In (`signInWithPopup`). | Phase 1 |
| **DEC-02** | High-Risk Card Data (CVV & ATM PIN) | Opt-in encrypted in vault (excluded by default with explicit risk + non-PCI-DSS warning; wiped to `null` if opt-in revoked); **always excluded from Emergency Printable Sheets**, previews, Search, Safe Share, Reminders, logs, and Firestore. | Phase 1 + Locked in Phase 2 (`AUD-03`) |
| **DEC-03** | Vault Unlock Credential | 6-digit numeric Master PIN (custom accessible keypad) + optional stronger Passphrase mode (`>= 12` chars, 3 character classes) with transparent offline brute-force disclosure. | Phase 1 |
| **DEC-04** | Hosting & Backend Model | Static SPA (React + TypeScript + Vite + PWA) deployed to **Cloudflare Pages** (`public/_headers` + `public/_redirects`) + Firebase Auth/Firestore + optional serverless admin scripts outside SPA. | Phase 1 + Locked in Phase 2 (`AUD-09`) |
| **DEC-06** | Google Drive Scope | Least-privilege `https://www.googleapis.com/auth/drive.file` only; restricted quota reports `UNKNOWN` honestly rather than guessing. | Phase 1 |
| **DEC-07** | Admin Authorization Rules | `firestore.rules` enforces `email_verified == true` AND `(exists(/admins/$(uid)) && get(/admins/$(uid)).data.role == 'admin')` OR verified Google Sign-In (`sign_in_provider == 'google.com'`) as `avijit.connectify@gmail.com`; client writes to `admins/{uid}` forbidden. | Phase 1 + Locked in Phase 2 (`AUD-04`) |
| **DEC-08** | Analytics & Telemetry | Zero third-party analytics, trackers, or secret-capturing crash reporters by default. | Phase 1 |

### 3.2 Resolved During Phase 2 Review (With Security & Architectural Rationale)
| ID | Audit Finding | Resolution & Rationale |
| :--- | :--- | :--- |
| **REV-01** | `AUD-01` (Critical): PIN-change breaking offline Recovery Keys & unauthenticated envelope header | Added independent `wrapperKeyVersion` per wrapper (`primary` and `recovery`) + keyed `HMAC-SHA-256` `envelopeMacB64` (derived via `HKDF-SHA-256(MEK)`). Preserves offline Recovery Keys across PIN changes while cryptographically preventing revision rollback or `authMode`/`paranoidMode` spoofing without re-encrypting payload ciphertext. |
| **REV-02** | `AUD-02` (Critical): Conflicting Recovery Key formats ("8 groups" vs "64 chars" vs Base32 math) | Standardized on exact 32-char Crockford Base32 (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`, input normalization `O→0`, `I/L→1`): 256-bit key (52 chars) + 4-char SHA-256 checksum = **56 chars in 14 groups of 4**. |
| **REV-03** | `AUD-05` (High): Partial failure between `vault.json` and `vault_meta.json` | Designated `vault.json` (with its Drive `version` and `appProperties.{revision, envelopeSha256}`) as the single authoritative conflict source; demoted `vault_meta.json` to advisory only. |
| **REV-04** | `AUD-06` (High): Local-Only (`uid::local`) to Drive account key transition | Added atomic Local-to-Drive `accountKey` promotion protocol ensuring zero orphaned edits when connecting Drive to an empty account, and explicit conflict UI if Drive already holds a vault. |
| **REV-05** | `AUD-07` (High): Reauthentication deadlock for Email-Link & offline users | Established provider-aware reauthentication: local Master credential verification authorizes PIN/Passphrase change (including offline/Email-Link); Google popup reauth or fresh Email-Link/typed confirmation guards destructive remote/account deletions. |
| **REV-06** | `AUD-08` (Medium): Desktop & Mobile navigation drift | Standardized Desktop sidebar to 6 canonical routes (`Overview`, `Cards`, `Directory`, `Backups`, `Sync & Drive`, `Settings` + conditional `Admin Portal`) and Mobile dock to 4 routes (`Vault`, `Cards`, `Sync`, `Settings`) with quick links to Directory & Backups. |
| **REV-07** | `AUD-09` (Medium): Incomplete CSP & missing COOP header | Added `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `https://*.googleusercontent.com`, and `https://*.googleapis.com` / `https://accounts.google.com` to Cloudflare Pages `public/_headers`. |
| **REV-08** | `AUD-10` & `AUD-11` (Medium/Low): Dangling test IDs & `monogram` field drift | Added 7 missing acceptance tests (`AT-CRYPTO-10`, `AT-DRIVE-04`, `AT-SYNC-04`, `AT-SYNC-05`, `AT-UX-03`–`05`), upgraded Traceability Matrix to 8 columns, and aligned `VerifiedBankEntry.monogram`. |

### 3.3 Unresolved But Non-Blocking Operational Items (Actioned at Launch / Post-Phase 3)
| ID | Operational Item | Action Required & Timing |
| :--- | :--- | :--- |
| **OP-01** | **Firebase Console Email-Link Toggle & Authorized Domain** | Enable Email Link (passwordless sign-in) in Firebase Console → Authentication → Sign-in method and add `z-secure.info` to Authorized Domains prior to production launch. |
| **OP-02** | **Google OAuth Production Consent Screen Verification** | Submitting `drive.file` for public Google OAuth verification is required only when exceeding Google's 100-test-user limit for public launch on `z-secure.info`. |
| **OP-03** | **Pre-Commercial Legal Review** | `/privacy-policy` and `/terms` provide accurate technical disclosures; formal legal counsel review is recommended before commercial or broad public marketing. |
| **OP-04** | **Periodic Bank Directory Re-Verification** | Re-verify `src/data/indianBanks.ts` URLs and toll-free support numbers periodically and update `lastVerifiedDate` / `operationalStatus`. |

### 3.4 Blocking Decisions Requiring User Input
- **None remaining.** All blocking product, cryptographic, hosting, admin, and card-data decisions are confirmed and locked for Phase 3.

---

## 4. Prohibited Shortcuts (Strictly Banned in Phase 3)

1. **No Mock Auth / Simulated Login** — real Firebase Auth only.
2. **No Plaintext Fallback** — fail closed if Web Crypto is unavailable.
3. **No Broad Drive Scopes** — strictly `drive.file`, never `drive` or `drive.readonly`.
4. **No Quota Guessing** — return `UNKNOWN` if Drive API omits quota fields.
5. **No Persistent OAuth Tokens or Unwrapped Keys** — RAM only.
6. **No Client-Only Admin Security** — enforced independently in `firestore.rules`.
7. **No Unverified Bank Data** — zero fabricated URLs or support numbers.
8. **No `dangerouslySetInnerHTML` or Non-HTTPS External Links**.
9. **No Silent Destructive Overwrites or Automatic Remote Deletions**.
10. **No Fake Status Indicators or Telemetry UI**.

---

## 5. Change-Control Governance

1. Any future modification to Security Invariants (§2), `EncryptedVaultEnvelope` (`CRYPTO-001`), `firestore.rules` (`ADMIN-003`), or Confirmed Decisions (§3.1) requires updating this document and `ACCEPTANCE_TESTS.md` before code changes.
2. Breaking envelope schema changes must increment `cryptoVersion` or `schemaVersion` with a tested forward-migration path so existing vaults and `.zsecure` backups remain readable.
