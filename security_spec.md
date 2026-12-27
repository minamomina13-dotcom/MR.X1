# PawDash Security Specification (Phase 0 TDD)

## Data Invariants
1. **Owner-Only Profile & Cloud Sync (`/users/{userId}`)**: A player may only read, create, or update their own profile document (`userId == request.auth.uid` and `uid == request.auth.uid`), with verified email authentication. `createdAt` and `uid` are immutable.
2. **Public Leaderboard Integrity (`/leaderboard/{entryId}`)**: Publicly readable for global ranking without leaking any PII (no emails, tokens, or addresses). Only verified signed-in owners may create/update their own entry (`entryId == request.auth.uid` and `uid == request.auth.uid`), with bounded scores (`0 <= score <= 1000000`) and strict string sizes.
3. **Private Support Tickets (`/supportTickets/{ticketId}`)**: Players can only create, read, and list their own support tickets (`resource.data.uid == request.auth.uid`). Terminal `resolved` tickets cannot be reopened or tampered with by the client.
4. **Immutable Purchase Receipts (`/purchases/{purchaseId}`)**: Players can create and read their own completed purchase receipts (`uid == request.auth.uid`), and receipts are strictly immutable (`update` and `delete` denied).

## Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `/users/user123` -> `PERMISSION_DENIED`
2. Authenticated user A reading `/users/userB` -> `PERMISSION_DENIED`
3. Unverified email user writing to `/leaderboard/userA` -> `PERMISSION_DENIED`
4. Shadow field injection (`isAdmin: true`) in `/users/userA` -> `PERMISSION_DENIED`
5. Identity spoofing (`uid: "victim"`) on `/supportTickets/t1` -> `PERMISSION_DENIED`
6. Forging `createdAt` timestamp on `/users/userA` (`createdAt != request.time`) -> `PERMISSION_DENIED`
7. Modifying immutable `uid` on `/users/userA` update -> `PERMISSION_DENIED`
8. Injecting 1MB string into `playerName` or `entryId` -> `PERMISSION_DENIED`
9. Negative or absurd `score` (`-50` or `999999999`) on `/leaderboard/userA` -> `PERMISSION_DENIED`
10. Unbounded array (`unlockedItems` > 40 items) on `/users/userA` -> `PERMISSION_DENIED`
11. Listing all `/supportTickets` without `uid == request.auth.uid` filter -> `PERMISSION_DENIED`
12. Mutating or deleting a `/purchases/{purchaseId}` receipt -> `PERMISSION_DENIED`
