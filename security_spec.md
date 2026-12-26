# Security Specification — Cajas Sorpresa Gastro

## 1. Data Invariants
1. **PIN-Gated Admin Authority Isolation**: Administrator operations (mutating `/places_vault/{vaultKey}/places/{placeId}`, mutating `/shared_games/{gameCode}`, editing/deleting existing `/reviews/{reviewId}` or `/reviews/{reviewId}/ratings/{ratingId}`, and rotating the admin PIN in `/app_config/admin`) require atomic verification of the configured SHA-256 PIN hash (`isConfiguredAdminPin`) via write-only `/admin_actions/{actionId}` batch proofs (`hasValidAdminBatch`), never exposing `pinHash` on readable documents.
2. **Confidential PIN Storage**: `/app_config/admin` and `/admin_actions/{actionId}` strictly deny all `get`, `list`, and `delete` operations (`allow get, list, delete: if false`), ensuring no client can read stored PIN hashes.
3. **Immutable Guest Ratings**: Shared-link guests may create new `/reviews/{reviewId}` (only with `ratingCount == 1`), append new individual ratings to `/reviews/{reviewId}/ratings/{ratingId}`, and increment `ratingCount` by `1` on the parent review while preserving `id`, `placeId`, and `placeName`. Guests can NEVER overwrite or delete existing ratings or reviews, nor inject shadow fields.
4. **Atomic Relational Sync**: Every `/reviews/{reviewId}/ratings/{ratingId}` creation MUST be accompanied in the same atomic batch by an existing or newly created `/reviews/{reviewId}` document (`existsAfter`). Every admin batch mutation MUST be paired in the same atomic batch with a server-timestamped `/admin_actions/{actionId}` proof (`getAfter(...).data.createdAt == request.time`).
5. **Private Catalog Isolation**: `/places_vault/{vaultKey}` denies all reads/lists, and `/places_vault/{vaultKey}/places/{placeId}` requires knowing the PIN-derived `vaultKey` and enforces `resource.data.vaultKey == vaultKey` on `allow list` queries (zero `get()` inside `allow list`).
6. **No Scraping on Shared Games**: `/shared_games/{gameCode}` allows single-document `get` by exact code only and denies `list` queries.
7. **Temporal Integrity & Input Bounds**: Every document write validates `request.time` on `createdAt`/`updatedAt`, strict regex IDs (`^[a-zA-Z0-9_\-]+$`), exact key allowlists (`hasAll`/`hasOnly` and `affectedKeys().hasOnly`), numeric bounds (`1 <= score <= 10`), and string/array `.size()` caps.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Config Read**: Guest attempts `getDoc('/app_config/admin')` -> `PERMISSION_DENIED`.
2. **Unauthenticated Admin Action Read**: Guest attempts `getDoc('/admin_actions/rev_rev_test')` -> `PERMISSION_DENIED`.
3. **Wrong PIN Batch Proof**: Attacker writes `/admin_actions/rev_r1` with wrong 64-char `pinHash` -> `PERMISSION_DENIED`.
4. **Stale Batch Proof Reuse**: Attacker attempts `deleteDoc('/reviews/r1')` without refreshing `/admin_actions/rev_r1` in the same atomic batch (`createdAt != request.time`) -> `PERMISSION_DENIED`.
5. **Vault Path Enumeration / Scraping**: Guest attempts `getDocs(collection(db, 'places_vault'))` -> `PERMISSION_DENIED`.
6. **Ghost Field Injection on Review Create**: Guest sends `{ ..., isAdmin: true }` in `/reviews/{reviewId}` -> `PERMISSION_DENIED` (blocked by `hasOnly`).
7. **Guest Overwrite Existing Rating**: Guest attempts `updateDoc('/reviews/r1/ratings/rat1', { score: 10 })` without valid admin batch proof -> `PERMISSION_DENIED`.
8. **Guest Delete Existing Rating**: Guest attempts `deleteDoc('/reviews/r1/ratings/rat1')` without valid admin batch proof -> `PERMISSION_DENIED`.
9. **Score Out of Bounds**: Client submits `score: 99` or `score: 0` on `/reviews/{reviewId}` or `ratings/{ratingId}` -> `PERMISSION_DENIED`.
10. **RatingCount Tampering**: Guest updates `/reviews/{reviewId}` setting `ratingCount: 1` when `existing().ratingCount == 2` -> `PERMISSION_DENIED` (`incoming().ratingCount == existing().ratingCount + 1`).
11. **Orphan Rating Without Parent Review**: Guest attempts to create `/reviews/nonexistent/ratings/r1` outside an atomic batch with parent creation -> `PERMISSION_DENIED` (`existsAfter`).
12. **Oversized Payload / Bad Document ID**: Client writes document with ID `bad/../../id` or 5,000-char string -> `PERMISSION_DENIED` (`isValidId`, `.size()` limits).
