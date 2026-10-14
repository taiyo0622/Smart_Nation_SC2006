# OneMap automatic token renewal

Set `ONE_MAP_ACC_EMAIL` and `ONE_MAP_ACC_PASSWORD` in the encrypted backend environment (`.env` for development, `.env.production` for production). These are the registered OneMap API account credentials, not Supabase credentials. Restart the backend after editing its environment. No frontend settings or database migrations are needed.

`Application` injects the credentials into `OneMapGateway`; its server-only `OneMapTokenProvider` logs in on demand via `POST https://www.onemap.gov.sg/api/auth/post/getToken`. Account mode takes priority over the old `MAP_API_TOKEN`/`ONEMAP_TOKEN`, so an expired legacy token need not be replaced. Both account fields must be set; partial configuration fails closed. Without either account field, legacy manual-token mode remains supported.

## Lifecycle and safety

- OneMap issues tokens valid for three days. The provider caches the token and returned expiry in memory, obtaining a new token on the next upstream request within five minutes of expiry. There is no background timer and no refresh-token grant.
- Concurrent requests share one authentication job. A delayed rejection of an old token reuses an already renewed token.
- HTTP 401/403 and recognized HTTP-200 JSON authentication errors trigger renewal and exactly one retry. Ordinary provider outages do not cause repeated logins. A failed login has a ten-second cooldown before another attempt.
- Public address/region/geometry caches remain independent. A valid cached public response needs no login. Restarting discards both tokens and public caches; the next upstream request obtains a token again.
- Credentials go only in the fixed HTTPS login endpoint's POST body; tokens go only in subsequent Authorization headers. Redirects are rejected and calls have eight-second timeouts. Tokens are never written back to environment files or returned to React. Raw provider errors and credentials are not logged or exposed in API errors.
- Each backend process has its own token cache. This is designed for the current single-process deployment.

## Verification

`test/onemap-refresh.test.ts` uses injected transport and clocks to verify expiry renewal, concurrent sharing, delayed rejection, HTTP/JSON rejection, one-retry bounds, safe errors, cooldown/recovery and legacy fallback. The live `/api/maps/boundaries` check exercises login and boundary loading together without database access.

Sources: [OneMap authentication](https://www.onemap.gov.sg/apidocs/authentication), [token management](https://www.onemap.gov.sg/apidocs/docs/tokenmanagement), [HTTP-200 authentication errors](https://www.onemap.gov.sg/apidocs/docs/verifyingsearchapitoken).
