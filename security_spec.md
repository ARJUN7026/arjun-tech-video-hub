# Security Specification — VideoLink Hub

## 1. Data Invariants
- Public visitors (unauthenticated) may ONLY read (`get` or `list`) `/videos/{videoId}` documents where `published == true`.
- Draft videos (`published == false`) are strictly restricted to authenticated, email-verified admins.
- Only authenticated, email-verified admins (`mallukoti5@gmail.com` or registered `/admins/{uid}`) may create, update, or delete `/videos/{videoId}` and `/channel/profile`.
- Every document write validates exact allowed keys (`hasAll` + `hasOnly`), field types, string length limits, immutable `ownerId` and `createdAt`, and server-enforced `request.time` timestamps.
- Binary video files are never stored in Firestore; only validated HTTPS streaming URLs and storage paths are persisted.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated visitor creates a video document -> `PERMISSION_DENIED`
2. Authenticated non-admin visitor creates a video document -> `PERMISSION_DENIED`
3. Authenticated non-admin visitor queries unpublished draft videos (`list` without `published == true`) -> `PERMISSION_DENIED`
4. Authenticated non-admin visitor updates `published: true` on a draft video -> `PERMISSION_DENIED`
5. Admin attempts to create a video with an unknown ghost field `isFeaturedSuperAdmin: true` -> `PERMISSION_DENIED`
6. Admin attempts to create a video with an invalid `videoId` containing slashes/spaces (`../../bad`) -> `PERMISSION_DENIED`
7. Admin attempts to spoof `ownerId` to another user's UID on create -> `PERMISSION_DENIED`
8. Admin attempts to forge `createdAt` or `updatedAt` with a client timestamp instead of `request.time` -> `PERMISSION_DENIED`
9. Admin attempts to mutate immutable `ownerId` or `createdAt` on update -> `PERMISSION_DENIED`
10. Admin attempts to upload an oversized `title` (> 140 chars) or `fileSizeBytes` (> 262144000) -> `PERMISSION_DENIED`
11. Unverified email user matching admin email tries to write -> `PERMISSION_DENIED` (`email_verified == true` required)
12. Non-admin attempts to write to `/admins/{uid}` to escalate privileges -> `PERMISSION_DENIED`
