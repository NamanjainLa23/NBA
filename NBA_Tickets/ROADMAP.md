# NBA Tickets — Roadmap

This roadmap is staged to prove the hardest assumptions early: access to complete seat geometry, trustworthy seat-level views, and safe ticket inventory transactions. Timing is intentionally omitted until the first venue, data partner, media approach, and team capacity are known.

## Phase 0 — Discovery and feasibility

**Goals**
- Select one pilot arena and one representative game/configuration.
- Obtain a sample seating plan with section/row/seat IDs, coordinates, and event inventory identifiers.
- Confirm venue permissions, media rights, privacy constraints, and ticketing/inventory integration options.
- Decide what counts as an acceptable “360° view” and how every-seat coverage will be delivered: exact-seat capture, calibrated 3D rendering, or a quality-controlled hybrid.
- Measure the cost, time, staffing, and refresh process for covering the pilot's complete sellable seat inventory.

**Exit criteria**
- A documented seat-ID mapping with a complete sellable-seat denominator.
- A small evaluation set of real seat captures and/or a prototype digital twin, including obstructed and unusual seats.
- Product decision on capture/render strategy, provenance labels, and minimum view-quality bar.
- Confirmed path to test inventory holds and payment sandbox flows.

## Phase 1 — Seat-view proof of concept

**Goals**
- Build a lightweight seat-map prototype from one venue's normalized geometry.
- Create a 360° viewer supporting pan, tilt, zoom, reset, and seat-to-seat navigation.
- Link sample previews to exact seat IDs and show section, row, seat, court-distance context, and verified physical seat facts.
- Compare neighboring and difficult seats; test rendering/interpolation only against real captures.

**Exit criteria**
- Seat selection consistently opens the correct seat asset and configuration.
- A representative validation set meets the agreed quality bar on desktop and mobile.
- All simulated, interpolated, or stale media is identified honestly in the UI.
- A production-scale estimate confirms a plausible path to complete-seat coverage.

## Phase 2 — Booking MVP (single venue)

**Goals**
- Build event discovery, venue map, seat detail panel/viewer, price/availability display, and accessible navigation.
- Add backend catalog and media-manifest services.
- Implement atomic temporary seat holds, expiry/release, order creation, sandbox payment, verified webhooks, and confirmation.
- Add operational tooling for ingesting venue data, linking media, reviewing QA, and publishing a new asset/configuration version.

**Exit criteria**
- End-to-end test purchase in a payment sandbox for a specific event and seat.
- Concurrency tests prove the same seat cannot be confirmed for two buyers.
- Every sellable seat in the pilot has a passing preview, or is explicitly excluded from the preview promise with a visible fallback.
- Keyboard, screen-reader, mobile, and failure-state checks pass.
- Monitoring and support runbooks cover missing media, hold expiry, and payment reconciliation.

## Phase 3 — Pilot launch and learning

**Goals**
- Release to a limited audience for one venue/game cohort.
- Monitor asset coverage, preview load time/failure rate, seat-view engagement, hold conflicts, checkout completion, and support issues.
- Collect structured feedback on whether previews answer sightline, legroom, and seat-spacing questions.
- Correct geometry, orientation, labels, and capture gaps before expanding inventory.

**Exit criteria**
- Agreed launch thresholds are met for coverage, performance, booking reliability, and support readiness.
- Feedback demonstrates that fans can distinguish actual views from modeled/simulated previews and make informed selections.
- The operating cost and refresh workflow are acceptable to the venue and product owners.

## Phase 4 — Scale venues and improve fidelity

**Goals**
- Make venue onboarding repeatable with import validation, geometry mapping tools, media batch processing, and coverage dashboards.
- Add venue-specific configurations and refresh handling for renovations or court/layout changes.
- Expand seat features such as verified legroom/seat width, accessibility attributes, obstruction notes, and comparisons between seats.
- Optimize panorama delivery, caching, analytics, and operational review at larger scale.

**Exit criteria**
- A second venue can be onboarded using the documented process with measurable effort and quality.
- Coverage and freshness are visible per venue/configuration and have accountable owners.
- Booking and media quality metrics remain within agreed thresholds as volume grows.

## Cross-phase risks and mitigations

| Risk | Mitigation / decision gate |
|---|---|
| Complete per-seat capture is too costly or operationally impractical | Compare exact-seat captures with a calibrated digital twin early; run a full-coverage pilot estimate before promising universal coverage. Use explicit provenance labels and quality gates. |
| A 360 panorama alone does not communicate seat spacing or legroom | Pair imagery with verified dimensions, seat facts, and a consistent visual reference; do not infer measurements from uncalibrated imagery. |
| Seat map geometry or IDs do not match ticket inventory | Establish stable ID mapping and reconciliation checks before building purchase flows. |
| A preview is stale for a different court/event configuration | Version media by venue configuration and gate publication on configuration match. |
| Seats are double-booked during checkout | Server-authoritative transactional holds, expiry, idempotency, and concurrent purchase tests. |
| Large media is slow on mobile | On-demand loading, responsive derivatives, CDN caching, and a low-bandwidth fallback. |
| Venue permissions or media rights block capture | Resolve approvals, rights, privacy, and retention in discovery before production capture. |

## First decisions for the kickoff

1. Which arena and game/configuration will be the pilot?
2. Who supplies seat inventory, geometry, and stable seat IDs?
3. Are real 360 captures feasible for every seat, or should the proof of concept compare capture with a venue digital twin?
4. Which ticketing and payment systems must integrate, and is there a sandbox?
5. What devices/browsers and accessibility requirements define launch readiness?
