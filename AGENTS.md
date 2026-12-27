# Future Compatibility: Portico Server

Porphyra is being developed as a cloud-hosted application, but should remain architecturally compatible with a potential future project called **Portico Server**, part of the Acts 2:44 Technology ecosystem.

Portico is envisioned as a lightweight, self-hosted application hub that allows churches with unreliable internet connectivity to run Acts 2:44 applications on inexpensive local hardware, including older Windows or Linux computers. Applications would remain functional over the local network without internet access, support local writes, and synchronize with hosted services when connectivity returns.

Portico is **not currently in development**, and Porphyra must not implement speculative offline synchronization, local orchestration, or Portico-specific infrastructure.

When making architectural decisions, prefer:

- **Deployment independence:** Avoid unnecessary dependencies on cloud-provider-specific functionality.
- **Service boundaries:** Keep authentication, application logic, and persistence clearly separated.
- **Portable persistence:** Avoid coupling business logic directly to a particular database hosting provider.
- **Stable identifiers:** Use identifiers that could eventually support records created independently across multiple deployments.
- **Explicit state management:** Avoid relying on process-local state for durable application behavior.

These are architectural preferences, not requirements to build abstractions prematurely. Favor the simplest reliable implementation that meets Porphyra's current needs.

**The priority is shipping Porphyra.** Portico should be considered only when resources and project maturity justify dedicated development.

## Generated Application API Contracts

The generated API client layer is the contract between the backend and Porphyra's web and mobile applications. Application code must use generated operation types, transport methods, and metadata rather than manually implementing endpoint URLs, request payloads, response types, or sync-tag mappings.

- Change backend route declarations and schemas, then run the API generation script; never hand-edit generated artifacts.
- Keep application-specific presentation and orchestration code outside the generated layer, but do not recreate its HTTP contract in an app.
- When frontend and backend work is delegated in parallel, a frontend agent may receive an agreed endpoint shape that the backend agent has not yet implemented. It should use that agreed generated-client shape and may leave temporary type errors caused only by the missing generated artifacts.
- A supervising agent must run generation after both sides are complete, resolve resulting integration errors, and run the relevant checks. Do not make a frontend agent replace the generated contract with temporary hand-written types or routes merely to silence those interim errors.

## Ephemeral Registry Review Rule

A class named `*Registry` represents high-volume, process-local ephemeral state, such as WebSocket connections, subscriptions, presence, or cache invalidation registrations.

- Keep registry interfaces narrow and implementation details private.
- Do not expose mutable internal collections to Python callers.
- Prefer explicit lifecycle and mutation methods over direct state access.
- Keep Python ownership limited to orchestration and application integration.
- When performance, memory use, or concurrency warrants it, implement the registry's backing data structures in Rust through PyO3.
- Rust-backed registries must expose read-only getters and explicit mutation methods, avoiding unnecessary Rust/Python copies or conversions.
- Do not make durable business behavior depend on registry state.
- Treat registries as process-local unless an explicit cross-process mechanism is designed.
- During review, flag registry implementations that accumulate complex, high-volume mutable state in Python without a documented reason.

## Encapsulation and Private Members

Use the `_name` convention for every non-public implementation member in Python and TypeScript. Application code must access another object's public interface rather than its `_`-prefixed members.

- Configure Python linting to flag protected/private-member access (including Ruff's `SLF001` rule).
- Configure TypeScript linting to flag external access to `_`-prefixed members. Prefer native `#private` fields when they are compatible with the surrounding code; use `_name` where framework interoperability or an intentional test seam requires it.
- Tests must exercise public behavior rather than private members, except for narrowly scoped tests of the owning class.
- A private-member access requires a documented, narrow justification. Reviewers should flag undocumented access, including access added by agents.

## Time-Independent Tests

Tests must not start failing because real time passes. A test that hardcodes a calendar date (for example `datetime(2026, 12, 21, 15)`) while the code under test reads the real clock is a defect that is only waiting for that date to arrive. Such a test also tends to pass vacuously first: once the date is in the past, an assertion like "this user cannot see the draft" holds because the event ended, not because permissions work.

- When behavior depends on "now" (upcoming or ended events, in-flight windows, visibility and reminder windows, urgency, expiry, token lifetimes, "today" on a calendar), derive every date in the test from the current time. Use a small helper such as `_future(days=7, hour=15)`, a fixed hour of day, and offsets of several days so the value stays clear of midnight and DST edges.
- Or control the clock instead, and a fixed date is then deterministic and acceptable. In the API, never call `datetime.now()` in a route or helper: take `now: Now` (from `app.clock`) in route handlers and pass `now` to helpers as a required argument. Tests override the `get_now` dependency to set the instant. In the web UI, use fake timers with `setSystemTime` and fake only what the test needs (for example `vi.useFakeTimers({ toFake: ["Date"] })`).
- A fixed absolute date is also acceptable when it is pure input to code that never reads the clock, such as timezone conversion, DST resolution, recurrence expansion, or formatting. Say so in the test name or a short comment when it is not obvious.
- Assertions that something is absent (hidden, excluded, forbidden) must be made while the thing would otherwise be present. Confirm the positive case in the same test or a sibling test so the negative cannot pass by accident.
- Mock and seed data used by tests follows the same rule: generate dates relative to now, as the seed's cron-based scheduling does, rather than embedding fixed dates.
- Review should flag any new test that embeds a calendar date together with a code path that reads the real clock, including tests written by agents.

## Web Theme

The web application uses shadcn/ui as its styling and component primitive. The current canonical theme is https://tweakcn.com/r/themes/cmwed1t8g000004l84ogbafa3.

- Update the web theme through the TweakCN CLI rather than manually recreating its generated theme values.
- Keep the shared web theme in the canonical `globals.css` location so it provides the common styling base for the web application.
- Mobile applications share semantic design tokens where appropriate but do not consume web CSS directly.

## Web UI Architecture and Conventions

### Reactive State and Effects

Web UI code must be a pure projection of state delivered by the generated API
client, the sync client, router state, and explicit local user interaction.
Components must not build a second synchronization layer around those sources.

- Treat every proposed `useEffect` as a code smell. Its apparent necessity is
  likely evidence of duplicated state, an incorrect ownership boundary, or a
  misunderstanding of the API, sync, router, or component lifecycle.
- Do not use effects to copy props, API results, sync values, URL parameters, or
  derived values into component state. Read the source value directly or derive
  the required value during rendering.
- The API and sync clients own remote-data freshness, subscriptions,
  invalidation, and reconciliation. UI hooks consume their stateful values; UI
  components must not manually register sync tags, maintain WebSocket state, or
  mirror remote records in component-owned stores.
- Use TanStack Router state as the source of truth for navigable state. Perform
  navigation and invalidation explicitly in the user action that requires it,
  not in an effect reacting to copied state.
- Reset transient component state through component identity and lifecycle,
  such as conditional rendering or a meaningful `key`, rather than an effect.
- Derive computed values during rendering. Use `useMemo` only for meaningful
  computational or referential stability, never as a substitute for correct
  state ownership.
- Use event handlers for user-driven side effects. Use `useSyncExternalStore`
  when React must read an existing external store.
- A `useEffect` may be introduced only when synchronizing with an external
  system that cannot be owned by the API client, sync client, router, or another
  application service. The change must include a narrow written justification
  explaining the ownership boundary and why an effect-free design is not
  viable. Reviewers must treat an unjustified effect as an architectural defect,
  not a routine implementation detail.

### Styling and UI Primitives

- Tailwind CSS is the default web styling system. Use utility classes for layout,
  spacing, typography, colors, states, and responsive behavior whenever they
  express the needed behavior clearly.
- Use custom CSS only when Tailwind cannot express the needed behavior cleanly.
  Custom CSS should extend Tailwind rather than replace it, and should not grow
  into feature-wide styling systems.
- Use logical direction (start/end: `ms-`, `pe-`, `start-`, `text-start`,
  `border-s`, `rounded-e`, `marginInlineStart`, …) instead of physical
  direction (left/right) so layouts mirror in right-to-left locales. The
  `porphyra/logical-direction` lint rule enforces this. Physical direction
  needs a distinct, documented reason, given as
  `// eslint-disable-next-line porphyra/logical-direction -- <reason>`.
- shadcn/ui is the base component primitive for the web application. Add
  primitives through the shadcn CLI. `components.json` sets `"rtl": true`, so
  the CLI generates logical-direction classes.
- Use an existing shadcn primitive when it fits. When it does not, compose the
  required interface from shadcn primitives instead of building a hand-rolled
  replacement for an available primitive.

### Component and Page Boundaries

- Web UI components live in `frontend/app/web/src/components`.
- A component directory exports one primary component from `index.tsx`.
- Component prop types live in `types.ts`. Focused helpers and meaningful
  subcomponents may live alongside the primary component in that directory.
- Prefer one component per file. Extract distinct subcomponents rather than
  accumulating unrelated UI in one module.
- Pages and route-level feature entry points provide scaffolding only: load and
  marshal API data, coordinate route-level state, and pass typed props to UI
  components. They must not become the place where product UI is built.

### Readability

- Optimize for human readability rather than minimum line count.
- Use multiline JSX for nested or nontrivial markup. Do not compress UI trees,
  CSS, or control flow into dense one-line blocks.
- Use meaningful names for intermediate values and leave visual separation
  between conceptual sections of code.
- Format code consistently. Visual clarity matters more than brevity.

## Product Copy

Copy should leave people feeling invited, excited and encouraged. Welcome them to serve. Do not make them anxious about avoiding a catastrophe, and do not sound like corporate software.

- Frame a need as an opportunity to serve, not a problem to fix. Prefer "Easter is coming, let's build your team" to "3 roles unfilled".
- Urgent messages follow the same rule. Prefer "The 9:00 service needs a lead greeter. Can you step in?" to "URGENT: lead greeter missing".
- Stay clear and honest. Say what is needed, where and when, and never soften a child safety message until its meaning is unclear.
- This applies to all user-facing text, including buttons, empty states, errors, notifications and emails.

## Frontend Delivery Order

Build and validate new product workflows in the web application first. Implement the corresponding mobile experience only after the web workflow is established, so browser-based development and testing can validate the product behavior before platform-specific mobile adaptation.
