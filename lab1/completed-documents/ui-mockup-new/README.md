# TuitionFinder SG — revised low-fidelity mockups

Thirteen 1440×900 SVG wireframes and a local gallery for the Lab 1 baseline. See the [Lab 2 gallery](../../../lab2/completed-documents/ui-mockups/index.html) for the latest interaction variants.

## Traceability

| Screen | Purpose | Use cases | SRS requirements |
| --- | --- | --- | --- |
| [screen-01-map-browse.svg](screen-01-map-browse.svg) | Find tuition centres | UC-03 | 2.4; 3.1–3.12 |
| [screen-02-centre-details.svg](screen-02-centre-details.svg) | BrightMinds Learning Hub | UC-04; UC-08; UC-12; UC-13 | 4.1–4.10; 8.1; 17.1, 17.9; 18.1 |
| [screen-03-register-login.svg](screen-03-register-login.svg) | Account access | UC-01; UC-02; UC-10 | 1.1–1.4; 2.1–2.9; 15.1 |
| [screen-04-child-profile.svg](screen-04-child-profile.svg) | Child profiles | UC-05 | 5.1–5.8 |
| [screen-05-search-preferences.svg](screen-05-search-preferences.svg) | Search preferences | UC-06; UC-14 | 6.1–6.12; 18.2; 19.1–19.7 |
| [screen-06-match-results.svg](screen-06-match-results.svg) | Matching results | UC-07; UC-07a; UC-07b; UC-14 | 7.1–7.17; 19.1–19.8 |
| [screen-07-shortlist.svg](screen-07-shortlist.svg) | Your shortlist | UC-08; UC-09 | 8.1–8.9; 9.1, 9.6, 9.7 |
| [screen-08-compare.svg](screen-08-compare.svg) | Compare centres and transport | UC-09; UC-13 | 9.1–9.7; 18.1–18.8 |
| [screen-09-centre-registration.svg](screen-09-centre-registration.svg) | Register your tuition centre | UC-10 | 15.1–15.8 |
| [screen-10-centre-dashboard.svg](screen-10-centre-dashboard.svg) | Your centre profile | UC-11; UC-10 | 16.1–16.9; 15.5, 15.6 |
| [screen-11-messages.svg](screen-11-messages.svg) | Messages | UC-12 | 17.1–17.9 |
| [screen-12-admin-accounts.svg](screen-12-admin-accounts.svg) | Manage accounts | UC-15 | 20.1–20.10 |
| [screen-13-admin-registration-review.svg](screen-13-admin-registration-review.svg) | Review centre registrations | UC-16 | 21.1–21.8 |

## Interaction and access decisions

- Guests receive transient search filters and public information; Parent actions link to account access.
- Centre registration starts pending. Badges and messaging require administrator approval and an active managing account.
- Parent comparison requires two to four shortlisted centres. Mode comparison uses the same origin and relevant lesson per centre; the saved primary mode determines matching.
- Ranking shows ordered priorities and does not change verdicts. Missing values and unsupported modes are explicitly unavailable.
- Registration decisions require a reason; administrator removal and role changes require confirmation. Participants alone can read messages.
- Shared navigation, visible selected-child context, field labels, inline validation, text-plus-icon statuses and recoverable provider failures preserve the existing HCI intent.

The mockups are static design artifacts, not an implemented application. Open [index.html](index.html) to inspect the complete set.
