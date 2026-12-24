# Harbor City Arena (3D)

A closed basketball arena in three.js, modelled on the photos in `../StadiumSampleImages`.

```sh
npm install
npm run dev      # then open the printed URL
```

- Drag to orbit, scroll to zoom. The buttons jump between views; "Remove roof" opens the bowl.
- Click a seat (or enter section, row and seat) and choose "View from this seat". Drag to look around.
- "Game" is the broadcast angle. "Pause game" freezes play; "Hide fans" shows the empty seat map.
- Seat views are simulated renders, not captures. The arena, players and scores are fictional.

## Booking

Pick a seat, press **Book this seat**, enter a name and email. You get a ticket on screen (with QR code and PDF)
and the same ticket by email. No payment is taken. Grey chairs are booked (press "Hide fans" to see them).

- **Email setup:** `cp .env.example .env`, fill in your SMTP account and restart. Until then each email is saved to
  `server/data/outbox/<ref>.eml` and not sent.
- **Event and prices:** `server/config.js`.
- **Data:** `server/data/bookings.db` (holds names and emails). Delete `server/data/` to reset all bookings.
- **Built version:** `npm run build && npm start` serves the site and API on http://127.0.0.1:8080.
- **API:** `GET /api/availability`, `GET /api/seats/:id`, `POST /api/bookings`, `GET /api/bookings/:token`,
  `GET /api/bookings/:token/pdf`, `POST /api/bookings/:token/resend`.
- **Not included yet:** payment, temporary seat holds, accounts, cancellation and multi-seat orders.

## People

- Models and motion clips: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence
  (`public/people/LICENSE.txt`). Rebuild them with `sh tools/fetch-people.sh <dir>` then, with the dev server
  running, `node tools/convert.mjs <dir>` (needs `puppeteer-core` and Chrome).
- `src/fans.js`: one fan per occupied seat (about 95%). Nearest fans are animated skeletons, the next few
  hundred are posed low-polygon instances, the rest are cut-outs photographed from the same models.
- `src/game.js`: a simulated game (not real rules or real players): 10 players, 3 referees, 2 head coaches,
  benches with assistants, and 6 officials at the scorer's table.

## Sound

Press "Sound on" (browsers block audio until you click). The crowd cheers home baskets, boos the visitors,
groans at misses and dances to the organ on "Dance cam". Recordings are credited in `public/sounds/CREDITS.txt`.

## Seats

Every chair (bowl, skyboxes, courtside, benches) is one instance of a single `InstancedMesh`.
`mesh.userData.seats[instanceId]` gives `{ id, tier, section, row, number, x, y, z, yaw, color }`.

| Tier | Sections |
|---|---|
| Lower | 101–124 |
| Club | 201–228 |
| Upper | 301–332 |
| Skybox | S1–S44 |
| Courtside | CS-A, CS-C, CS-B1, CS-B2, CS-D1, CS-D2 |
| Bench | HOME, AWAY |
| Official | TABLE |

`src/seatmap.js` defines the seats; `src/layout.js` holds the bowl dimensions.
