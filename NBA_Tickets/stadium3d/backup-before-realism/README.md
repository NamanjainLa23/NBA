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

## People

- `src/fans.js`: the crowd, one instance per occupied seat (about 95%), in three `InstancedMesh`es.
- `src/game.js`: a simulated game (not real rules or real players): 10 players, 3 referees, 2 head coaches,
  benches with assistants, and 6 officials at the scorer's table.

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
