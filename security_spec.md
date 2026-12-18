# Firestore Security Specification — Jarvis Brain Database

## 1. Data Invariants
1. Every `BrainProfile` and `BrainMemory` document resides strictly under `/users/{userId}/...` where `{userId}` matches `request.auth.uid` (or an explicit verified admin).
2. No unauthenticated reads or writes are permitted on any collection.
3. `ownerId` in incoming documents MUST equal `request.auth.uid` on create and remain immutable (`incoming().ownerId == existing().ownerId`) on update.
4. `createdAt` MUST equal `request.time` on create and remain immutable on update.
5. `updatedAt` MUST equal `request.time` on both create and update.
6. All string fields enforce strict `minLength`/`maxLength` boundaries matching `firebase-blueprint.json`.
7. Extra/ghost fields are rejected on create (`hasOnly`) and update (`affectedKeys().hasOnly(...)`).
8. Verified email (`request.auth.token.email_verified == true`) is required for all writes and admin overrides.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read/write to `/users/u1/brain_profile/main` -> `PERMISSION_DENIED`.
2. Cross-user read by `userB` on `/users/userA/brain_memories/m1` -> `PERMISSION_DENIED`.
3. Cross-user list query by `userB` on `/users/userA/brain_memories` -> `PERMISSION_DENIED`.
4. Shadow field injection (`isAdmin: true`, `shadowKey: 1`) on `BrainProfile` create -> `PERMISSION_DENIED`.
5. Shadow field injection on `BrainMemory` update -> `PERMISSION_DENIED`.
6. Owner spoofing (`ownerId: "victimUid"` inside `/users/attackerUid/brain_memories/m1`) -> `PERMISSION_DENIED`.
7. Changing `ownerId` or `createdAt` during update -> `PERMISSION_DENIED`.
8. Client-spoofed `createdAt` or `updatedAt` not equal to `request.time` -> `PERMISSION_DENIED`.
9. Oversized document ID (`> 128` chars or invalid characters like `bad$id`) -> `PERMISSION_DENIED`.
10. Oversized `content` string (`> 2000` chars) or empty `title` -> `PERMISSION_DENIED`.
11. Invalid `category` enum (`"Hacked"`) or negative `minimumFeePkr` -> `PERMISSION_DENIED`.
12. Unverified admin email (`email: "awaisitservice@gmail.com"`, `email_verified: false`) attempting cross-user access -> `PERMISSION_DENIED`.
