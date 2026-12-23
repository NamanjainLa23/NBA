# Harbor City Arena (3D)

A closed basketball arena in three.js, modelled on the photos in `../StadiumSampleImages`.

```sh
npm install
npm run dev      # then open the printed URL
```

- Drag to orbit, scroll to zoom. The buttons jump between views; "Remove roof" opens the bowl.
- Click a seat (or enter section, row and seat) and choose "View from this seat". Drag to look around.
- Seat views are simulated renders, not captures. The arena is fictional.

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

`src/seatmap.js` defines the seats; `src/layout.js` holds the bowl dimensions.
