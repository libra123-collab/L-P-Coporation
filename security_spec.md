# AstraAI Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Integrity**: Every document under `/users/{userId}` must have `uid == userId == request.auth.uid`, and `request.auth.token.email_verified == true`.
2. **Prevent Self-Assigned Privileged Roles**: Non-admin user profile creation may only initialize `role == 'KH'` (customer default) and may never escalate `role` on update without admin authorization.
3. **Master Gate**: Every subcollection document under `/users/{userId}/records/{recordId}` validates both `isValidId(userId)`, `isValidId(recordId)`, `ownerId == request.auth.uid`, and parent existence via `exists(/databases/$(database)/documents/users/$(userId))`.
4. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, and `createdAt` cannot change after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
5. **PII Isolation**: User documents contain `email` and `name`, so `get` is strictly restricted to the owning user (`userId == request.auth.uid`) or verified bootstrapped/listed admins (`isAdmin()`). Unfiltered collection `list` on `/users` is denied for non-admins.
6. **Health Probe Isolation**: `/test/{docId}` only permits `get` on `docId == 'connection'` and denies all writes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated `get` / `create` on `/users/u1` -> `PERMISSION_DENIED`.
2. Unverified email token (`email_verified: false`) attempting `create` on `/users/u1` even with matching admin email -> `PERMISSION_DENIED`.
3. Identity spoofing: `auth.uid = 'u1'` writing `/users/u2` or setting `data.uid = 'u2'` -> `PERMISSION_DENIED`.
4. Privilege escalation on signup: `auth.uid = 'u1'` creating `/users/u1` with `role: 'AD'` -> `PERMISSION_DENIED`.
5. Privilege escalation on update: `auth.uid = 'u1'` updating `/users/u1` changing `role` from `'KH'` to `'AD'` -> `PERMISSION_DENIED`.
6. Ghost/shadow field injection: adding `isVerified: true` to `/users/u1` -> `PERMISSION_DENIED`.
7. Resource poisoning: document ID containing invalid characters or `> 128` chars (`bad/id` or 200-char ID) -> `PERMISSION_DENIED`.
8. Oversized string DoW attack: `name` exceeding 100 chars or `subtitle` exceeding 300 chars -> `PERMISSION_DENIED`.
9. Client timestamp forgery: `createdAt` or `updatedAt` set to a forged past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. Cross-user PII read: `auth.uid = 'u2'` reading `/users/u1` -> `PERMISSION_DENIED`.
11. Orphaned record write: creating `/users/u1/records/r1` when `/users/u1` does not exist -> `PERMISSION_DENIED`.
12. Terminal state tampering: non-admin modifying a record after `status == 'completed'` -> `PERMISSION_DENIED`.
