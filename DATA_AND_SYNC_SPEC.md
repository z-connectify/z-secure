# z-secure — Final Data Schemas, Google Drive Storage & Synchronization Specification

> **Phase:** Phase 2 of 3 — Audited & Finalized Specification  
> **Primary Requirements:** `PROD-002`–`PROD-004`, `PROD-008`, `DRIVE-001`–`DRIVE-002`, `SYNC-001`–`SYNC-002`, `STORAGE-001`–`STORAGE-003`  
> **Phase 2 Corrections Applied:**
> - `AUD-01` (Critical): Added per-wrapper `wrapperKeyVersion` + keyed `envelopeMacB64` to `EncryptedVaultEnvelope`; clarified `envelopeSha256B64` as unauthenticated corruption/idempotency digest.
> - `AUD-03` (Critical): Enforced CVV/ATM PIN wipe-on-opt-out and permanent exclusion from Emergency Printable Sheets.
> - `AUD-05` (High): Made `vault.json` (plus its own `version` & `appProperties`) the single authoritative conflict source; demoted `vault_meta.json` to advisory only.
> - `AUD-06` (High): Added atomic Local-to-Drive `accountKey` promotion protocol.
> - `AUD-11` (Low): Standardized `VerifiedBankEntry.monogram` field naming.

---

## 1. Plaintext Vault Record Schemas (Volatile Memory Only — Encrypted Before Persistence)

### 1.1 Root `VaultPayload` (`schemaVersion: 1`)
```ts
export interface VaultPayload {
  schemaVersion: 1;
  vaultId: string;                 // UUID v4 generated once at vault creation
  createdAt: string;               // ISO-8601 UTC timestamp
  updatedAt: string;               // ISO-8601 UTC timestamp
  settings: VaultEncryptedSettings;
  accounts: BankAccountRecord[];
  cards: CardRecord[];
  recentlyAccessed: RecentAccessEntry[]; // Max 10 items, IDs + timestamps only
}

export interface VaultEncryptedSettings {
  inactivityTimeoutMinutes: 1 | 5 | 10 | 15 | 30;
  clipboardClearSeconds: 0 | 15 | 30 | 60;
  allowHighRiskCardFields: boolean; // Default: false
  expiryReminderDays: 30 | 60 | 90;
  lockOnTabHidden: boolean;
}

export interface RecentAccessEntry {
  itemType: 'account' | 'card';
  itemId: string;
  accessedAt: string;
}
```

### 1.2 `BankAccountRecord` (`PROD-002`)
| Field | Type | Required | Masked by Default | Searchable | Safe Share | Printable Sheet |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `string` (UUID v4) | Yes | No | No | Excluded | Excluded |
| `bankId` | `string \| null` | No | No | No | Excluded | Excluded |
| `bankName` | `string` (1–100) | Yes | No | Yes | **Default On** | Included |
| `bankThemeColor` | `string` (1–40) | Yes | No | No | Excluded | Excluded |
| `accountHolderName` | `string` (1–120) | Yes | No | Yes | **Default On** | Included |
| `nickname` | `string` (0–60) | No | No | Yes | Excluded | Included |
| `accountType` | Enum (`Savings\|Current\|Salary\|NRE\|NRO\|FD\|RD\|Loan\|Other`) | Yes | No | Yes | Optional | Included |
| `accountNumber` | `string` (4–34) | Yes | Yes (`•••• 4821`) | Last 4 only | **Default On** | Masked by default (full only if credentials opted in) |
| `ifscCode` | `string` (0–20, uppercase) | No | No | Yes | **Default On** | Included |
| `branchName` | `string` (0–120) | No | No | Yes | **Default On** | Included |
| `internetBankingUrl` | `string` (`https://` only) | No | No | No | Optional | Included |
| `bankingUserId` | `string` (0–100) | No | Yes | **Never** | **Strictly Excluded** | Opt-in only |
| `loginPassword` | `string` (0–256) | No | **Yes (Strict)** | **Never** | **Strictly Excluded** | Opt-in only |
| `transactionCredential` | `string` (0–256) | No | **Yes (Strict)** | **Never** | **Strictly Excluded** | Opt-in only |
| `customerId` | `string` (0–60) | No | Yes | **Never** | **Strictly Excluded** | Included |
| `registeredPhone` | `string` (0–20) | No | Yes | **Never** | **Strictly Excluded** | Excluded |
| `notes` | `string` (0–2000) | No | No | **Never** | **Strictly Excluded** | Excluded |
| `category` | Enum (`Personal\|Family\|Business`) | Yes | No | Yes | Excluded | Included |
| `tags` | `string[]` (max 10, <= 30 chars) | No | No | Yes | Excluded | Excluded |
| `isFavorite` / `isArchived` | `boolean` | Yes | No | Filterable | Excluded | Active only |
| `createdAt` / `updatedAt` | ISO-8601 string | Yes | No | No | Excluded | Excluded |

### 1.3 `CardRecord` (`PROD-003`, `AUD-03`)
| Field | Type | Required | Masked by Default | Searchable | Safe Share | Printable Sheet |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `string` (UUID v4) | Yes | No | No | Excluded | Excluded |
| `linkedAccountId` | `string \| null` | No | No | No | Excluded | Excluded |
| `cardholderName` | `string` (1–120) | Yes | No | Yes | Excluded | Included |
| `nickname` | `string` (1–60) | Yes | No | Yes | Excluded | Included |
| `cardType` | Enum (`Debit\|Credit\|Prepaid`) | Yes | No | Yes | Excluded | Included |
| `network` | Enum (`Visa\|Mastercard\|RuPay\|Amex\|Diners\|Other`) | Yes | No | Yes | Excluded | Included |
| `cardNumber` | `string` (12–19 digits) | Yes | **Yes** (`•••• 1234`) | Last 4 only | **Strictly Excluded** | Masked (`•••• last4`) only |
| `last4` | `string` (4 digits) | Yes | No | Yes | Excluded | Included |
| `expiryMonth` / `expiryYear` | `number` | Yes | No | Filterable | Excluded | Included |
| `highRiskConsentAccepted` | `boolean` (default `false`) | Yes | No | No | Excluded | Excluded |
| `cvv` | `string \| null` (3–4 digits) | **Excluded by default** | **Yes (Strict)** | **Never** | **Strictly Excluded** | **NEVER PRINTED (`AUD-03`)** |
| `atmPin` | `string \| null` (4–6 digits) | **Excluded by default** | **Yes (Strict)** | **Never** | **Strictly Excluded** | **NEVER PRINTED (`AUD-03`)** |
| `cardThemeColor` | `string` (1–40) | Yes | No | No | Excluded | Excluded |
| `notes` | `string` (0–1000) | No | No | **Never** | **Strictly Excluded** | Excluded |
| `isFavorite` / `isArchived` | `boolean` | Yes | No | Filterable | Excluded | Active only |
| `createdAt` / `updatedAt` | ISO-8601 string | Yes | No | No | Excluded | Excluded |

*Invariant (`AUD-03`):* Whenever `highRiskConsentAccepted` is set to `false`, schema normalization MUST enforce `cvv = null` and `atmPin = null` before encryption.

### 1.4 Verified Indian Banking Directory Schema (`PROD-004`, `AUD-11`)
Read-only bundled dataset (`src/data/indianBanks.ts`), strictly verified against official bank websites with zero fabrication:
```ts
export interface VerifiedBankEntry {
  bankId: string;                      // e.g., "sbi", "hdfc", "icici", "axis", "kotak", "bob", "pnb", "canara"
  name: string;                        // Official legal/brand name
  shortName: string;                   // Display abbreviation
  monogram: string;                    // Short verified text monogram / local SVG asset key
  themeColor: string;                  // Brand-aligned dark wallet theme token
  officialWebsite: string;             // Verified https:// root domain
  internetBankingUrl: string;          // Verified https:// netbanking URL
  customerSupportPhone: string | null; // Official verified toll-free number, or null if unverified
  sourceUrl: string;                   // Official bank verification source page
  lastVerifiedDate: string;            // YYYY-MM-DD verification stamp
  operationalStatus: 'verified_active' | 'needs_reverification';
}
```

---

## 2. Encrypted Envelope & Metadata Schemas (`CRYPTO-001`, `DRIVE-001`, `AUD-01`)

### 2.1 `EncryptedVaultEnvelope` (`vault.json` & `.zsecure` Backup Format)
```json
{
  "format": "z-secure-vault-envelope",
  "cryptoVersion": 1,
  "schemaVersion": 1,
  "vaultId": "550e8400-e29b-41d4-a716-446655440000",
  "revision": 12,
  "paranoidMode": false,
  "authMode": "pin6",
  "updatedAt": "2026-12-17T16:45:00.000Z",
  "wrappers": {
    "primary": {
      "wrapperKeyVersion": 2,
      "kdf": {
        "algorithm": "PBKDF2-HMAC-SHA256",
        "iterations": 600000,
        "saltB64": "<base64 32 bytes>"
      },
      "cipher": "AES-256-GCM",
      "wrapIvB64": "<base64 12 bytes>",
      "wrappedMekB64": "<base64 32 bytes + 16-byte GCM tag>"
    },
    "recovery": {
      "wrapperKeyVersion": 1,
      "kdf": {
        "algorithm": "HKDF-SHA256",
        "saltB64": "<base64 32 bytes>",
        "info": "z-secure-recovery-wrap-v1"
      },
      "cipher": "AES-256-GCM",
      "wrapIvB64": "<base64 12 bytes>",
      "wrappedMekB64": "<base64 32 bytes + 16-byte GCM tag>"
    }
  },
  "payload": {
    "cipher": "AES-256-GCM",
    "ivB64": "<base64 12 bytes>",
    "aad": {
      "cryptoVersion": 1,
      "schemaVersion": 1,
      "vaultId": "550e8400-e29b-41d4-a716-446655440000"
    },
    "ciphertextB64": "<base64 ciphertext + 16-byte GCM auth tag>"
  },
  "envelopeMacB64": "<base64 32-byte HMAC-SHA-256 derived from MEK authenticating header + wrappers + payload>",
  "envelopeSha256B64": "<base64 32-byte unkeyed SHA-256 pre-unlock corruption & sync idempotency digest>"
}
```
- When `paranoidMode: true`, `wrappers.recovery` is `null`.
- Each wrapper binds `{ cryptoVersion, vaultId, wrapperType, wrapperKeyVersion }` in its AES-GCM AAD so updating `wrappers.primary.wrapperKeyVersion` on PIN change **never** invalidates `wrappers.recovery`.
- `envelopeMacB64` is verified in constant time upon every unlock using `HKDF-SHA-256(MEK, salt=vaultId, info="z-secure-envelope-mac-v1")` to defeat header/revision/authMode/paranoidMode tampering.

### 2.2 `VaultMetaFile` (`vault_meta.json` — Strictly Advisory Metadata)
```json
{
  "format": "z-secure-vault-meta",
  "schemaVersion": 1,
  "vaultId": "550e8400-e29b-41d4-a716-446655440000",
  "revision": 12,
  "primaryKeyVersion": 2,
  "updatedAt": "2026-12-17T16:45:00.000Z",
  "envelopeSha256B64": "<base64 SHA-256>",
  "lastDeviceLabel": "z-secure Web PWA",
  "backupCount": 3
}
```
*(Contains ZERO account names, bank counts, credentials, or PII. Strictly advisory — conflict detection MUST verify `vault.json` directly per `AUD-05`.)*

---

## 3. Google Drive Storage Architecture (`DRIVE-001`, `DRIVE-002`, `AUD-05`)

### 3.1 `drive.file` Scope & Honest Limitations
- **Scope**: `https://www.googleapis.com/auth/drive.file`
- Permits creating, reading, updating, and deleting **only** files/folders created by z-secure.
- Cannot read arbitrary user Drive folders or manually created folders.
- `GET /drive/v3/about?fields=storageQuota,user` may omit quota fields under Workspace policies or restricted scopes; whenever unavailable, z-secure reports `UNKNOWN` rather than guessing capacity.

### 3.2 Drive Directory Layout
```text
My Drive/
└── z-secure/                               (folder, appProperties: { app: "z-secure", role: "root" })
    ├── vault.json                          (authoritative encrypted envelope, appProperties: { app: "z-secure", role: "vault", revision: "12", envelopeSha256: "..." })
    ├── vault_meta.json                     (advisory metadata, appProperties: { app: "z-secure", role: "meta" })
    └── backups/                            (folder, appProperties: { app: "z-secure", role: "backups" })
        ├── vault_rev11_20261217T150000Z.zsecure.json
        ├── vault_rev10_20261216T091200Z.zsecure.json
        └── vault_rev09_20261215T183000Z.zsecure.json
```

### 3.3 Discovery, Duplicates, Missing Files & Rotation (`DRIVE-002`)
1. **Discovery**: Query `trashed = false and appProperties has { key='app' and value='z-secure' }` with `fields=files(id,name,mimeType,modifiedTime,createdTime,version,size,appProperties)`.
2. **Duplicate Detection**: Multiple `vault.json` files immediately trigger `SYNC_CONFLICT` without silently deleting any candidate.
3. **Missing/Trashed File (`404`)**: Re-runs discovery; if remote `vault.json` was manually trashed, preserves local encrypted vault, transitions health to `SYNC_FAILED` with clear explanation, and offers user-confirmed re-upload or `.zsecure` restore.
4. **Backup Rotation**: Before replacing an existing `vault.json`, snapshots the previous remote envelope into `z-secure/backups/`. After `vault.json` write returns `200 OK`, prunes snapshots beyond the latest 3 (pruning errors are **non-fatal** and never revert a confirmed vault write).
5. **Destructive Drive Operations**: Deleting `z-secure/` or purging backups always requires an explicit custom confirmation dialog (`ConfirmModal` with typed `"DELETE DRIVE VAULT"`).

---

## 4. Local IndexedDB Design & Local-to-Drive Promotion (`STORAGE-003`, `AUD-06`)

Database name: `z-secure-local-db` (Schema Version `1`, managed via `idb`).

### Object Stores
1. **`vaultEnvelopes`** (`keyPath: 'accountKey'` where `accountKey = "${firebaseUid}::${driveOwnerEmail || 'local'}"`):
   - `{ accountKey, envelope: EncryptedVaultEnvelope, baseRemoteRevision: number, baseRemoteEtag: string | null, savedLocallyAt: string }`
2. **`syncQueue`** (`keyPath: 'queueId'`, index: `byAccountKey`):
   - `{ queueId, accountKey, targetRevision, envelopeSha256B64, createdAt, retryCount, lastAttemptAt, lastErrorCode }`
3. **`driveBinding`** (`keyPath: 'accountKey'`):
   - `{ accountKey, driveOwnerEmail, rootFolderId, vaultFileId, metaFileId, backupsFolderId, lastConfirmedSyncAt, lastKnownHealth }`
4. **`securityThrottle`** (`keyPath: 'accountKey'`):
   - `{ accountKey, failedAttempts, lockedUntilIso }`

### Atomic Local-to-Drive Account Key Promotion Protocol (`AUD-06`)
When a user who initialized in Local-Only mode (`${uid}::local`) later connects Google Drive (`${uid}::driveEmail`):
1. Probe the connected Drive account for an existing `z-secure/vault.json`.
2. **Case A — No Remote Vault Exists**: Atomically copy the `vaultEnvelopes` record and all `syncQueue` items from `${uid}::local` to `${uid}::driveEmail`, create `driveBinding`, verify durable IndexedDB commit, then delete the superseded `${uid}::local` records and trigger initial Drive upload.
3. **Case B — Remote Vault Already Exists on Drive**: Do **NOT** overwrite either vault! Keep `${uid}::local` intact, surface an explicit Conflict / Choice modal letting the user export `${uid}::local` as `.zsecure`, upload local (archiving remote to `backups/`), or load the remote Drive vault.

---

## 5. Authoritative Conflict-Safe Synchronization Protocol (`SYNC-001`, `SYNC-002`, `AUD-05`)

1. **Local-First Encrypted Commit**: Encrypt updated `VaultPayload` with fresh 96-bit IV + recompute `envelopeMacB64` + `envelopeSha256B64`, increment `revision`, commit atomically to IndexedDB `vaultEnvelopes` + `syncQueue`, immediately show `"Saved locally (encrypted) · Sync Pending"`.
2. **Authoritative Pre-Flight Check (`AUD-05`)**: Inspect **`vault.json` directly** (never rely solely on `vault_meta.json`). Download/validate remote `vault.json` (or compare its `appProperties.envelopeSha256` & `revision` before patching):
   - If `remote.envelopeSha256B64 === local.envelopeSha256B64`: **Idempotent Already Synced** — clear queue without duplicating revisions or triggering false conflicts.
   - If `!forceOverwrite && remote.revision > localBaseRemoteRevision`: **STOP immediately** (zero blind overwrite) → enter `SYNC_CONFLICT` with `conflictRemoteEnvelope`.
3. **Backup-Before-Write**: If remote `vault.json` exists, upload previous remote envelope to `z-secure/backups/`. If snapshot fails with `403 storageQuotaExceeded`, abort safely **before** modifying `vault.json` and transition to `STORAGE_FULL`.
4. **Authoritative Cloud Commit**: Upload `vault.json` (including `appProperties.{revision, envelopeSha256}`). Once `vault.json` returns `200 OK`, cloud save is **confirmed**: update `baseRemoteRevision`, clear `syncQueue`, record `lastConfirmedSyncAt`. Then perform best-effort non-fatal `backups/` pruning (keep latest 3) and update advisory `vault_meta.json`.
5. **Conflict Resolution (`SYNC-002`)**: User explicitly chooses between:
   - *Export Local Backup First* (`.zsecure` safety download)
   - *Keep Local Version* (snapshots remote to `backups/`, uploads local at `max(localRev, remoteRev) + 1`)
   - *Use Remote Version* (replaces local cache with remote and locks vault cleanly)
   - *Merge Records* (record-level union by `id` with per-conflict choice, snapshots remote, uploads merged payload at `max(localRev, remoteRev) + 1`)

---

## 6. Storage Health Subsystem (11-State Machine) (`STORAGE-001`, `STORAGE-002`)

```mermaid
stateDiagram-v2
    [*] --> UNKNOWN: Boot / Before Probe
    UNKNOWN --> HEALTHY: Drive OK + queue empty + quota < 90%
    UNKNOWN --> LOW_STORAGE: Real API quota >= 90% and < 100%
    UNKNOWN --> STORAGE_FULL: Real API quota >= 100%
    UNKNOWN --> PERMISSION_REQUIRED: Drive not connected / 403 insufficientPermissions
    UNKNOWN --> AUTHENTICATION_EXPIRED: 401 / No RAM token with pending edits
    UNKNOWN --> NETWORK_UNAVAILABLE: Offline / fetch network error

    HEALTHY --> SYNC_PENDING: Local encrypted edit committed
    SYNC_PENDING --> HEALTHY: vault.json 200 OK confirmed
    SYNC_PENDING --> LOW_STORAGE: vault.json 200 OK confirmed + quota >= 90%
    SYNC_PENDING --> STORAGE_FULL: 403 storageQuotaExceeded
    SYNC_PENDING --> SYNC_CONFLICT: Remote vault.json rev > baseRev OR duplicate vault.json
    SYNC_PENDING --> RATE_LIMITED: 429 / 403 rateLimitExceeded
    SYNC_PENDING --> AUTHENTICATION_EXPIRED: 401 Unauthorized
    SYNC_PENDING --> NETWORK_UNAVAILABLE: Offline / network drop
    SYNC_PENDING --> SYNC_FAILED: 5xx / 404 missing remote vault

    STORAGE_FULL --> SYNC_PENDING: Retry Sync / Switch Google Account
    SYNC_CONFLICT --> SYNC_PENDING: User resolves conflict explicitly
    AUTHENTICATION_EXPIRED --> SYNC_PENDING: User reconnects Google Account
    PERMISSION_REQUIRED --> SYNC_PENDING: User grants drive.file scope
    NETWORK_UNAVAILABLE --> SYNC_PENDING: Online event + Retry Sync
    RATE_LIMITED --> SYNC_PENDING: Backoff elapsed / Retry Sync
    SYNC_FAILED --> SYNC_PENDING: Retry Sync / Confirmed Re-upload
```

### Exact Evidence-Based Signal Table (Zero Guessing)
| State | Trigger Signal | Required User Actions & Non-Blocking Guarantee |
| :--- | :--- | :--- |
| `HEALTHY` | Confirmed `vault.json` sync, empty `syncQueue`, quota `< 90%` | Show last confirmed sync timestamp. |
| `LOW_STORAGE` | `about.get` reports real `usage / limit >= 0.90` and `< 1.0` | `Manage Google Storage` (`https://one.google.com/storage`), `View Sync Details`. |
| `STORAGE_FULL` | `403 storageQuotaExceeded` OR real `usage >= limit` | Local encrypted vault stays **fully unlocked/readable**; remote untouched. Actions: `Manage Google Storage`, `Export .zsecure`, `Retry Sync`, `Connect Another Google Account`. |
| `PERMISSION_REQUIRED` | Drive disconnected or `403 insufficientPermissions` | `Connect / Reconnect Google Account`. |
| `AUTHENTICATION_EXPIRED` | `401 Unauthorized` or expired RAM token | Clears RAM token; preserves pending queue. Action: `Reconnect Google Account`. |
| `NETWORK_UNAVAILABLE` | `!navigator.onLine` or network `TypeError` | Inline offline notice; local vault works normally. Action: `Retry Sync`. |
| `RATE_LIMITED` | `429` or `403 rateLimitExceeded` / `userRateLimitExceeded` | Queued locally. Actions: `Retry Sync`, `View Sync Details`. |
| `SYNC_PENDING` | Non-empty `syncQueue` awaiting confirmed `vault.json` upload | Clear browser-eviction warning. Actions: `Retry Sync`, `View Sync Details`. |
| `SYNC_CONFLICT` | Remote `vault.json` revision > `baseRemoteRevision` or duplicate `vault.json` | Actions: `Export Local Backup First`, `Keep Local`, `Use Remote`, `Merge`. |
| `SYNC_FAILED` | `5xx`, `404` missing remote vault, or unrecovered error | Local vault preserved. Actions: `Retry Sync`, `View Sync Details`, `Export .zsecure`. |
| `UNKNOWN` | Quota fields absent/restricted under `drive.file` or unprobed | Honestly displays `Unavailable (UNKNOWN)` — never guesses from email; write errors still trigger exact states above. |
