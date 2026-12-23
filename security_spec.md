# Zip Rush Firestore Security Specification

## 1. Data Invariants
- `/users/{userId}` is strictly private to the authenticated owner (`request.auth.uid == userId`). No user can read, list, update, or delete another user's profile.
- `/leaderboard/{userId}` contains zero PII (no email, phone, or address) and is keyed by the owner's UID. Writes require a verified authenticated owner whose `data.uid == request.auth.uid == userId`.
- `/sharedChallenges/{challengeId}` snapshots are immutable once created (`allow update: if false`), contain zero PII, and can only be created or deleted by their verified creator.
- All timestamps (`createdAt`, `updatedAt`) must equal server `request.time`. `createdAt` and `uid` / `creatorUid` are immutable on updates.
- All document IDs must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
- All strings and arrays have explicit bounded sizes.

## 2. The "Dirty Dozen" Payloads (All Must Be Denied)
1. **Unauthenticated profile read**: GET `/users/alice` without auth.
2. **Cross-user profile read**: GET `/users/bob` while signed in as `alice`.
3. **Shadow field on user create**: CREATE `/users/alice` containing extra key `isAdmin: true`.
4. **UID spoofing on leaderboard create**: CREATE `/leaderboard/bob` with `uid: 'bob'` while signed in as `alice`.
5. **Unverified email write**: CREATE `/leaderboard/alice` with `email_verified: false`.
6. **Negative score poisoning**: UPDATE `/leaderboard/alice` with `totalScore: -500`.
7. **Overflow level poisoning**: UPDATE `/users/alice` with `highestLevel: 999999`.
8. **Type confusion on theme**: UPDATE `/users/alice` with `selectedTheme: 12345` or `'invalid-theme'`.
9. **Client-forged timestamp**: CREATE `/leaderboard/alice` with `createdAt: new Date(2020, 0, 1)`.
10. **Immutable challenge mutation**: UPDATE `/sharedChallenges/ch_01` after creation.
11. **Oversized document ID**: CREATE `/sharedChallenges/${'a'.repeat(200)}`.
12. **Cross-user challenge list**: LIST `/sharedChallenges` without scoping to `creatorUid == request.auth.uid`.
