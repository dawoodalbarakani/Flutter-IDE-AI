# MOMKEN Firestore Security Specification

## 1. Data Invariants
1. Every document in `/workspaces/{workspaceId}` must have `ownerId == request.auth.uid`, validated on create, immutable on update, and enforced on `list`/`get`/`delete`.
2. Every file in `/workspaces/{workspaceId}/files/{fileId}` must belong to an existing parent workspace (`exists` & `get` Master Gate verifying `parent.data.ownerId == request.auth.uid`), with `ownerId == request.auth.uid` and `workspaceId == workspaceId` immutable.
3. Every file `path` is strictly bounded (`1..200` chars), matches `^[a-zA-Z0-9_./\-]+$`, and must not contain `..` or begin with `/`.
4. Private user subcollections (`/users/{userId}/oauthConnections/{connectionId}` and `/users/{userId}/qualityReports/{reportId}`) are strictly gated on `request.auth.uid == userId`, `request.auth.token.email_verified == true`, and matching `ownerId == request.auth.uid`.
5. Every revision in `/workspaces/{workspaceId}/revisions/{revisionId}` is immutable (`allow update: if false`), requires `isWorkspaceOwner(workspaceId)`, caps `filesJson <= 262144`, and sets `createdAt == request.time`.
6. No raw OAuth access tokens, refresh tokens, or client secrets are ever stored in Firestore.
7. All `createdAt` and `updatedAt` timestamps must match `request.time`, and `createdAt` is immutable on updates.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write** to `/workspaces/{workspaceId}` -> Denied by `isVerifiedUser()`.
2. **Owner spoofing on create**: `/workspaces/ws1` with `ownerId: "victim-uid"` -> Denied by `incoming().ownerId == request.auth.uid`.
3. **Shadow field injection**: `/workspaces/ws1` with extra `isAdmin: true` -> Denied by `keys().hasOnly(...)`.
4. **Malicious Document ID**: `/workspaces/../../../../etc` -> Denied by `isValidId(workspaceId)`.
5. **Orphan file or revision write**: `/workspaces/nonexistent/files/f1` or `/workspaces/nonexistent/revisions/r1` -> Denied by `exists()` + `get()` Master Gate.
6. **Cross-tenant file/revision write**: Authenticated user B creating `/workspaces/userA_ws/files/f1` or `/workspaces/userA_ws/revisions/r1` even with `ownerId: userB` -> Denied by Master Gate checking parent `ownerId`.
7. **Path traversal in file path**: `path: "../../secrets.env"` -> Denied by `isSafeFilePath(data.path)`.
8. **Immutable owner hijack or revision tamper on update**: Modifying `ownerId`/`createdAt` on `/workspaces/ws1` or updating any `/revisions/{revisionId}` -> Denied by immutability checks (`allow update: if false` on revisions).
9. **Spoofed timestamp**: `createdAt` or `updatedAt` set to a past client timestamp -> Denied by `== request.time`.
10. **Denial-of-wallet string bomb**: `pubspecYaml` exceeding 65,536 chars, `filesJson` > 262,144 chars, or `name`/`label` > 120 chars -> Denied by `.size()` checks.
11. **Unverified email write**: Authenticated user with `email_verified == false` -> Denied by `request.auth.token.email_verified == true`.
12. **Blanket list scraping**: Querying `/workspaces` without `where('ownerId', '==', uid)` -> Denied by `allow list: if isVerifiedUser() && resource.data.ownerId == request.auth.uid`.
