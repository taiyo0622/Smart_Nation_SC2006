# Stakeholder access policy

Protected API routes require `Authorization: Bearer <access-token>`. Supabase validates the token; the application then looks up `accounts` using its verified issuer and subject. Every request checks token expiry, ACTIVE status, a supported local role, account-wide revocation time and token-specific logout revocation. Roles are not trusted from request bodies, JWT `role`, `user_metadata` or `app_metadata`. The current database role is authoritative, including manually provisioned SYSTEM_ADMIN accounts.

| Endpoint family                                                | Allowed stakeholder        | Additional restrictions                                                                                   |
| -------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------- |
| `/api/children` and child preferences/matches/ranking          | PARENT                     | Only that parent's child profiles and result sets                                                         |
| `/api/shortlist`, comparison and travel-mode comparison        | PARENT                     | Only that parent's shortlist; supplied children must belong to them                                       |
| `/api/workspace`, drafts, submissions and published profiles   | TUITION_CENTRE             | Own draft/registration or current centre ownership; publishing requires approved ownership                |
| `POST /api/conversations`                                      | PARENT                     | Approved centre with active owner                                                                         |
| Conversation inbox, messages and read markers                  | PARENT or TUITION_CENTRE   | Actual parent participant or current approved centre owner; administrators have no private-message access |
| `/api/admin/accounts` and ownership-transfer initiation        | SYSTEM_ADMIN               | Existing audit, last-admin, role-dependency and confirmation safeguards remain enforced                   |
| `/api/admin/registrations` and review decisions                | SYSTEM_ADMIN               | Pending/version/ownership constraints and transactional audit                                             |
| `/api/auth/me`, `/login/session`, authenticated login/logout   | Any active supported role  | Current account only; browser endpoints use an HttpOnly cookie                                            |
| `/api/auth/register`, `/login/register`, invitation acceptance | Verified provider identity | Explicit onboarding only; public registration cannot grant SYSTEM_ADMIN                                   |
| `/api/centres`, public place/centre details and health         | Public                     | Public discovery excludes private drafts and unpublished details                                          |

SYSTEM_ADMIN is an administrative stakeholder, not a blanket bypass of parent/centre ownership or message privacy. Unsupported roles fail closed. Missing/invalid/expired/revoked tokens receive 401; wrong roles or inactive accounts receive 403; inaccessible private participant/child records generally receive 404 to avoid revealing their existence. Approved-owner checks may return 403.

Role changes through account administration invalidate earlier access tokens. Sign in again after a role change. Do not assign privileges using user-editable metadata or expose Supabase secret/service-role keys to the browser.

The login page's cookie is scoped to `/login`; it is not accepted as authentication for `/api` routes. A separate frontend must attach its provider bearer token. Signup is intentionally unauthenticated but origin-checked and rate-limited. Browser onboarding mutations require matching Origin and a validated cookie token.

Verification: `make check` covers provider signature/issuer/audience checks, cookie/origin safety and domain rules. `make test-db` runs real-SQL ownership and approval scenarios, missing/invalid/wrong-role checks for every protected stakeholder route, current-role lookup, role-change revocation, inactive accounts and expiry. All database test fixtures and writes are rolled back.
