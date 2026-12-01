# ThreatNexus Release Readiness

## Decision

**Not ready for production deployment.** The local URL-scan path has been exercised end to end, but there is no selected hosting provider or production deployment, and several operational and product prerequisites remain open.

## Verified local evidence

| Check                                                    | Result                                                                                                                                    |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| API liveness/readiness                                   | HTTP 200; readiness reported PostgreSQL and Redis healthy                                                                                 |
| Worker startup                                           | Ready on the `threatnexus-events` queue                                                                                                   |
| Prisma schema and configured migrations                  | Validation passed; five migrations reported up to date                                                                                    |
| Workspace checks                                         | 283 tests passed; build, lint, typecheck and formatting checks passed                                                                     |
| Web home HTTP probe                                      | HTTP 200; response contains the ThreatNexus page                                                                                          |
| Local scan pipeline                                      | One HTTP-level run completed through API submission, PostgreSQL outbox, BullMQ, worker, inbox, persisted finding and API detail retrieval |
| Safe external test target                                | `https://example.com/` returned HTTP 200 and the scan completed with one finding                                                          |
| Temporary test data                                      | Records and exact queue jobs from the successful run and failed diagnostic attempt were removed                                           |
| Browser E2E                                              | Not verified                                                                                                                              |
| Fresh database, production deployment and backup/restore | Not verified                                                                                                                              |

The `example.com` check is an external HTTP-level test, not a browser test or a deterministic guarantee about future responses. One finding is evidence that the implemented static rules ran; it is not a claim that the domain is malicious or safe.

## Implemented scope

- React/Vite web application, Express API and background worker.
- Login, email verification and logout endpoints.
- Authenticated URL scan submission, history and detail routes.
- Transactional outbox, BullMQ delivery, idempotent inbox processing and dead-letter persistence.
- SSRF-conscious HTTP(S) fetching, static observation extraction, deterministic rules, finding persistence and risk assessment.

This is a URL-analysis slice, not the complete product roadmap. AI analysis, external threat-intelligence providers, image/message analysis, analyst case workflows and production operations are not established by this release.

## Release blockers and security considerations

- **Deployment target:** no hosting provider, production account, deployment authorization or production URL has been selected. Do not deploy until the user chooses the target and authorizes it.
- **Packaging and routing:** there are no application Dockerfiles or reverse-proxy configuration. The repository has no CI/CD workflow. The Compose file runs local PostgreSQL, Redis and RustFS only; it uses Windows-specific `D:/ThreatNexusData/...` bind mounts and requires local configuration.
- **Account onboarding:** registration is an internal module, not a public HTTP route. The account-creation module requires an email-delivery adapter, and no production email provider is wired. A demo login requires an existing verified account.
- **Object storage:** S3-compatible settings are required by shared configuration, but no application storage client or feature is wired into the current scan path. Decide whether storage is in scope before making these settings a deployment gate.
- **Proxy and rate limiting:** login throttling is in-memory and per API process/IP. It is not a shared production limiter; trusted-proxy and client-IP behavior must be explicitly configured for the chosen edge.
- **Session storage:** the frontend stores the bearer token in `sessionStorage`. Same-origin JavaScript can read it; this does not mitigate XSS.
- **Operations:** fresh-database migration, production migration rollout, monitoring/alerting, backup/restore and disaster recovery have not been tested.
- **Browser verification:** the available runtime plan checks the web home route over HTTP; no recorded browser flow verifies login, scan submission or rendered findings.

## Safe local demo

1. Review `.env.example` and configure local-only application, PostgreSQL, Redis and RustFS values. Never copy production secrets into a local environment.
2. Confirm Compose bind-mount paths and preserve existing data. Start only the local infrastructure services when appropriate:

   ```powershell
   docker compose -f infrastructure/docker/compose.yaml up -d postgres redis rustfs
   ```

3. On a new local database, apply the checked-in migrations:

   ```powershell
   pnpm --filter @threatnexus/database prisma:migrate:deploy
   ```

4. Start the web, API and worker processes:

   ```powershell
   pnpm run dev
   ```

5. Use an already verified account. Public registration is not available through the API or UI.
6. Submit `https://example.com/`, then poll the scan detail until it reaches `COMPLETED` or `FAILED`. Present the observations and findings as static analysis, not a safety guarantee.

## Deployment prerequisites

Before any production release:

1. Select the hosting provider, region, account/authorization, public domains and service topology.
2. Decide whether S3-compatible storage is required for this release; either wire a real client or remove the unused mandatory configuration.
3. Build and scan API, worker and web deployment artifacts; define ingress/TLS, egress restrictions, proxy trust, health checks and process restart policies.
4. Add CI/CD with tests, build, migration review, secret handling and a controlled rollback path.
5. Provision isolated production PostgreSQL, Redis and object storage; document retention, backups, restore drills and operator access.
6. Wire account onboarding and email delivery, and choose a shared rate limiter appropriate to the deployment.
7. Record browser E2E evidence for login, scan submission, status updates and rendered findings; run deployment smoke tests against the selected environment.

Do not treat the local integration run as deployment or browser-E2E sign-off.
