# Habimora Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document lives under `/users/{userId}` and can only be read, listed, created, updated, or deleted when `request.auth != null && request.auth.uid == userId`.
2. **Identity Integrity**: Incoming `userId` must equal both the path `{userId}` and `request.auth.uid`, and is immutable on update.
3. **Verified Account Gate**: Writes require `request.auth.token.email_verified == true`.
4. **No Shadow Fields**: Strict `hasAll()` + `hasOnly()` checks reject arbitrary injected keys on create, and `diff().affectedKeys().hasOnly()` guards updates.
5. **Bounded Sizes & Valid IDs**: Every document ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars), every string enforces `.size()`, and `goals` array is bounded `<= 12`.
6. **Deterministic Entry Keys**: Habit entries use `${habitId}_${entryDate}` to eliminate duplicates per habit/day.
7. **Default-Deny Safety Net**: Any unmatched path (`/databases/{database}/documents/{document=**}`) denies all reads and writes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-user read**: User B attempts `get /users/userA`. Expected: `PERMISSION_DENIED`.
2. **Cross-user list**: User B attempts `list /users/userA/habits`. Expected: `PERMISSION_DENIED`.
3. **Unauthenticated read/write**: Signed-out client reads `/users/userA/habits/h1`. Expected: `PERMISSION_DENIED`.
4. **Identity spoofing**: User A creates `/users/userA/habits/h1` with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
5. **Unverified email write**: User A with `email_verified: false` writes `/users/userA`. Expected: `PERMISSION_DENIED`.
6. **Shadow field injection**: User A creates habit with extra `isAdmin: true`. Expected: `PERMISSION_DENIED`.
7. **ID poisoning**: User A creates habit at `/users/userA/habits/` + 200-char junk string. Expected: `PERMISSION_DENIED`.
8. **Value poisoning (type)**: User A updates `targetValue` to `"twenty"`. Expected: `PERMISSION_DENIED`.
9. **Value poisoning (oversize)**: User A writes habit `name` of 500 characters. Expected: `PERMISSION_DENIED`.
10. **Immutable field tampering**: User A updates habit changing `userId` or `createdAt`. Expected: `PERMISSION_DENIED`.
11. **Unbounded array injection**: User A updates profile with 50 entries in `goals`. Expected: `PERMISSION_DENIED`.
12. **Entry duplicate/invalid status**: User A writes entry with `completionStatus: "verified_hack"`. Expected: `PERMISSION_DENIED`.

## 3. Gym, Workouts & Celebrations Security Boundaries (Habimora 2.0)
1. **Strictly Private Training Collections**:
   - `/users/{userId}/workoutRoutines/{routineId}`
   - `/users/{userId}/customExercises/{exerciseId}`
   - `/users/{userId}/workoutSessions/{sessionId}`
   - `/users/{userId}/workoutSchedules/{dateId}`
   All four subcollections require authenticated ownership (`isOwner(userId)` for reads, `isVerifiedOwner(userId)` for writes), strict `hasAll`/`hasOnly` schema allowlists, bounded array limits (`<= 40` exercises per routine/session), and immutable `userId`/`createdAt` keys on update.
2. **Backend Route Isolation for Username/Password Accounts**:
   - `/api/data/workouts` (GET), `/api/data/workouts/routines/:id` (PUT/DELETE), `/api/data/workouts/exercises/:id` (PUT/DELETE), `/api/data/workouts/sessions/:id` (PUT/DELETE), and `/api/data/workouts/schedules/:dateKey` (PUT/DELETE) require a verified HttpOnly HMAC-SHA256 session cookie (`requireSession`) and scope every file store read/write exclusively to `req.sessionUser.uid`.
   - User-provided text (routine names, notes, custom exercise instructions/cues) is size-bounded and sanitized on the server (`sanitizeText`).
3. **Profile Preference Validation**:
   - Profile updates allowlist `weightUnit` (`'kg' | 'lbs'`), `celebrationPrefs` (`hasOnly(['enabled', 'intensity', 'soundEnabled'])`), `prNotificationsEnabled` (bool), `homeWidgets` (`<= 12` entries), and `linkedWorkoutHabitId` (`<= 128` chars) without relaxing immutable identity keys (`userId`, `createdAt`).
4. **Honesty & Data Integrity**:
   - Workout records, volume series, and anatomical muscle activity maps compute strictly from persisted user sessions (`status === 'completed'`). No fabricated baseline data is persisted or injected into empty accounts.
   - Celebration confetti and sound synthesis operate purely in memory on user interaction and are suppressed during hydration/re-render passes.

