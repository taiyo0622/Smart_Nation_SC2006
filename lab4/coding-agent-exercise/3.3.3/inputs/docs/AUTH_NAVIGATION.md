# Authentication navigation (T10 / UC-02)

Approved by Shawn on 25 October 2026 after code review. SRS 2.6 governs return to a permitted requested function. Keep Supabase authentication, verified profile onboarding and invitation acceptance intact. T11 and existing T09 document/model reviews remain separate.

## Journey and state

Protected-route login links remember a validated internal destination. Guest Save/Message centre links remember that public centre with a Parent-only return intent; login never saves a lesson, creates a conversation or sends a message. Generic login retains the existing role landing pages without a requested destination.

An auth-navigation context owns one pending destination through login/profile completion. Store only a validated internal path, expected role when applicable, creation time and bound account identity in tab-scoped session storage to survive same-tab reload/confirmation. No tokens, passwords, child data, drafts or mutation bodies enter this state. Expire after 30 minutes; explicit logout, abandoning continuation and another authenticated identity clear it. Storage failures fall back to memory.

Allow only known application paths; reject external/protocol-relative URLs, encoded separators, unknown routes and auth/invitation loops. Query/hash payloads are rejected except the existing workspace centre UUID parameter, validated explicitly. Return paths are router-relative, without /app. Intent is not authority: wait for account resolution; require current ACTIVE status and the allowed role. Explain invalid/denied destinations with safe browsing. Private targets load under existing server ownership/approval checks. Never replay a mutation.

Only Preferences/Results need child context. Preserve Results intent through explicit child selection/creation and preference save; offer Continue after setup. Preference loading/errors remain recoverable; never save automatically. Shortlist/comparison/Messages gain no child/preferences prerequisite; missing comparison selection follows existing recovery. Route arrival consumes intent except during its prerequisite journey; leaving abandons it.

Explicit logout performs existing server revocation and SDK/tab/private-state cleanup, then replaces the route with public Browse even if revocation/provider signout failed. Preserve error guidance and never claim failed server revocation succeeded. Passive expiry leaves the requested screen for sign-in guidance.

## UI and verification

Use existing Hallmark component styling, typography, notices and buttons. Explain continuation/setup, denied targets and cancellation with keyboard/narrow-screen access. Public discovery state and private-provider identity cleanup remain intact.

Verify redirect attacks, refresh/onboarding continuation, Parent/centre/admin role outcomes, Results prerequisites, centre return without mutation, logout failure and account switches. Existing invitation/token-refresh checks remain regression coverage. Synthetic/automated checks do not establish live Supabase confirmation/email or human acceptance.

## Local verification — 25 October 2026

Implemented within the approved scope. All 322 frontend tests pass, together with backend/frontend TypeScript checks and the frontend production build. No backend suite or native database checks were rerun: backend/schema are unchanged. Tests cover malicious/expired destinations, refresh/profile recovery, role/status denial, identity switches, storage failure, required setup and unsaved preferences, no mutation replay, SDK sign-out errors and private-provider remounts.

Synthetic browser checks use `dev-preview/auth-navigation.html`: Parent Shortlist return without child setup; Results through explicit child creation, preferences save and Continue; Centre denial of a Parent destination; failed logout to public Browse with retained guidance. Denial/recovery layouts have no horizontal overflow at 320, 375, 414 and 768 pixels. The final clean browser run has no console errors. These are fake-account/application-API fixtures; public map tiles may load. They do not establish live Supabase/email, human-account or performance acceptance.

`AuthNavigationProvider` sits above keyed private providers so logout progress/errors survive their cleanup remounts. `AuthContext` reports SDK-returned errors while clearing local identity/storage. Intent contains only minimal navigation metadata; same-tab recovery is supported. A confirmation opened in another tab has no shared return intent and uses the normal role landing. Existing invitation acceptance remains separate.

UC-02 and Initial Dialog Map Word/PDF wording is reconciled within revision 3.12. SRS 2.6 already states the required behaviour and needs no change. Existing diagram relationships/layouts need no graph edits. Human UI/account, Word/PDF and model reviews remain **OPEN**, alongside D01–D03/V01–V04. No schema/migration/database/provider-account/billing/production action. T11 and ratings alternatives are not implemented.
