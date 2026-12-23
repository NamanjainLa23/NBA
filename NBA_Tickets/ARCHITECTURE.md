# NBA Tickets — Product & Technical Architecture

## Product goal

Let a fan choose an NBA game, explore the venue seat-by-seat, understand the view and physical seat context, then book that exact seat with confidence. The view should be available for every sellable seat, not just a section representative image.

## Key product principle: honest, seat-specific previews

A seat preview combines:

- A 360° panorama (or navigable 3D view) captured or rendered from that exact seat position and orientation.
- Seat/row context: section, row, seat number, approximate court distance, sightline notes, and available legroom/seat dimensions.
- Media provenance and freshness, including the venue configuration represented. Clearly label simulated or interpolated views; do not present them as a real capture.

A representative section photo is not sufficient to satisfy the every-seat promise. Physical capture for every seat is the highest-confidence option but may be expensive and operationally difficult. The implementation should evaluate exact-seat capture against a calibrated venue digital twin, and validate both against real seats before committing to a coverage strategy. Interpolation can help fill gaps, but must be called out and independently quality-checked because perspective, obstructions, and neighboring-seat geometry vary.

## System architecture

```mermaid
flowchart LR
  Fan[Fan] --> Web[Ticketing web app]
  Web --> Map[Interactive venue map]
  Map --> Preview[Seat preview viewer<br/>360° pan / tilt / zoom]
  Web --> API[Ticketing API]
  Preview --> MediaAPI[Seat media metadata API]
  MediaAPI --> CDN[Media CDN / object storage]
  Map --> API
  API --> Catalog[Event & venue catalog]
  API --> Inventory[Seat inventory & temporary holds]
  API --> Orders[Order / checkout service]
  Orders --> Payments[Payment provider]
  Payments --> Webhooks[Verified payment webhooks]
  Webhooks --> Orders
  Catalog --> DB[(Relational database)]
  Inventory --> DB
  Orders --> DB

  subgraph Asset preparation
    Sources[Venue CAD / seating plan / seat metadata] --> Normalize[Normalize geometry and seat IDs]
    Capture[360 captures or calibrated 3D venue model] --> Process[Stitch / render / QA]
    Normalize --> Link[Link assets to venue, configuration, and seat IDs]
    Process --> Link
    Link --> Store[Versioned media object storage]
    Store --> CDN
    Link --> MediaAPI
  end
```

### Runtime flow

1. The fan selects a game. The app loads the event's venue configuration, seat map, prices, and current availability.
2. The fan selects a seat. The viewer fetches media by stable seat ID and configuration version, then displays the preview and seat attributes.
3. The fan selects seats to buy. The inventory service atomically places a short-lived hold so two buyers cannot purchase the same seat.
4. Checkout creates an order and redirects/uses the payment provider's secure flow. A verified, idempotent payment webhook confirms the order; failed or expired holds are released.
5. The confirmation page shows the exact event, section, row, seat(s), and order status.

### Seat media and venue data pipeline

1. **Acquire:** ingest venue seating plans/CAD, section-row-seat inventory identifiers, dimensions where available, and seat-view source assets.
2. **Normalize:** map source coordinates to a consistent venue coordinate system; reconcile every sellable seat to one stable seat ID; retain source/version provenance.
3. **Capture or render:** create a spherical panorama or 3D-rendered view at each sellable seat's position, eye height, and facing direction. Record venue configuration (court/event setup), capture/render date, and method.
4. **Validate coverage and quality:** automated checks for missing seats, broken files, image resolution, orientation, and duplicate mappings; human spot checks from each section and special geometry; compare rendered/interpolated views against real captures.
5. **Publish:** process media into efficient browser formats, store versioned originals/derivatives, and serve through a CDN. Publish a manifest that maps each seat and venue configuration to its asset and provenance.
6. **Refresh:** update affected assets when seating, court orientation, obstructions, or event configuration changes. Keep old versions available for audit where required.

### Logical components and data ownership

| Component | Responsibility | Primary records |
|---|---|---|
| Web app | Event discovery, map, seat details, viewer, checkout UX | Client state only; no authoritative inventory state |
| Venue catalog | Venue geometry, sections, rows, seats, configuration versions | Venue, configuration, section, row, seat |
| Media catalog | Asset manifest, provenance, coverage and QA status | Seat media, source type, version, status |
| Inventory | Availability, atomic temporary holds, expiration | Event seat inventory, hold, hold items |
| Orders | Order lifecycle and payment reconciliation | Order, line items, payment reference, status |
| Media delivery | Cacheable panorama/3D assets | Versioned object storage and CDN metadata |

A relational database is a good starting point for catalog, inventory, and order consistency. Large media belongs in object storage/CDN, not database rows. Keep inventory writes transactional and use idempotency keys for checkout and webhook handling.

### Core entities

- **VenueConfiguration:** venue, event layout/court orientation, effective version.
- **Seat:** stable seat ID, section/row/number, normalized position and orientation, accessibility/physical attributes where verified.
- **SeatMedia:** seat ID + configuration version, asset URL/key, capture/render method, eye height, capture date, QA status, and provenance label.
- **Event / EventSeat:** event configuration, seat price, currency, and sellability/availability.
- **Hold:** buyer/session reference, selected seats, expiry, and state.
- **Order / OrderItem / PaymentReference:** immutable purchase details and provider reference/status; never store raw card data.

### API boundary (illustrative)

- `GET /events` and `GET /events/{eventId}/seats` — event, map, price and availability data.
- `GET /seats/{seatId}/preview?configuration={version}` — seat attributes, media URL, provenance, and QA state.
- `POST /holds` / `DELETE /holds/{holdId}` — acquire or release a temporary hold.
- `POST /checkout` — create a pending order and payment session for a valid hold.
- `POST /payments/webhook` — verify and idempotently reconcile provider events.

Exact routes and framework are implementation decisions, not commitments.

## Quality attributes and constraints

- **Coverage:** every sellable seat has a valid preview or is explicitly blocked from the “view available” promise until quality passes.
- **Performance:** map and seat details load quickly; large panoramas load on demand, use responsive derivatives, and benefit from CDN caching.
- **Consistency:** inventory and holds are authoritative server-side and concurrency-safe.
- **Accessibility:** keyboard-operable seat map and viewer controls, screen-reader seat labels, contrast, and a non-visual seat detail alternative.
- **Privacy and rights:** venue/media capture permissions, licensing, privacy review, and retention requirements are resolved before capture at scale.
- **Observability:** track asset coverage/quality, media failures, map interactions, hold conflicts/expiry, checkout conversion, and payment reconciliation without logging payment secrets.
- **Resilience:** preview failure must not corrupt ticket availability or prevent a clear fallback to seat facts and a labeled alternate view.

## Assumptions and decisions to validate

1. Venue seating geometry and stable seat identifiers can be obtained from a venue/ticketing partner.
2. Seat views are mostly stable for a given arena configuration, while court orientation and special event layouts may require separate versions.
3. The initial customer experience is a responsive web app; native apps can follow if needed.
4. Before implementation, choose the first venue/event, ticket inventory integration, payment provider, target device/browser set, and media capture/render strategy.
5. Confirm whether “360° view” means an interactive spherical panorama, a reconstructed 3D scene, or either with clear labeling.
