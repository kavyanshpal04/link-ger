# Security Specification for File Link Share

This document outlines the attribute-based access control (ABAC) matrix, validation invariants, and defensive design protecting the database of our shareable file links.

## 1. Data Invariants

1. **Relation Integrity**: Every file document must have a valid `id`, match its document ID, and contain an `ownerId` that matches the authenticated user who uploaded it.
2. **Immutability**: Once created, a file's metadata (`id`, `fileName`, `fileSize`, `mimeType`, `filePath`, `ownerId`, `ownerEmail`, `createdAt`, `isApk`) is strictly immutable. Only the `downloadCount` or `aiSummary` (for server-side analysis) can change in subsequent requests.
3. **Identity Verification**: File CRUD requests must come from authenticated users whose emails have been verified when required.
4. **Denial of Wallet Range validation**:
   - `id` must be alphanumeric.
   - `fileName` must be safe.
   - File size must be reasonable (e.g. up to 100MB, tracked within server constraints).
   - Keys on creation must be exact size 10 or 11 (with optional `aiSummary`).

---

## 2. The "Dirty Dozen" Malicious Payloads

These 12 scenarios test boundaries and must result in `PERMISSION_DENIED`:

### 1. The Impersonator Create
- **Attack**: Authenticated user `alice` attempts to upload a file record claiming `ownerId: "bob"`.
- **Pre-condition**: Signed in as `alice`.
- **Expected Outcome**: `PERMISSION_DENIED` - Identity mismatched.

### 2. The Ghost Field (Shadow Update)
- **Attack**: User attempts to append an unlisted payload field `isVerifiedBySystem: true` during creation.
- **Expected Outcome**: `PERMISSION_DENIED` - strict schema keys verification fails.

### 3. The Temporal Cheat
- **Attack**: Authenticated user attempts to set `createdAt: Timestamp.now() + 100000` (future timestamp) instead of `request.time`.
- **Expected Outcome**: `PERMISSION_DENIED` - strict Server Timestamp equality check fails.

### 4. The Path Variable ID Poisoning
- **Attack**: Attacker attempts to target a document with an ID longer than 128 characters or containing illegal shell code character injections.
- **Expected Outcome**: `PERMISSION_DENIED` - `isValidId()` regex check fails.

### 5. Multi-player Spoof deletion
- **Attack**: User `bob` tries to delete `alice`'s uploaded file metadata document.
- **Expected Outcome**: `PERMISSION_DENIED` - Delete is restricted to `ownerId == request.auth.uid`.

### 6. The Metadata Override (Immutability Violation)
- **Attack**: User attempts to update `fileName` or `fileSize` of an existing shareable link.
- **Expected Outcome**: `PERMISSION_DENIED` - affectedKeys contains immutable properties.

### 7. The Unauthenticated Download Injection
- **Attack**: Public/unauthenticated client parses metadata fields or increments `downloadCount` with custom high value.
- **Expected Outcome**: Only server-side or authenticated owner can modify, or strict validation limits updates to specific actions.

### 8. The Invalid MIME Hack
- **Attack**: User attempts to upload with a non-string `mimeType` or an excessively large mimeType field to bloat storage documents.
- **Expected Outcome**: `PERMISSION_DENIED` - type check fails.

### 9. Self-assigned Creator escalation
- **Attack**: Attacker attempts to register/create a file setting high permissions or overriding system flags.
- **Expected Outcome**: `PERMISSION_DENIED`.

### 10. The Recursive Cost List Scraping
- **Attack**: Public user issues a blanket collection query (`getDocs(collection('uploadedFiles'))`) without a proper constraint to read all users' shareable link records.
- **Expected Outcome**: `PERMISSION_DENIED` - blanket list queries without strict filtering are blocked.

### 11. Denial of Wallet Blob Creation
- **Attack**: Supplying a file name of 500,000 characters to consume storage billing.
- **Expected Outcome**: `PERMISSION_DENIED` - string length bounds enforced (`fileName.size() <= 255`).

### 12. Negative Stats Invalidation
- **Attack**: User updates `downloadCount` by decrementing it or setting it to a negative number.
- **Expected Outcome**: `PERMISSION_DENIED` - download count must be strictly incrementing or a valid update.

---

## 3. Test Runner Specification

Standard security unit tests would be evaluated as:
```typescript
// firestore.rules.test.ts (logical conceptual runner)
import { assertFails, assertSucceeds, initializeTestApp } from '@firebase/rules-unit-testing';

// ... logical setup representing tests enforcing the above security conditions
```
