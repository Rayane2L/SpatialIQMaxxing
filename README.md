# SpatialIQMaxxing

Entraînement cognitif visuo-spatial : rotation mentale 3D, estimation de gabarits, coordination visuo-motrice, trajectoires cinématiques.

- **Mode 1 — Auto-Parking** (jouable) : volant virtuel multi-tours, pédales analogiques, boîte D/N/R, physique d'Ackermann, 10 niveaux en situations réelles, indices progressifs en cas d'échec.
- **Mode 2 — Déménagement 3D** (à venir) : meubles complexes à faire passer par couloirs, escaliers et portes (Rapier).

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests physique, niveaux, indices
npm run build
npm run tokens     # régénère les tokens depuis src/design/tokens/figma-tokens.json
```

Documentation de développement : [`docs/obsidian/`](docs/obsidian/Project-Overview.md).
