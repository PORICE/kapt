# ExpoLead Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: User profiles (`/users/{userId}`) and workspace leads (`/workspaces/{workspaceId}/leads/{leadId}`) are never publicly readable or listable. Only verified workspace members (`exists(/databases/$(database)/documents/workspaces/$(workspaceId)/members/$(request.auth.uid))` or `ownerId == request.auth.uid`) can read or list workspace leads.
2. **Public Visitor Capture Boundary**: Unauthenticated visitors scanning a QR code can `get` `/publicPages/{slug}` (which holds zero PII) and `create` a single lead document at `/workspaces/{workspaceId}/leads/{leadId}` ONLY when `consentGiven == true`, `stage == 'new'`, `score` is bounded, and `createdAt == request.time`. Unauthenticated users can NEVER `read`, `list`, `update`, or `delete` any lead or workspace document.
3. **Immutable Ownership & Timestamps**: `ownerId`, `workspaceId`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` fields must match `request.time`.
4. **Role-Based Access Control (RBAC)**: Only verified workspace owners/admins (`owner` or `admin`) can delete workspace records, modify team roles, or alter workspace settings; `auditLogs` are append-only (`allow update, delete: if false`).
5. **Path Variable Hardening**: Every document ID path parameter on `get`, `create`, `update`, `delete` matches `^[a-zA-Z0-9_\\-]+$` and `<= 128` chars.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Shadow Field Injection on Lead Create**: Public visitor sends `{ ..., isAdmin: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Unconsented Lead Submission**: Visitor sends `{ ..., consentGiven: false }` -> Rejected by `data.consentGiven == true`.
3. **Spoofed Stage Bypass on Visitor Create**: Visitor sends `{ ..., stage: 'won', score: 999 }` -> Rejected by `data.stage == 'new'` and `data.score <= 100`.
4. **Cross-Workspace Read Attempt**: Signed-in user in Workspace A lists `/workspaces/ws-B/leads` -> Rejected by membership check on `ws-B`.
5. **Unverified Email Write**: Signed-in token with `email_verified: false` tries to create workspace -> Rejected by `isVerifiedUser()`.
6. **Privilege Escalation via Member Update**: `sales_rep` updates their own `/members/{uid}` document `role: 'owner'` -> Rejected by owner/admin gate.
7. **Immutable Timestamp Forgery**: Client sends `createdAt: '2020-01-01'` -> Rejected by `incoming().createdAt == request.time`.
8. **Audit Log Tampering**: Owner attempts `update` or `delete` on `/auditLogs/{logId}` -> Rejected (`allow update, delete: if false`).
9. **Public Page Enumeration**: Unauthenticated user attempts `list` on `/publicPages` -> Rejected (only `allow get` is permitted).
10. **Denial-of-Wallet Oversized String**: Attacker sends 50KB `fullName` string -> Rejected by `fullName.size() <= 120`.
11. **Unbounded Array Poisoning**: Attacker sends 200 items in `interests` -> Rejected by `interests.size() <= 10`.
12. **ID Poisoning**: Attacker targets `/workspaces/../../etc/leads/id` or 500-char ID -> Rejected by `isValidId()`.
