**I agree with your changes overall.** They suit an entry-level team and your Singapore-focused application.

| Change from Lab 2 | Assessment |
|---|---|
| **Dropped Docker** | **Agree.** Direct deployment to managed hosting reduces setup work. The trade-off is less consistency between development and deployment environments; pin Node.js and dependency versions. |
| **Google Maps/Routes → Leaflet + OneMap** | **Agree.** This fits your Singapore map, address-search and travel-time requirements. However, it does not replace Google Places’ centre ratings, reviews and business details—you need another source or omit those fields. |
| **“Evaluate Supabase Auth” → Supabase email/password** | **Agree.** You have made the authentication choice concrete. Supabase should handle password storage, verification and recovery; your backend still enforces roles and ownership. My earlier suggestion of Google sign-in was optional. |
| **Prisma migrations + `pg` queries** | **Agree.** This matches your repository and database-interface design and gives explicit SQL control. Use parameterized queries and handle query-result types carefully. |
| **TypeScript and core stack unchanged** | **Agree.** React, Vite, Express and PostgreSQL remain appropriate; keeping TypeScript across frontend and backend reduces language switching. |

These are reasonable simplifications and refinements of the Lab 2 recommendation. **Update your documentation to reflect the implemented choices.**