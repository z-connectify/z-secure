# z-secure — Final UI/UX Specification & Design System

> **Phase:** Phase 2 of 3 — Audited & Finalized Specification  
> **Primary Requirements:** `UX-001`, `UX-002`, `UX-003`, `UX-004`, `UX-005`  
> **Domain:** `https://z-secure.info`  
> **Phase 2 Corrections Applied:** Aligned desktop & mobile navigation (`AUD-08`), standardized 14-group Crockford Base32 Recovery Key UI (`AUD-02`), enforced CVV/ATM PIN permanent exclusion from Emergency Printable Sheet (`AUD-03`), and clarified provider-aware reauthentication UX (`AUD-07`).

---

## 1. Visual Direction & Design Philosophy (`UX-002`)

z-secure adopts a **precision private-banking fintech aesthetic** inspired by tactile digital wallets (Apple Wallet) and high-craft financial tools—balancing deep obsidian serenity in dark mode with crisp editorial clarity in light mode.

### Non-Negotiable Visual Discipline
1. **60-30-10 Color Allocation**:
   - **60% Neutral Canvas**: Pure Obsidian (`#07090E`) in Dark Mode; Alabaster White (`#F8FAFC`) in Light Mode.
   - **30% Structural Surfaces**: Elevated Graphite (`#10141D` / `#161C28`) in Dark Mode; Pure White (`#FFFFFF`) with hairline borders in Light Mode.
   - **10% Focused Accents**: Emerald Vault (`#10B981`), Deep Teal (`#0D9488`), Royal Blue (`#2563EB`), Deep Amethyst (`#6D28D9`), and Restrained Champagne Gold (`#C8A253`) reserved strictly for primary actions, active states, card themes, and semantic status.
2. **Zero-Pill Metadata Discipline**: Static metadata (categories, dates, sync timestamps, account types, masked suffixes) renders as **clean unboxed typographic text** separated by subtle middle dots (`·`) or slashes (`/`). Rounded pill badges are prohibited on static metadata; interactive filters use clean segmented `<button>` groups.
3. **Single-Elevation Depth**: Maximum 1 level of card elevation per screen. Never nest bordered cards inside bordered cards; separate regions via generous whitespace (`24px`–`48px`) and `1px` hairline dividers. Never use thick left accent bars (`border-l-4`).
4. **Selective Glassmorphism**: Frosted glass (`backdrop-blur-md`) is used **only** for floating headers, bottom docks, modals, and wallet card sheen—never behind dense credential forms.
5. **No Mechanical / Slop Clutter**: No decorative pulsing dots on static labels, no code-comment headings (`// 01`), no fake telemetry tickers, and no unverified marketing claims.

---

## 2. Design Tokens (`UX-002`)

### 2.1 Dual-Theme Color Tokens (`@custom-variant dark`)
`src/index.css` **must** declare `@custom-variant dark (&:where(.dark, .dark *));` immediately below `@import "tailwindcss";` so `Obsidian Dark`, `Crisp Light`, and `System` toggling applies deterministically across every route.

| Token | Obsidian Dark (Default) | Crisp Light | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#07090E` | `#F8FAFC` | Primary page canvas |
| `--bg-surface` | `#10141D` | `#FFFFFF` | Primary cards, sidebar, drawers |
| `--bg-surface-subtle` | `#161C28` | `#F1F5F9` | Segmented tracks, table headers, keypad keys |
| `--border-hairline` | `rgba(255, 255, 255, 0.08)` | `rgba(15, 23, 42, 0.09)` | All structural 1px borders & dividers |
| `--border-focus` | `#10B981` | `#059669` | Focus-visible ring (`2px solid`, `2px offset`) |
| `--text-primary` | `#F1F5F9` | `#0F172A` | Headings, primary values (Contrast >= 13:1) |
| `--text-secondary` | `#94A3B8` | `#475569` | Labels, descriptions (Contrast >= 5.5:1) |
| `--text-muted` | `#64748B` | `#64748B` | Quiet metadata, separators (WCAG AA checked) |
| `--accent-emerald` | `#10B981` | `#059669` | Primary CTA, verified/healthy state |
| `--accent-teal` | `#14B8A6` | `#0D9488` | Sync & encryption highlights |
| `--accent-royal` | `#3B82F6` | `#2563EB` | Interactive links, Personal/Business accents |
| `--accent-amethyst` | `#8B5CF6` | `#6D28D9` | Family category / card themes |
| `--accent-gold` | `#D4AF37` | `#B4892B` | Favorites/pinned highlights |
| `--status-success` | `#22C55E` | `#15803D` | `HEALTHY` (always paired with icon + text) |
| `--status-warning` | `#F59E0B` | `#B45309` | `LOW_STORAGE`, `SYNC_PENDING`, `RATE_LIMITED`, `PERMISSION_REQUIRED` |
| `--status-danger` | `#EF4444` | `#DC2626` | `STORAGE_FULL`, `SYNC_CONFLICT`, `SYNC_FAILED`, `AUTHENTICATION_EXPIRED`, destructive actions |
| `--status-neutral` | `#94A3B8` | `#64748B` | `NETWORK_UNAVAILABLE`, `UNKNOWN` |

### 2.2 Typography Scale (2+1 Font Rule)
- **Display & Headings**: `Plus Jakarta Sans` (`600`, `700`; `tracking-tight`, `text-wrap: balance`).
- **Body & UI Controls**: `DM Sans` (`400`, `500`, `600`).
- **Credentials, Account Numbers, IFSC, Timestamps & Counts**: `JetBrains Mono` with `font-variant-numeric: tabular-nums`.

| Role | Size | Line Height | Weight | Tracking |
| :--- | :--- | :--- | :--- | :--- |
| Hero Display | `clamp(2.25rem, 4.2vw, 3.75rem)` | `1.08` | `700` | `-0.03em` |
| Page Title | `1.75rem` (28px) | `1.2` | `700` | `-0.02em` |
| Section Heading | `1.25rem` (20px) | `1.3` | `600` | `-0.015em` |
| Card Title | `1.0rem` (16px) | `1.4` | `600` | `-0.01em` |
| Body Copy | `0.9375rem` (15px) | `1.6` | `400` | `0` |
| Control / Button | `0.875rem` (14px) | `1.25` | `500` | `0` (`whitespace-nowrap`) |
| Quiet Metadata | `0.75rem` (12px) | `1.4` | `400` | `0.01em` |
| Masked / Credential Value | `0.9375rem` (15px) | `1.4` | `500` | `0.06em` (`JetBrains Mono`) |

### 2.3 Spacing, Radius & Motion
- **Spacing Grid**: 4px base (`4, 8, 12, 16, 20, 24, 32, 48, 64`). Outer padding >= inner gap (`>= 16px` mobile, `>= 24px` desktop).
- **Border Radius**: Inputs/buttons `10px`, primary cards `16px`/`24px`, wallet cards `20px` (`1.586:1` ISO/IEC 7810 ID-1 ratio), modals/sheets `24px`.
- **Motion Budget**: Routine transitions `150ms cubic-bezier(0.16, 1, 0.3, 1)`; card stack transitions `260ms`. Under `prefers-reduced-motion: reduce`, all spring/slide transforms collapse to instant state changes.

---

## 3. Responsive Layout Architecture (`UX-003` — Canonical Navigation Aligned)

### Breakpoints
- **Mobile**: `< 768px` (375px–430px primary verification)
- **Tablet**: `768px – 1023px`
- **Desktop**: `>= 1024px` (1440px baseline)

### Desktop Workspace Shell (`>= 1024px`)
- **Left Sidebar (`256px` fixed)**:
  - Brand wordmark (`z-secure`) + quick-lock icon button.
  - **6 Canonical Navigation Items** matching the Route Map exactly (resolving `AUD-08`):
    1. `Overview` (`/vault` — unified dashboard & bank accounts)
    2. `Cards` (`/vault/cards`)
    3. `Directory` (`/vault/directory`)
    4. `Backups` (`/vault/backups`)
    5. `Sync & Drive` (`/vault/sync`)
    6. `Settings` (`/vault/settings`)
    - Plus conditional `Admin Portal` (`/admin`) rendered **only** for verified administrators.
  - Footer strip: live Sync Health link + connected Drive owner email (or app sign-in email if local-only).
- **Top Workspace Header (`64px` sticky)**: Contextual page title on left; single `Lock Vault` button on right.
- **Main Content Area**: `max-w-[1120px]` centered container with clean vertical rhythm.

### Mobile Workspace Shell (`< 768px`)
- **Compact Top App Bar (`52px` sticky)**: `z-secure` mark + `/` + truncated screen title + `Lock Vault` button.
- **Bottom Navigation Dock (`60px` fixed)**: 4 thumb-zone destinations (`>= 44×44px` tap targets):
  1. `Vault` (`/vault`)
  2. `Cards` (`/vault/cards`)
  3. `Sync` (`/vault/sync` — ensures immediate mobile visibility for sync/storage-full recovery, resolving `AUD-08`)
  4. `Settings` (`/vault/settings`)
  - `Directory` (`/vault/directory`) and `Backups` (`/vault/backups`) are prominently linked from the Vault Overview quick-links strip and Settings so every route is reachable in <= 2 taps on mobile.
- **15% Sticky Viewport Cap**: `52px + 60px = 112px` (~13.8% of `812px`). Offline and storage-health banners render **inline** inside scrollable content—never stacked as extra sticky bars.

---

## 4. Reusable Component Specifications

| Component | Behavior, States & Accessibility Rules |
| :--- | :--- |
| **Top Bar (Public)** | Strict 3-zone layout: Zone 1 wordmark (`z-secure`), Zone 2 four single-line links (`Features`, `Security`, `Google Drive`, `FAQ`), Zone 3 one primary CTA (`Access Vault` / `Open Vault`). |
| **Apple Wallet Bank & Payment Cards** | `1.586:1` aspect ratio, bank/card-themed dark gradient, verified monogram/mark, nickname, masked suffix (`•••• 4821`), category/expiry text, favorite star affordance. Supports stacked deck, grid, and list views. |
| **Sensitive Field Row** | Label + masked monospace value (`••••••••••••`) + Reveal/Hide (`aria-pressed`, `aria-label`, auto-remask after 20s) + Copy (`aria-label`, triggers best-effort clear toast explicitly noting OS clipboard-history caveat). |
| **Custom Master PIN Keypad** | 3×4 tactile numeric grid (`1–9`, `Clear`, `0`, `Backspace`) with `>= 52×52px` mobile touch targets, 6-dot progress indicator (`role="status"`), physical keyboard input (`0–9`, `Backspace`, `Enter`), optional toggle to Passphrase mode, `autocomplete="off"`. |
| **Storage Health Card / Banner** | Icon + explicit enum label (`STORAGE_FULL`, `SYNC_PENDING`, etc. — never color alone), human explanation, last confirmed cloud sync timestamp, pending local change count, and contextual recovery actions. |
| **Confirmation Modal (`ConfirmModal`)** | Focus-trapped modal (bottom sheet on mobile), Escape closes, lists exact affected resources, optional typed confirmation phrase (e.g., `DELETE DRIVE VAULT`, `DISABLE RECOVERY`) for irreversible actions. |
| **PWA Install Button (`PWAInstallButton`)** | Handles `beforeinstallprompt`, suppresses itself when already running in `standalone` mode, and displays an iOS Safari "Share → Add to Home Screen" guide on iOS devices. |

---

## 5. Complete 19-Screen Specifications (`UX-004`)

### Screen 1: Public Landing Page (`/`) — `UX-001`
- Public 3-zone top bar → 100vh responsive split Hero (clear privacy positioning, primary CTA `"Access Your Vault"`, secondary `"Read Security Model"`, interactive Apple Wallet stacked demo cards using **100% fictional sample data** clearly labeled `"Sample Data"`) → Bento Feature Overview → Inline SVG Client-Side Encryption & Trust Boundary Architecture Diagram → Google Drive Integration & Honest Limitations → Verifiable Trust Matrix → Expandable FAQ Accordion → Quiet Footer (`/privacy-policy`, `/terms`, version/product info).

### Screen 2: Authentication Screens (`/auth`) — `AUTH-001`, `AUTH-002`
- Official-styled **"Sign in with Google"** button (`signInWithPopup`) + divider + **Firebase Passwordless Email-Link Sign-In** form explicitly described as *"a one-time sign-in link sent to your inbox — never a numeric OTP"*.
- Email-link callback handler validates `isSignInWithEmailLink` on load and safely prompts for email confirmation when opened on another browser/device. Displays actionable errors for popup-blocked, expired link, or network errors.

### Screen 3: Onboarding & Master Unlock (`/onboarding`, `/unlock`) — `CRYPTO-003`, `CRYPTO-004`
- **Onboarding (3 steps)**:
  1. *Connect Google Drive*: Connect `drive.file` or continue Local-Only with explicit browser-eviction warning.
  2. *Create Master Credential*: Default 6-digit numeric PIN via custom keypad (Enter → Confirm) **plus** prominent `"Use Stronger Passphrase (Recommended)"` toggle (`>= 12` chars, 3 character classes) with an honest disclosure that a 6-digit PIN cannot resist offline GPU brute-force if an encrypted file is copied.
  3. *Save & Verify 256-Bit Recovery Key*: Displays generated 256-bit Crockford Base32 Recovery Key formatted as **14 hyphenated groups of 4 characters** (`56` chars total including 4-char SHA-256 checksum, resolving `AUD-02`), copy/print offline warning, and mandatory verification challenge (confirm 2 random groups) before initializing the vault.
- **Unlock (`/unlock`)**: Displays signed-in email + Drive owner email, 6-digit PIN keypad OR Passphrase input matching `envelope.authMode`, generic error (`"Incorrect PIN or passphrase. Please try again."`), progressive local backoff countdown (explicitly labeled as local UI protection only), `"Use Recovery Key"` reset flow (hidden/disabled when `paranoidMode: true`), and `"Sign Out"`.

### Screen 4: Vault Overview (`/vault`) — `PROD-005`, `PROD-010`
- Inline Storage Health strip (elevated warning when state != `HEALTHY`), 4-column tabular KPI strip (`Bank Accounts`, `Saved Cards`, `Expiring Soon`, `Sync Status`), Card Expiry Reminder strip (nickname + last 4 + `MM/YY` only), quick links to Directory & Backups on mobile, live non-secret search input, Category segmented buttons (`All`, `Personal`, `Family`, `Business`), Favorites toggle, View toggle (`Wallet Stack` / `Grid` / `List`), primary `Add Account` & `Add Card` CTAs, and Recently Accessed drawer.

### Screen 5: Bank Account Creation & Editing (`/vault/accounts/new`, `/vault/accounts/:id/edit`) — `PROD-002`, `PROD-004`
- Searchable Verified Indian Bank Picker (or custom bank), Theme Color, Category (`Personal` / `Family` / `Business`), Nickname, Tags (max 10), Holder Name, Account Type, Account Number, IFSC (`^[A-Z]{4}0[A-Z0-9]{6}$` advisory/validated), Branch, Customer ID, Optional Registered Phone, `https://` Internet Banking URL, Banking User ID, Login Password (masked + peek), Transaction Credential (masked + peek), and Encrypted Notes.

### Screen 6: Card Creation & Editing (`/vault/cards/new`, `/vault/cards/:id/edit`) — `PROD-003`
- Live masked Wallet Payment Card preview + Linked Bank Account selector, Cardholder Name, Nickname, Card Type, Network, Card Number (`12–19` digits, masked `•••• 1234`), Expiry `MM/YY`, Theme Color, Notes.
- **High-Risk Optional Section (Disabled & Excluded by Default — `AUD-03`)**: Explicit opt-in checkbox with non-PCI-DSS warning (`"z-secure is a personal encrypted vault, not a PCI DSS-certified environment. Storing CVV or ATM PIN increases impact if your device or vault is compromised."`). Toggling opt-in **off** immediately wipes stored `cvv` and `atmPin` to `null` upon save.

### Screen 7: Sensitive Credential Detail View (`/vault/accounts/:id`) — `PROD-002`, `PROD-006`, `PROD-007`
- Visual Bank Card header, safe external link (`"Open Internet Banking"` → `https://` only, `target="_blank" rel="noopener noreferrer"`), actions (`Safe Share`, `Edit`, `Duplicate`, `Archive`, `Delete` with `ConfirmModal`), masked Credential rows with 20s auto-remask & 30s best-effort clipboard clear, linked payment cards, encrypted notes, and audit timestamps.

### Screen 8: Search & Verified Indian Bank Directory (`/vault`, `/vault/directory`) — `PROD-004`, `PROD-005`
- Vault search indexes strictly non-secret fields (never passwords, transaction credentials, CVV, or ATM PIN).
- `/vault/directory` displays curated verified Indian banks with monogram/logo, official `https://` website & netbanking URL, official support phone (or `null`), `Source` link, `Last Verified` date, and one-click `"Add Account for Bank"`.

### Screen 9: Safe Share Modal — `PROD-007`
- Field checklist (default checked: Bank Name, Account Holder, Account Number, IFSC, Branch; optional: Account Type, Official URL). **Strictly unselectable & excluded**: User ID, Login Password, Transaction Credential, Customer ID, Registered Phone, Notes, Full Card Numbers, CVVs, ATM PINs, Recovery Keys. Live read-only preview + `"Copy Safe Summary"` and Web Share API button.

### Screen 10: Backups, Restore & Emergency Printable Sheet (`/vault/backups`) — `PROD-008`
1. **Export `.zsecure`**: Downloads verified encrypted envelope (`z-secure-backup-YYYY-MM-DD-HH-MM.zsecure`).
2. **Import & Validate `.zsecure`**: Enforces `<= 10 MB` cap, `zod` schema validation, SHA-256 pre-check, credential decrypt + `envelopeMacB64` verification, Pre-Restore Diff Warning if active vault is newer, and explicit user choice: `"Replace Active Vault"` (creates pre-update Drive snapshot first) OR `"Merge Records"`.
3. **Google Drive Automatic Snapshots**: Lists up to 3 snapshots in `z-secure/backups/` with size, timestamp, and verified `"Inspect & Restore"` flow.
4. **Emergency Printable Sheet (Opt-In — `AUD-03`)**: Gated behind explicit unencrypted-plaintext acknowledgement checkbox. Optional second checkbox includes account User ID / Login / Transaction credentials. **CVV and ATM PIN are unconditionally excluded from all printable output even when credentials are included.**

### Screen 11: Master Credential & Recovery Management (`/vault/settings#security`) — `CRYPTO-004`, `CRYPTO-005`, `AUTH-002`
- **Change Master PIN / Upgrade to Passphrase**: Verifies current Master PIN/Passphrase locally (works offline & for Email-Link users without blocking on popup reauth, resolving `AUD-07`), rewraps `wrappers.primary` with new salt/IV + increments `primary.wrapperKeyVersion` + refreshes `envelopeMacB64`, preserving `payload.ciphertextB64` and offline Recovery Key validity.
- **Test Recovery Key**: Validates Crockford Base32 checksum + unwrap in memory without mutating vault state.
- **Rotate Recovery Key**: Generates new 14-group Recovery Key, requires verification of checksum group + current Master credential, increments `recovery.wrapperKeyVersion`, invalidating previous Recovery Key.

### Screen 12: Paranoid Mode (`/vault/settings#paranoid`) — `CRYPTO-005`
- Requires 3 explicit acknowledgement checkboxes + typed `"DISABLE RECOVERY"` + current Master credential. Sets `wrappers.recovery = null`, `paranoidMode: true`, refreshes `envelopeMacB64`, and warns that historical Drive backups created earlier may still contain the prior recovery wrapper (offering explicit confirmed rotation/cleanup). Offers exit flow while unlocked by generating & verifying a new Recovery Key.

### Screen 13: Google Account Connection (`/vault/sync#account`) — `AUTH-003`, `AUTH-004`
- Displays **App Sign-In Identity** (`user.email`) alongside **Connected Google Drive Vault Storage** (`driveOwnerEmail`, `drive.file` scope, in-memory token state). Explicitly flags when the two emails differ. Actions: `Connect / Reconnect Google Account`, `Connect Another Google Account` (guided safe transition preserving local pending edits), `Disconnect Drive`.

### Screen 14: Google Drive Storage & Sync Status (`/vault/sync`) — `STORAGE-001`, `SYNC-001`
- 11-state Storage Health Card, metrics (`Last Confirmed Cloud Sync`, `Local vs. Drive Revision`, `Pending Local Queue`), real Drive Quota progress bar (or explicit `Unavailable (UNKNOWN)` when Drive omits quota under `drive.file`—never guessed), explicit Local-vs-Cloud eviction warning when unsynced edits exist, Action Bar (`Retry Sync`, `Refresh Status`, `Manage Google Storage` → `https://one.google.com/storage`, `Reconnect`, `Connect Another Google Account`), and expandable **Sanitized Sync Details** drawer (zero tokens or secrets).

### Screen 15: Storage-Full & Sync Conflict Resolution (`/vault/sync`) — `STORAGE-002`, `SYNC-002`
- **Storage-Full Panel**: Confirms local encrypted edits are safe and remote vault was untouched; surfaces `https://one.google.com/storage`, `Export .zsecure Backup`, `Retry Sync`, and `Connect Another Google Account`.
- **Conflict Resolution Panel (`SYNC_CONFLICT`)**: Compares local vs. remote revision & timestamps (plus non-secret record diff when unlocked) and offers `Export Local Backup First`, `Keep Local Version (Archive Remote)`, `Use Google Drive Version`, or `Merge Records`.

### Screen 16: User Profile & Settings (`/vault/settings`) — `PROD-009`, `PROD-011`
- Display Name (`members/{uid}`), Auto-Lock timeout (`1/5/10/15/30 min`), Lock on Tab Hidden, Clipboard Clear (`15s/30s/60s/Off`), Expiry Reminder window (`30/60/90 days`), Master Credential, Recovery & Paranoid Mode, Dual-Theme switcher (`Obsidian Dark` / `Crisp Light` / `System`), `PWAInstallButton`, legal links, `Lock Vault`, `Sign Out`, and Danger Zone (`Clear Local Browser Cache` with unsynced warning, `Delete Google Drive Vault` requiring `"DELETE DRIVE VAULT"`, `Remove Directory Entry` with provider-aware reauth/confirmation).

### Screen 17: Privacy Policy & Terms (`/privacy-policy`, `/terms`) — `PROD-011`
- Public editorial pages disclosing zero-knowledge encryption, minimal Firestore `{ displayName, joinedAt }`, Google Drive `drive.file` access, Cloudflare Pages / Firebase / Google dependencies, non-PCI-DSS notice, browser eviction realities, deletion semantics, and pre-commercial legal review notice.

### Screen 18: Admin Member Directory (`/admin`) — `ADMIN-001`, `ADMIN-002`
- Non-admins see `"Access Restricted"` and trigger **zero** Firestore admin queries. Verified admin (`avijit.connectify@gmail.com`) sees Total Member Count, Zero-Knowledge Admin Boundary attestation, and cursor-paginated table displaying strictly `{ displayName, joinedAt }` (plus truncated read-only UID reference).

### Screen 19: Not-Found & Error Boundary (`*`, `/error`) — `UX-004`
- Calm recovery screens exposing zero vault data or sensitive stack traces, with `"Lock Vault & Reload"` and `"Return Home"` / `"Open Vault"` actions.

---

## 6. Accessibility & Form Validation Matrix (`UX-005`)

- **Keyboard**: Full `Tab`/`Shift+Tab` traversal, visible focus rings, `Escape` closes modals, `Enter` activates cards, physical keyboard input on Master PIN keypad.
- **Screen Readers**: `aria-live="polite"` for toasts/sync updates, `aria-live="assertive"` for errors/storage-full warnings, masked fields announce field labels without leaking hidden values.
- **Color Independence**: Every health and validation state pairs color + distinct Lucide icon + explicit text label.
- **Validation**: Schema-driven `zod` validation with inline errors bound via `aria-invalid` and `aria-describedby`.
