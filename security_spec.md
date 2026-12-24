# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Zero Banking Secrets in Firestore**: Only `members/{uid}` (`{ displayName, joinedAt }`) and server-provisioned `admins/{uid}` (`{ role, email, provisionedAt }`) exist.
2. **Strict Ownership**: A user may only read, create, update, or delete their own `members/{uid}` document.
3. **Admin-Only Directory Listing**: Only a verified administrator (`email_verified == true` AND either existing `admins/{uid}` document or verified Google sign-in as `avijit.connectify@gmail.com`) may `list` `/members` or `get` another member's document.
4. **Immutable Join Timestamp & Strict Keys**: `joinedAt` must equal `request.time` on create and remain unchanged on update. No shadow fields (such as `role`, `isAdmin`, `email`, `password`) are permitted on `members/{uid}`.
5. **Unwritable Admin Directory**: Client SDKs can never create, update, delete, or list `/admins`.

## 2. The "Dirty Dozen" Payloads (All Must Return `PERMISSION_DENIED`)
1. Unauthenticated `get` on `/members/user123`.
2. Unauthenticated `list` on `/members`.
3. Authenticated non-admin `list` on `/members` (collection scraping).
4. Authenticated non-admin `get` on `/members/otherUser`.
5. Shadow-field create on `/members/selfUid`: `{ displayName: "Alice", joinedAt: SERVER_TIME, role: "admin" }`.
6. Backdated timestamp create on `/members/selfUid`: `{ displayName: "Alice", joinedAt: "2020-01-01T00:00:00Z" }`.
7. Oversized displayName create (`> 80` chars) on `/members/selfUid`.
8. Unverified email user (`email_verified: false`) creating `/members/selfUid`.
9. Spoofed admin (`email: "avijit.connectify@gmail.com"`, `email_verified: false`) listing `/members`.
10. Update attempting to mutate `joinedAt` on `/members/selfUid`.
11. Authenticated user creating `/admins/selfUid` (`{ role: "admin", email: "attacker@example.com", provisionedAt: SERVER_TIME }`).
12. Path ID poisoning (`docId` containing invalid characters or `> 128` chars) on `/members/{badId}` or any unspecified collection `/vaults/any`.
