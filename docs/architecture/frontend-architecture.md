# ThreatNexus Frontend Architecture

| Metadata                                                        | Value                                |
| --------------------------------------------------------------- | ------------------------------------ |
| Document ID                                                     | `TN-ARCH-FRONTEND`                   |
| Project                                                         | ThreatNexus                          |
| Brand descriptor                                                | DIGITAL INTELLIGENCE                 |
| Release                                                         | 1                                    |
| Specification version                                           | 1.0                                  |
| Status                                                          | Proposed baseline for implementation |
| **Parent document:** `docs/architecture/system-architecture.md` |

---

## 1. Purpose

This document defines the frontend architecture, application structure, routing strategy, portal boundaries, state management, API integration, design system, accessibility, security and testing requirements for ThreatNexus.

The objective is to establish a maintainable, secure and consistent frontend architecture for the three primary portals:

1. Individual User Portal.
2. Security Analyst Portal.
3. Administrator Portal.

All three portals are implemented within one React application with shared infrastructure and reusable components.

This document translates the approved system architecture and frontend module decisions into implementation guidance. It does not authorize changes to the approved technology stack, product scope or release boundaries.

## 2. Frontend Technology Baseline

### 2.1 Approved technology stack

| Concern                           | Technology                       |
| --------------------------------- | -------------------------------- |
| UI framework                      | React                            |
| Build tool and development server | Vite                             |
| Language                          | JavaScript with JSX              |
| Styling                           | Tailwind CSS                     |
| Component primitives              | shadcn/ui and Radix UI           |
| Animation                         | Framer Motion                    |
| Routing                           | React Router                     |
| HTTP client                       | Axios                            |
| Server-state management           | TanStack Query                   |
| Forms                             | React Hook Form                  |
| Schema validation                 | Zod                              |
| Charts and analytics              | Recharts                         |
| Investigation graphs              | Cytoscape.js                     |
| Icons                             | Lucide                           |
| API contracts                     | Shared contracts package         |
| Testing                           | Vitest and React Testing Library |
| Browser automation                | Playwright                       |

Exact dependency versions are maintained in workspace manifests and lockfiles.

### 2.2 Architectural style

The frontend follows a single-application, feature-oriented architecture.

It consists of:

- Three dedicated portal route groups.
- Three dedicated portal layouts.
- Shared application infrastructure.
- Shared design-system components.
- Feature-owned pages, components and hooks.
- Centralized API integration and authentication handling.

The frontend must avoid unnecessary duplication between portals while preserving their distinct navigation, information architecture and workflows.

### 2.3 Application location

The frontend application is located at:

`apps/web`

Shared packages are consumed through the approved pnpm workspace.

The frontend must not independently duplicate API contracts, validation rules or backend business logic.

## 3. Application Architecture

### 3.1 Three portal model

ThreatNexus has exactly three primary portals.

| Portal           | Route prefix | Primary audience           |
| ---------------- | ------------ | -------------------------- |
| Individual User  | `/app`       | Individual users           |
| Security Analyst | `/analyst`   | Approved security analysts |
| Administrator    | `/admin`     | Authorized administrators  |

Each portal has a dedicated layout and navigation system.

All portals share common application infrastructure, including authentication integration, API clients, design tokens, reusable components, error handling and supported theme preferences.

### 3.2 Portal isolation

Portal isolation is implemented through:

- Dedicated route groups.
- Dedicated layouts.
- Permission-aware navigation.
- Role-aware user interface behavior.
- Shared authentication infrastructure.
- Explicit portal entry and exit behavior.

A user must not gain access to a portal by manually entering its URL.

The frontend checks the authenticated user's available portal permissions before rendering protected routes. The backend independently validates every protected API operation.

Portal visibility does not grant permission to access underlying resources.

### 3.3 Shared versus portal-specific functionality

Shared functionality includes:

- Authentication pages.
- Account settings.
- Profile and security settings.
- Theme preferences.
- Notification presentation.
- Common feedback and error states.
- Reusable data-display components.
- Shared form and dialog primitives.

Portal-specific functionality includes:

- Individual scan submission and personal scan history.
- Analyst case management and investigation workflows.
- Administrative user, provider, policy and governance management.

A shared component must not embed portal-specific authorization assumptions.

## 4. Recommended Frontend Directory Structure

The following is the proposed logical structure for `apps/web`.

```text
apps/web/
├── package.json
├── index.html
└── src/
    ├── main.jsx
    ├── app/
    │   ├── App.jsx
    │   ├── router.jsx
    │   ├── providers/
    │   ├── guards/
    │   └── configuration/
    ├── assets/
    ├── components/
    │   ├── ui/
    │   ├── shared/
    │   ├── feedback/
    │   └── data-display/
    ├── layouts/
    │   ├── public/
    │   ├── individual/
    │   ├── analyst/
    │   └── admin/
    ├── features/
    │   ├── authentication/
    │   ├── profile/
    │   ├── scans/
    │   ├── dashboard/
    │   ├── history/
    │   ├── investigations/
    │   ├── cases/
    │   ├── evidence/
    │   ├── reports/
    │   ├── notifications/
    │   ├── administration/
    │   └── settings/
    ├── pages/
    │   ├── public/
    │   ├── individual/
    │   ├── analyst/
    │   └── admin/
    ├── hooks/
    ├── services/
    │   ├── api/
    │   └── realtime/
    ├── lib/
    ├── styles/
    └── tests/
```

This structure is a target organization, not a requirement to create empty directories immediately.

### 4.1 Feature ownership

Each feature owns its relevant:

- Components.
- Hooks.
- API functions.
- Query keys.
- Form schemas.
- Feature-specific utilities.
- Tests.

Common components belong in shared directories only when they are genuinely reusable.

Avoid creating generic abstractions for components that are used once and have no meaningful reuse requirement.

### 4.2 Import boundaries

Feature modules must not become tightly coupled through arbitrary imports of internal implementation details.

Shared components and application infrastructure may be imported by features.

A feature may expose a small public interface for reuse by another feature when necessary.

Circular imports are prohibited.

## 5. Application Bootstrap and Providers

### 5.1 Bootstrap

The application entry point initializes React and mounts the root application.

The bootstrap sequence must establish the required application providers before protected pages render.

### 5.2 Application providers

The application may use the following provider hierarchy:

1. Theme provider.
2. Query client provider.
3. Authentication/session provider.
4. Application configuration provider.
5. Notification or toast provider.
6. Router provider.

Provider ordering must reflect actual dependencies. The application must not introduce providers that duplicate existing state-management responsibilities.

### 5.3 Global error boundaries

The application must provide appropriate error boundaries.

A rendering failure in one page or feature should not unnecessarily crash the entire application.

Error boundaries must provide:

- A safe fallback interface.
- A recovery or navigation option where possible.
- A correlation identifier when available.
- Error reporting through the approved monitoring integration.

Sensitive data must not appear in error messages.

## 6. Routing Architecture

### 6.1 Route groups

React Router organizes the application into public routes and three protected portal groups.

Conceptual route structure:

```text
/
├── public
│   ├── /login
│   ├── /register
│   ├── /verify-email
│   ├── /forgot-password
│   └── /reset-password
│
├── /app
│   ├── /dashboard
│   ├── /scan
│   ├── /history
│   ├── /reports
│   ├── /notifications
│   └── /settings
│
├── /analyst
│   ├── /dashboard
│   ├── /cases
│   ├── /cases/:caseId
│   ├── /investigations
│   ├── /evidence
│   ├── /reports
│   └── /settings
│
└── /admin
    ├── /dashboard
    ├── /users
    ├── /analysts
    ├── /providers
    ├── /policies
    ├── /audit
    ├── /operations
    └── /settings
```

This is a conceptual route map. Exact pages and routes must follow approved product modules and implementation backlog tasks.

### 6.2 Route protection

Protected route groups must use centralized authentication and authorization-aware route guards.

A guard may consider:

- Whether a valid authenticated session exists.
- Whether the account is active.
- Whether the required portal is available.
- Whether the user has the required frontend permission.
- Whether the requested feature is enabled.

The guard improves navigation and user experience. It does not establish the final authorization decision.

The backend must independently authorize the requested operation and resource.

### 6.3 Authentication states

The frontend must handle:

- Loading session state.
- Unauthenticated state.
- Authenticated state.
- Expired session.
- Revoked session.
- Suspended account.
- Pending email verification.
- Pending analyst approval.
- Insufficient permissions.

The application must not briefly render protected content while authentication state is unresolved.

### 6.4 Navigation behavior

Navigation must:

- Reflect available portal permissions.
- Highlight the active route.
- Preserve meaningful browser history.
- Support direct navigation and page refresh.
- Provide useful breadcrumbs for nested workflows.
- Avoid exposing restricted links.
- Handle unknown and unauthorized routes distinctly.

A `404` page indicates an unknown route. A `403` page indicates a known resource or operation for which access is denied.

## 7. Portal Layout Architecture

### 7.1 Dedicated layouts

The application uses three dedicated portal layouts:

- `IndividualLayout`
- `AnalystLayout`
- `AdminLayout`

Each layout owns its navigation structure, portal context, sidebar behavior and primary content shell.

Shared layout primitives may be reused, but the portals must retain their distinct information architecture.

### 7.2 Desktop navigation

Desktop layouts use a collapsible sidebar.

Requirements:

- Clearly grouped navigation sections.
- Expandable or collapsible sidebar.
- Active route indication.
- Permission-aware links.
- Accessible labels and tooltips.
- Persistent navigation context during page transitions where appropriate.
- Consistent content alignment.
- Responsive behavior at smaller viewport widths.

Sidebar state is a presentation preference. It must not be used to store authorization state.

### 7.3 Mobile navigation

On smaller screens, the sidebar becomes a navigation drawer.

The drawer must:

- Open and close predictably.
- Support keyboard navigation.
- Manage focus correctly.
- Close after successful navigation where appropriate.
- Avoid obscuring critical actions.
- Respect mobile viewport dimensions.

### 7.4 Header and page shell

Each portal layout should provide a consistent page shell containing the appropriate combination of:

- Portal identity.
- Sidebar toggle.
- Breadcrumbs or page context.
- Search or contextual actions where needed.
- Notification access.
- User/account menu.
- Theme controls.
- Main content region.

Portal-specific controls must remain within their owning layout or feature.

## 8. Design System and Visual Language

### 8.1 Brand identity

ThreatNexus uses the Obsidian & Champagne visual identity.

Brand descriptor: **DIGITAL INTELLIGENCE**

Tagline: **Clarity in a world of digital threats.**

Core product philosophy: **Trust is built on evidence.**

The interface should communicate:

- Professionalism.
- Evidence-based analysis.
- Clarity.
- Security.
- Reliability.
- Controlled use of visual emphasis.

The application must not rely on exaggerated threat animations, alarm-style visual effects or decorative risk indicators that reduce analytical clarity.

### 8.2 Core color tokens

The approved brand palette includes:

| Token      | Color     |
| ---------- | --------- |
| Obsidian   | `#171A18` |
| Charcoal   | `#252923` |
| Champagne  | `#C6A66B` |
| Warm Ivory | `#F4F0E8` |
| Forest     | `#52745D` |
| Sage       | `#A7B5A0` |
| Stone      | `#A7A49B` |
| Graphite   | `#424640` |

These values are the brand foundation. Components must consume semantic design tokens rather than repeatedly hardcoding raw colors.

### 8.3 Theme support

The application supports:

- Light theme.
- Dark theme.
- System-preferred theme.

Theme selection must use semantic tokens for:

- Backgrounds.
- Surfaces.
- Text.
- Borders.
- Interactive states.
- Focus indicators.
- Status indicators.
- Charts and visualizations.

Theme preference may be stored as a user interface preference. It must not be treated as sensitive authorization data.

### 8.4 Component system

shadcn/ui and Radix UI provide accessible component foundations.

ThreatNexus owns the final visual styling, variants, spacing, interaction patterns and component composition.

Common components should include, where required:

- Buttons.
- Inputs.
- Selects.
- Dialogs.
- Dropdown menus.
- Tabs.
- Tooltips.
- Popovers.
- Tables.
- Cards.
- Badges.
- Toasts.
- Alerts.
- Skeletons.
- Pagination.
- Command/search interfaces.

Do not create a second component library alongside the approved design system.

### 8.5 Semantic status colors

Status and risk indicators must use consistent semantic meanings.

Risk and verification must not be represented as the same concept.

The interface must distinguish:

- Risk level.
- Confidence.
- Evidence strength.
- Verification status.
- Processing status.

Color must not be the only way to communicate a status. Include text labels or other accessible indicators.

Risk colors and thresholds must follow approved backend assessment results. The frontend must not invent risk scores or independently calculate verdicts.

## 9. State Management Architecture

### 9.1 State categories

Frontend state is divided into three categories:

**Server state**

Use TanStack Query for data owned by the backend, including:

- Authenticated account information.
- Scan records and statuses.
- Case information.
- Evidence metadata.
- Reports.
- Notifications.
- Administrative data.
- Provider and policy configuration.

**Local interface state**

Use React state or context for short-lived interface behavior, including:

- Sidebar state.
- Dialog visibility.
- Active tabs.
- Temporary selections.
- Local filters.
- Expandable panels.
- Theme presentation state.

**Form state**

Use React Hook Form with Zod validation for form values, field errors and submission state.

Do not duplicate server state in global React context without a concrete requirement.

### 9.2 TanStack Query

TanStack Query is the standard server-state layer.

It must provide:

- Query caching.
- Request deduplication.
- Controlled refetching.
- Mutation lifecycle handling.
- Cache invalidation.
- Pagination support.
- Loading and error states.
- Appropriate retry policies.

Query keys must be consistent and scoped by the relevant resource and parameters.

Sensitive cached data must be cleared or invalidated on logout, account changes and session revocation.

### 9.3 Cache correctness

The frontend must not assume that a successful mutation automatically updates every cached resource correctly.

Mutation handlers must explicitly update or invalidate relevant queries.

Cache invalidation must consider:

- Current user.
- Resource ownership.
- Portal scope.
- Pagination.
- Filters.
- Resource visibility.
- Permission changes.

### 9.4 Persistent browser storage

Do not store access tokens, refresh tokens, passwords or session secrets in local storage or session storage.

The approved authentication mechanism uses secure HTTP-only cookies managed by the backend.

Only non-sensitive presentation preferences may be persisted in browser storage where appropriate.

## 10. API Integration Architecture

### 10.1 Centralized API client

All backend HTTP requests must use a centralized Axios configuration.

The API layer is responsible for:

- Base URL configuration.
- Request defaults.
- Credential handling.
- Request correlation metadata.
- Response normalization.
- Error normalization.
- Authentication-expiry handling.
- Consistent timeout configuration.

Features must not create unrelated Axios clients for ordinary API access.

### 10.2 API service organization

Feature API functions should be organized by capability.

Examples:

- Authentication API.
- Scan API.
- Case API.
- Evidence API.
- Reporting API.
- Notification API.
- Administration API.

Components should not directly construct arbitrary HTTP requests.

The preferred flow is:

`Page → Feature Hook → Feature API Function → Shared Axios Client → Backend API`

### 10.3 Authentication expiry

The frontend must handle expired sessions consistently.

If refresh rotation is supported by the backend:

- The API integration must coordinate refresh attempts.
- Concurrent failed requests must not cause uncontrolled refresh storms.
- Refresh failure must clear protected client state.
- The user must be redirected to the appropriate authentication flow.
- The frontend must not enter an infinite retry loop.

The backend remains responsible for refresh-token validation, rotation, revocation and session security.

### 10.4 Error handling

The API layer must normalize backend errors into predictable frontend error states.

The UI must distinguish:

- Validation failures.
- Authentication failures.
- Authorization failures.
- Missing resources.
- Conflict or invalid-state responses.
- Rate limiting.
- Network failures.
- Provider or service unavailability.
- Unexpected server failures.

Display safe, useful messages. Do not expose stack traces, internal infrastructure details or provider credentials.

## 11. Forms and User Input

### 11.1 Form architecture

React Hook Form manages form state and submission lifecycle.

Zod schemas define frontend validation.

Shared backend contracts and validation rules should be reused where practical, but frontend validation never replaces backend validation.

### 11.2 Form requirements

Forms must support:

- Clear labels.
- Required-field indication.
- Inline validation messages.
- Accessible error association.
- Disabled submission while appropriate.
- Loading feedback.
- Duplicate-submission prevention.
- Server-side validation errors.
- Safe recovery after submission failures.

### 11.3 Sensitive forms

Authentication, account security, consent and administrative forms require particular care.

The frontend must not log sensitive field values or retain passwords and tokens in persistent browser storage.

Consent must be explicit, understandable and tied to the relevant action. It must not be implied by a hidden default or unrelated checkbox.

## 12. Data Visualization and Investigation Interfaces

### 12.1 Recharts

Recharts is used for appropriate analytical charts, including:

- Scan trends.
- Risk distributions.
- Processing statistics.
- Case activity.
- Operational summaries.
- Administrative analytics.

Charts must display data returned by authorized backend endpoints.

The frontend must not fabricate analytics or reinterpret backend risk assessments.

### 12.2 Cytoscape.js

Cytoscape.js is reserved for supported relationship and investigation graph experiences.

Potential Release 1 usage must remain within approved product scope.

Graph data must come from authorized backend responses and preserve relevant entity and relationship provenance.

The frontend must support:

- Clear node and edge labels.
- Useful zoom and pan controls.
- Selection and contextual details.
- Loading and empty states.
- Accessible alternative representations where practical.

A graph visualization must not imply a relationship or attribution that the backend has not established.

### 12.3 Data tables

Tables used for scans, cases, evidence and administration must support appropriate combinations of:

- Sorting.
- Filtering.
- Pagination.
- Search.
- Row actions.
- Empty states.
- Loading states.
- Error recovery.

Large datasets must use server-side pagination and filtering where appropriate.

### 12.4 Risk and evidence presentation

Risk score, confidence, evidence strength and verification status must be presented as separate fields.

The frontend must preserve the distinction between:

- Observed evidence.
- Provider-reported observations.
- AI-generated interpretation.
- System-generated classification.
- Human analyst conclusions.

The interface must not convert an unverified observation into a confirmed fact.

## 13. Asynchronous and Real-Time User Experiences

### 13.1 Scan progress

Scan submission is asynchronous.

After successful acceptance, the frontend displays the scan resource identifier and processing state.

The interface must support:

- Queued state.
- Processing state.
- Completed state.
- Partial-result state.
- Failed state.
- Eligible retry state.

The UI must not imply that acceptance means analysis has completed.

### 13.2 Initial polling behavior

Polling is the initial scan-status fallback.

Polling intervals must be controlled and must not generate excessive requests.

Polling should stop when the resource reaches a terminal state or the user leaves the relevant workflow, subject to the required background refresh behavior.

### 13.3 Socket.IO integration

Socket.IO may deliver real-time scan updates and in-app notifications when supported.

Real-time messages are not the authoritative source of business state.

The frontend must reconcile incoming events with backend state and use REST queries to recover after disconnection or reconnection.

The interface must not rely on receiving every socket event to maintain correctness.

## 14. File Upload and Evidence Interfaces

The frontend must provide controlled upload experiences for supported scan inputs and evidence-related workflows.

Requirements include:

- File-type guidance.
- File-size guidance.
- Client-side preflight checks.
- Upload progress where supported.
- Clear upload failure feedback.
- Retry behavior where permitted.
- Safe preview handling.
- Accessible file selection.

Client-side file checks improve usability but are not security controls.

The backend remains responsible for signature validation, malware scanning, quarantine, storage authorization and file access policy.

Private evidence must never be made public through a frontend-generated permanent URL.

## 15. Loading, Empty, Error and Success States

Every data-driven feature must define its major interface states.

### 15.1 Loading

Use appropriate skeletons, progress indicators or contextual loading messages.

Avoid unnecessary full-page loading screens when only a small region is updating.

### 15.2 Empty

Empty states must explain why no records are displayed and provide a relevant next action where appropriate.

Do not confuse an empty dataset with a failed API request.

### 15.3 Error

Error states must explain the problem safely and provide a recovery action when one exists.

Do not automatically retry permanent authorization or validation failures.

### 15.4 Success

Successful operations must provide clear confirmation without overstating the result.

For example, a successfully submitted scan should be described as accepted or queued, not analyzed.

## 16. Accessibility and Responsive Design

### 16.1 Accessibility baseline

The frontend should target WCAG 2.2 Level AA alignment.

Required practices include:

- Semantic HTML.
- Keyboard-operable controls.
- Visible focus indicators.
- Correct accessible names.
- Form label and error associations.
- Sufficient color contrast.
- Accessible dialogs and menus.
- Screen-reader-friendly status updates.
- Reduced-motion support.
- Logical focus management.
- Non-color status communication.

Accessibility must be tested, not assumed from using a component library.

### 16.2 Responsive behavior

The application must support desktop, tablet and mobile viewport sizes.

Layouts must adapt without:

- Unusable horizontal overflow.
- Inaccessible navigation.
- Clipped critical actions.
- Overlapping dialogs.
- Unreadable data tables.

Complex analytical interfaces may use different mobile presentation patterns, but critical information and authorized actions must remain accessible.

### 16.3 Motion

Framer Motion may be used for meaningful transitions and interaction feedback.

Animations must be restrained and purposeful.

Respect the user's reduced-motion preference. Motion must not block interaction, hide important information or communicate security status by itself.

## 17. Frontend Security and Privacy

### 17.1 Security boundary

The frontend is an untrusted client environment.

It must never be considered an authorization boundary.

Backend services enforce account state, roles, permissions, ownership, consent and resource access.

### 17.2 Token and session safety

- Do not store authentication secrets in browser storage.
- Use the approved HTTP-only cookie mechanism.
- Do not expose refresh tokens to JavaScript.
- Apply the required CSRF strategy.
- Handle logout and session revocation by clearing sensitive client state.
- Do not include credentials in URLs or logs.

### 17.3 XSS and untrusted content

Treat scan submissions, messages, URLs, email content, OCR output, provider responses and AI-generated text as untrusted.

Requirements:

- Avoid unsafe HTML injection.
- Do not render untrusted HTML directly.
- Sanitize any content that must be rendered as HTML using an approved sanitization strategy.
- Use safe link handling.
- Avoid unsafe URL schemes.
- Do not execute user-provided scripts.
- Apply appropriate Content Security Policy through the deployment/security configuration.

### 17.4 Privacy

The frontend must respect privacy defaults and explicit consent requirements.

It must not unnecessarily expose:

- Private scan content.
- Email content.
- Uploaded evidence.
- Personal information.
- Internal case notes.
- Restricted administrative data.

Sensitive content must not be copied into analytics events or ordinary client telemetry.

## 18. Performance and Bundle Management

The frontend must remain responsive as the number of features grows.

Required practices include:

- Route-level lazy loading where useful.
- Feature-level code splitting where justified.
- Avoiding unnecessary dependencies.
- Optimizing large visualization bundles.
- Paginating large datasets.
- Avoiding unnecessary re-renders.
- Using stable query keys and appropriate caching.
- Optimizing images and static assets.
- Monitoring bundle size and runtime performance.

Large analytical components, including graph visualizations, should be loaded only where needed.

Performance optimizations must not compromise authorization, data correctness or accessibility.

## 19. Testing Architecture

### 19.1 Unit tests

Vitest and React Testing Library are used for:

- Component behavior.
- Hooks.
- Form validation.
- Navigation logic.
- Utility functions.
- UI state transitions.
- Error and loading states.

Tests should focus on observable behavior rather than fragile internal implementation details.

### 19.2 Integration tests

Integration tests verify interactions among:

- Components and feature hooks.
- TanStack Query and API functions.
- Authentication and protected route behavior.
- Form submission and validation.
- Portal layouts and permission-aware navigation.
- Real-time updates and server-state reconciliation.

Network requests should be controlled or mocked at appropriate boundaries.

### 19.3 End-to-end tests

Playwright verifies critical user journeys, including:

- Registration and authentication.
- Individual scan submission and result retrieval.
- Scan history and report access.
- Analyst case workflows.
- Evidence access restrictions.
- Administrative operations.
- Session expiry and logout.
- Unauthorized portal and resource access.

### 19.4 Quality gates

Frontend CI must enforce:

- ESLint.
- Prettier formatting checks.
- Type checking.
- Required unit and integration tests.
- Critical Playwright workflows.
- Build success.
- API contract compatibility where applicable.

Tests must verify behavior across all three portals and important permission boundaries.

## 20. Environment Configuration and Deployment

### 20.1 Frontend configuration

Environment-specific frontend configuration must be managed through Vite-compatible environment variables.

Only intentionally public configuration may use the `VITE_` prefix.

Never expose:

- Database credentials.
- Redis credentials.
- Provider API keys.
- Backend signing secrets.
- Private storage credentials.
- Administrative secrets.

### 20.2 API endpoint configuration

The API base URL must be environment-configurable.

Development, test, staging and production endpoints must remain distinct.

The application must not silently use an unintended production or development endpoint.

### 20.3 Production build

The production frontend must be built as a deployable static application.

Deployment configuration must support:

- Correct client-side route fallback.
- HTTPS.
- Security headers.
- Content Security Policy.
- Appropriate caching.
- Controlled asset delivery.
- Environment-specific API configuration.

The frontend must not rely on development-server behavior in production.

## 21. Explicitly Excluded from Release 1

The following are not required by this frontend architecture baseline:

- Separate React applications for each portal.
- Microfrontend architecture.
- Independent frontend deployments for every module.
- GraphQL.
- A second global state-management framework without demonstrated need.
- Persistent browser storage of authentication tokens.
- Frontend-only authorization.
- Browser execution of submitted URLs.
- Unverified AI-generated risk verdicts.
- Public access to private evidence.
- Unnecessary offline-first synchronization.
- Native mobile applications.

Any proposal to introduce these capabilities requires a documented justification and approval against the product roadmap.

## 22. Related Documents

- `docs/architecture/system-architecture.md`
- `docs/architecture/backend-architecture.md`
- `docs/architecture/README.md`
- `docs/modules/README.md`
- `docs/implementation/README.md`
- `docs/README.md`

The system architecture defines the overall platform boundaries. The backend architecture defines server-side responsibilities and security enforcement. Module specifications remain authoritative for feature-specific behavior.

## 23. Change Management

This document is a version-controlled architectural baseline.

Changes must:

1. Identify the requirement or implementation issue motivating the change.
2. Identify affected portals, features, routes, contracts and dependent documents.
3. Explain security, privacy, accessibility and performance implications.
4. Avoid contradicting locked architecture decisions without explicit review.
5. Be reviewed and committed as a coherent change.

Implementation details may evolve without changing this baseline, provided they remain consistent with approved requirements.

**End of document.**
