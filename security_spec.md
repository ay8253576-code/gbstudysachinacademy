# Security Specification — GB STUDY Firestore Rules

## 1. Data Invariants
1. A `donated_batches/{batchId}` document contains strictly non-PII batch metadata and bounded arrays (`subjects.size() <= 80`, `liveVideos.size() <= 25`).
2. `batchId`, `packId`, and `userId` path variables must satisfy `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `size <= 128`).
3. Only email-verified authenticated Firebase users (`request.auth.token.email_verified == true`) can create, update, or delete donated batch documents, and `incoming().ownerUid == request.auth.uid` must hold on create and stay immutable on update (unless `isAdmin()`).
4. A `donated_batches/{batchId}/topic_packs/{packId}` document must reference an existing parent `donated_batches/{batchId}` document (`exists(...)`), match `incoming().batchId == batchId`, and belong to the parent batch owner (`parent.ownerUid == request.auth.uid`) or `isAdmin()`.
5. `topic_packs.lectures` is strictly bounded (`<= 25` items) to prevent 1MB exhaustion and runaway document writes.
6. Every timestamp (`createdAt`, `updatedAt`) is strictly server-validated via `request.time`.
7. `user_preferences/{userId}` is strictly owner-isolated (no `list`, no cross-user `get`, no client writes for other UIDs).
8. `admins/{userId}` forbids all client writes; users can only `get` their own marker document.
9. `isArchived == true` locks non-admin updates on `donated_batches` (terminal state lock; only `isAdmin()` can restore/archive).
10. List queries on `donated_batches` explicitly require `resource.data.isArchived == false || isAdmin() || isOwner(resource.data.ownerUid)` (zero blanket reads).
11. List queries on `topic_packs` verify the parent document is non-archived (or caller is parent owner / admin) via the Master Gate.
12. All `create` operations enforce `keys().hasAll(...) && keys().hasOnly(...)`; all `update` operations validate `isValidEntity(incoming())` plus `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Write**: Create `donated_batches/364` with no `request.auth`. -> `PERMISSION_DENIED`
2. **Unverified Email Spoof**: Create/update as `gbstudy55@gmail.com` with `email_verified: false`. -> `PERMISSION_DENIED`
3. **Identity Spoofing**: Create `donated_batches/364` with `ownerUid: "victim_uid"`. -> `PERMISSION_DENIED`
4. **Shadow Ghost Field**: Create `donated_batches/364` with extra key `isAdmin: true`. -> `PERMISSION_DENIED`
5. **ID Poisoning**: Create `donated_batches/<150-char-junk-id>`. -> `PERMISSION_DENIED`
6. **Client Timestamp Tampering**: Create `donated_batches/364` with `createdAt: Timestamp(2020-01-01)`. -> `PERMISSION_DENIED`
7. **Orphaned Topic Pack**: Create `donated_batches/missing_999/topic_packs/p1` with no parent doc. -> `PERMISSION_DENIED`
8. **Cross-Owner Subcollection Hijack**: Create `topic_packs/p1` inside another user's donated batch. -> `PERMISSION_DENIED`
9. **Oversized Array Exhaustion**: Create `topic_packs/p1` with `lectures.size() == 30`. -> `PERMISSION_DENIED`
10. **Immutable Field Mutation**: Update `donated_batches/364` changing `ownerUid` or `createdAt`. -> `PERMISSION_DENIED`
11. **Terminal State Violation**: Non-admin updates a `donated_batches/364` where `existing().isArchived == true`. -> `PERMISSION_DENIED`
12. **Privilege Escalation / Cross-User Read**: Write `admins/{uid}` or read `user_preferences/{otherUid}`. -> `PERMISSION_DENIED`
