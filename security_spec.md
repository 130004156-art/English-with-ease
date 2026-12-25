# Security Specification — English With Ease

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs exclusively to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. `userId` in every document payload must match both the path wildcard `{userId}` and `request.auth.uid`, and is immutable on update.
3. No unauthenticated or cross-user read, list, create, update, or delete is permitted anywhere in the database.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`. Date document IDs under `dailyProgress` match `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`.
5. Every string field is strictly bounded by `.size()` checks matching `firebase-blueprint.json`.
6. Every array field is strictly bounded by `.size()` and first-element type validation.
7. All timestamps (`createdAt`, `updatedAt`) must equal `request.time`. `createdAt` is immutable on update.
8. Unknown/shadow fields are rejected on create (`hasOnly`) and on update (`affectedKeys().hasOnly(...)`).
9. Subcollection writes require the parent `/users/{userId}` profile document to exist (except initial profile creation).

## 2. Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. **Cross-user profile read**: User B reads `/users/userA`.
2. **Cross-user subcollection list**: User B queries `/users/userA/vocabulary`.
3. **Spoofed userId on create**: User A creates `/users/userA/vocabulary/word1` with `userId: "userB"`.
4. **Unverified email write**: Token has `email_verified: false` attempting to create `/users/userA`.
5. **Shadow field injection on profile**: Creating `/users/userA` with extra field `isAdmin: true`.
6. **Shadow field update on vocabulary**: Updating `/users/userA/vocabulary/word1` with `role: "owner"`.
7. **Immutable userId hijack**: Updating `/users/userA/mistakes/m1` to change `userId` to `"userB"`.
8. **Immutable createdAt tamper**: Updating `/users/userA` with a modified `createdAt`.
9. **Spoofed client timestamp**: Creating `/users/userA/dailyProgress/2026-12-24` with a hardcoded past `updatedAt`.
10. **Oversized string poisoning**: Creating `/users/userA/savedSentences/s1` with `englishText` of length > 500.
11. **Oversized array poisoning**: Creating `/users/userA/conversations/c1` with 61 transcript entries.
12. **Invalid document ID injection**: Creating `/users/userA/vocabulary/bad id!@#` with invalid characters.
