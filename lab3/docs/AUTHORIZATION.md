# Stakeholder access policy

Centre lifecycle access: separate lesson management/publication requires current approved ownership and an ACTIVE TUITION_CENTRE account, including before first public listing. PENDING/rejected applicants may edit/resubmit identity details, not lessons. Both the lesson-draft endpoint and publication control check this inside their transaction. Approval is independent of public visibility; existing public-only message participant/approved-owner checks remain. See [the current contract and verification](CENTRE_REGISTRATION.md).

Protected API routes require `Authorization: Bearer <access-token>`. Supabase validates the token; the application then looks up `accounts` using its verified issuer and subject. Every request checks token expiry, ACTIVE status, a supported local role, account-wide revocation time and token-specific logout revocation. Roles are not trusted from request bodies, JWT `role`, `user_metadata` or `app_metadata`. The current database role is authoritative, including manually provisioned SYSTEM_ADMIN accounts.

| Endpoint family                                              | Allowed stakeholder        | Additional restrictions                                                                                   |
| ------------------------------------------------------------ | -------------------------- | --------------------------------------------------------------------------------------------------------- |
| `/api/children` and child preferences/matches/ranking        | PARENT                     | Only that parent's child profiles and result sets                                                         |
| `/api/shortlist`, comparison and travel-mode comparison      | PARENT                     | Only that parent's shortlist; supplied children must belong to them                                       |
| `/api/workspace`, drafts, submissions and published profiles | TUITION_CENTRE             | Own draft/registration or current centre ownership; publishing requires approved ownership                |
| `POST /api/conversations`                                    | PARENT                     | Approved centre with active owner                                                                         |
| Conversation inbox, messages and read markers                | PARENT or TUITION_CENTRE   | Actual parent participant or current approved centre owner; administrators have no private-message access |
| `/api/admin/accounts` and ownership-transfer initiation      | SYSTEM_ADMIN               | Existing audit, last-admin, role-dependency and confirmation safeguards remain enforced                   |
| `/api/admin/registrations` and review decisions              | SYSTEM_ADMIN               | Pending/version/ownership constraints and transactional audit                                             |
| `/api/auth/me`, `/api/auth/login`, `/api/auth/logout`        | Any active supported role  | Current account only; provider bearer required                                                            |
| `/api/auth/register`, invitation acceptance                  | Verified provider identity | Explicit onboarding only; public registration cannot grant SYSTEM_ADMIN                                   |
| `/api/centres`, public place/centre details and health       | Public                     | Public discovery excludes private drafts and unpublished details                                          |

SYSTEM_ADMIN is an administrative stakeholder, not a blanket bypass of parent/centre ownership or message privacy. Unsupported roles fail closed. Missing/invalid/expired/revoked tokens receive 401; wrong roles or inactive accounts receive 403; inaccessible private participant/child records generally receive 404 to avoid revealing their existence. Approved-owner checks may return 403.

Role changes through account administration invalidate earlier access tokens. Sign in again after a role change. Do not assign privileges using user-editable metadata or expose Supabase secret/service-role keys to the browser.

Expired token-specific logout records may be pruned from `revoked_access_tokens` only when `expires_at <= now()`. Authentication rejects expired tokens before checking revocation, so these rows no longer affect access. Retain unexpired revocations, account-wide revocation timestamps and audit history. This housekeeping requires no schema migration.

The React frontend signs in through the Supabase SDK and attaches its provider bearer token to protected API requests. Local onboarding verifies that bearer before assigning a permitted public role. The retired `/login` cookie endpoints are removed, and cookies are not accepted as API authentication.

Verification: `make check` covers provider signature/issuer/audience checks, OIDC state safety, removal of the old cookie routes, frontend context/session handling and domain rules. `make test-db` runs real-SQL ownership and approval scenarios, missing/invalid/wrong-role checks for every protected stakeholder route, current-role lookup, role-change revocation, inactive accounts and expiry. All database test fixtures and writes are rolled back.
