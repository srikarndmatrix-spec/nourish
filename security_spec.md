# Nourish Security Specification (Payload-First TDD)

## 1. Data Invariants

1. **Private Ownership**: Every document lives beneath `/users/{userId}` and carries an immutable `ownerId` strictly equal to `request.auth.uid` and `{userId}`.
2. **Verified Email Gate**: Every read and write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **No PII Stored in Firestore**: Emails, phone numbers, and street addresses are never persisted in Firestore documents; only Firebase Auth holds account email.
4. **Master Gate Parent Existence**: Subcollection creates and updates require the parent `/users/{userId}` document to exist (checked via `existsAfter` so atomic profile+seed batches succeed while orphaned writes fail).
5. **Relational Integrity for Meal Slots**: Creating or updating a `MealSlot` requires the referenced `recipeId` to exist under `/users/{userId}/recipes/{recipeId}`.
6. **Strict Schema & Size Bounds**: Every document enforces `hasAll` and `hasOnly` on create, explicit `affectedKeys().hasOnly(...)` action branches on update, strict `isValidId()` regex guards on single-document path variables, and `.size()` checks on every string and array.
7. **Temporal Integrity**: `createdAt == request.time` on create (immutable thereafter); `updatedAt == request.time` on both create and update.
8. **Secure List Queries**: `allow list` verifies `isVerifiedOwner(userId)` AND `resource.data.ownerId == request.auth.uid`. Root `/users` listing is completely forbidden.
9. **Calorie Log & Goal Bounds**: `calorieLogs` documents require integer `calories` in `[1, 10000]`, bounded `name` (1..100), `portion` (0..40), `notes` (0..200), optional `recipeId` (empty or valid ID; no `exists()` requirement so historical logs remain readable/editable if a recipe is deleted), and `dailyCalorieGoal` on `UserProfile` is an optional integer in `[500, 15000]`.
10. **User Preference Enum Bounds**: Optional `theme` on `UserProfile` must be one of `['light', 'dark', 'system']` (4..6 chars) and optional `language` must be one of `['en', 'hi', 'te', 'es', 'fr']` (2 chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Unauthenticated Recipe Read**: `GET /users/alice/recipes/r1` with `auth = null`.
2. **Unverified Email Write**: `CREATE /users/alice` with `auth = { uid: 'alice', token: { email_verified: false } }`.
3. **Cross-User Read**: `GET /users/alice/recipes/r1` as verified `bob`.
4. **Cross-User List**: `LIST /users/alice/recipes` as verified `bob`.
5. **Identity Spoofing in Payload**: `CREATE /users/alice/recipes/r2` as `alice` with `{ ownerId: 'bob', ... }`.
6. **Shadow / Ghost Field Injection**: `CREATE /users/alice/recipes/r2` with valid fields plus `{ isAdmin: true }`.
7. **Update-Gap Value Poisoning**: `UPDATE /users/alice/recipes/r1` changing `title` to a 500-character string or `baseServings` to `999`.
8. **Immutable Field Mutation**: `UPDATE /users/alice/recipes/r1` changing `ownerId` or `createdAt`.
9. **Client Timestamp Forgery**: `CREATE /users/alice/recipes/r2` with `createdAt` set to a past timestamp instead of `request.time`.
10. **Path Variable ID Poisoning**: `CREATE /users/alice/recipes/bad$id!with/junk` or 200-char ID.
11. **Orphaned Meal Slot**: `CREATE /users/alice/mealSlots/s1` referencing nonexistent `recipeId: 'missing_recipe'`.
12. **Array Exhaustion Attack**: `CREATE /users/alice/recipes/r3` with `ingredients` length `41` or `steps` length `31`, or `groceryWeeks` with `201` checked keys.
13. **Calorie Log Bounds & Cross-User Tampering**: `CREATE /users/alice/calorieLogs/c1` with `calories: 0`, `calories: 99999`, `notes` of 250 chars, or `LIST /users/alice/calorieLogs` as verified `bob`; `UPDATE /users/alice` setting `dailyCalorieGoal: 50` or `50000`.
14. **Invalid Preference Values**: `CREATE` or `UPDATE /users/alice` setting `theme: 'neon'` or `language: 'xx'`, or attempting to reset `seeded: false` alongside a preference update.

## 3. Red Team Audit Notes

- **Shadow Update Test**: Blocked by `hasOnly(...)` in `isValid*` helpers and `affectedKeys().hasOnly(...)` in every update action branch.
- **Email Spoofing Test**: No email-string admin shortcuts exist; all operations mandate `request.auth.token.email_verified == true` and UID equality.
- **PII Blanket Test**: No PII fields exist in schema; `/users/{userId}` allows `get` only to `isVerifiedOwner(userId)` and explicitly denies `list`.
- **Query Trust Test**: Every `allow list` checks `isVerifiedOwner(userId) && resource.data.ownerId == request.auth.uid`.
- **Value Poisoning Test**: Every `allow update` begins with `isVerifiedOwner` + `isValidId` + `isValid[Entity](incoming())` before any action branch.
