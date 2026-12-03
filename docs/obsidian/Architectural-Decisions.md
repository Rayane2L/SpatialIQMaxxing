---
tags: [spatialiq, adr]
updated: 2026-12-02
---

# Architectural Decisions

Retour : [[Project-Overview]] · État : [[Current-Sprint-State]]

## ADR-001 — Vite + React 19 plutôt que Next.js
- **Contexte** : jeu 100 % client, boucles rAF, Canvas/WebGL, aucun besoin SEO/SSR.
- **Décision** : Vite 8, React 19, TypeScript 7 (strict, `noUncheckedIndexedAccess`).
- **Conséquences** : HMR instantané, build statique déployable partout. Note TS 7 : `baseUrl` supprimé → `paths: { "@/*": ["./src/*"] }`.

## ADR-002 — Moteur cinématique custom pour le parking (pas Matter.js)
- **Contexte** : une voiture à basse vitesse est **non-holonome** (pas de glissement latéral). Matter.js est un moteur à impulsions : rebonds, dérapages, tunneling à pas variable.
- **Décision** : modèle bicyclette avec **intégration exacte par arc** (`physics/ackermann.ts › advance`), pas fixe 120 Hz + accumulateur + interpolation de rendu, collisions **SAT** sur polygones convexes (carrosserie chanfreinée 8 sommets).
- **Contact** = arrêt net (pose précédente restaurée) + échec : on entraîne la précision, pas la carrosserie.
- **Conséquences** : déterministe, testable (Vitest), précision mm (`polygonDistance`). Ackermann n'affecte que le rendu des roues ; la trajectoire suit l'équivalent bicyclette.

## ADR-003 — Tokens de design pilotés par Figma
- **Source unique** : `src/design/tokens/figma-tokens.json` au format **W3C DTCG** (export Tokens Studio / Figma Variables).
- `npm run tokens` → `tokens.css` (bloc `@theme` Tailwind v4 : `--color-*`, `--font-*`, `--text-*`, `--radius-*`, `--ease-*`) **et** `tokens.ts` (objet typé pour Canvas/WebGL).
- `--color-*: initial` purge la palette Tailwind par défaut → impossible d'utiliser une couleur hors système.
- Mapping groupe→namespace explicite (`NAMESPACE`) : une collection Figma renommée casse le build au lieu de perdre silencieusement des utilitaires.

## ADR-004 — Unités & repères
- Mètres / radians / secondes. X → droite, **Y → bas** (aligné Canvas). Cap 0 = +X, croissant en sens horaire.
- Pose véhicule = **centre de l'essieu arrière**. Volant + = droite. Rapport volant/roue par véhicule (berline 15:1 → ±525°).

## ADR-005 — Session de simulation hors React
- `engine/session.ts › ParkingSession` est une classe mutable sans dépendance React. Le Canvas la lit à chaque frame ; Zustand ne reçoit qu'un **snapshot HUD ~30 Hz** (`parkingStore.publish`).
- Les widgets (volant, pédales) écrivent dans `session.input` / `pointer` directement → zéro latence d'entrée liée au rendu React.

## ADR-006 — Solutions de référence calculées, pas dessinées à la main
- `levels/solver.ts` : recherche en grille sur des **gabarits de manœuvre d'auto-école** (bataille avant/arrière avec débord, créneau 1 passe / 1 reprise / « wiggle » R-D-R, S pour garage).
- Critères : zéro contact, place validée, **clearance minimale ≥ 8 cm**, puis score (clearance, précision, longueur).
- Sortie : `solutions.generated.json` (régénérer : `SOLVE=1 npx vitest run src/modes/parking/levels/solve.dev.test.ts`, option `SOLVE_ONLY=<id>`). ⚠️ ne pas lancer deux solveurs en parallèle : chacun réécrit tout le fichier.
- `campaign.test.ts` garantit que chaque niveau reste **faisable** après toute modification de géométrie.
- Ces solutions alimentent les indices niveau 2 (points de pivot) et 3 (fantôme), et les seuils d'étoiles.

## ADR-007 — Indices escaladés
- `hints/failureAnalyzer.ts` : `FailureReport` typé (cause, zone carrosserie touchée, sens, angle volant, profondeur).
- `hints/hintEngine.ts` : règles physiques (déport avant extérieur, coupe intérieure arrière, contre-braquage tardif en créneau, impact frontal = arrêt tardif via la normale de contact…).
- Paliers par niveau : 1 = texte · 2 = + points de pivot + angle cible sur le volant · 3 = + trajectoire fantôme.

## ADR-008 — Mode 2 : Rapier comme moteur de requêtes géométriques
- **Contexte** : le joueur *porte* le meuble ; on ne veut ni gravité ni rebonds, mais une interdiction stricte de traverser les murs et un retour précis sur les contacts.
- **Décision** : `@dimforge/rapier3d-compat` utilisé **sans simulation dynamique**, uniquement pour des requêtes forme-contre-forme (`intersectsShape`, `contactShape` avec distance de prédiction). Meubles = cuboïdes composés (`FurniturePart`, certains visuels seulement ou collision seulement) ; architecture = boîtes alignées sur les axes.
- **Balayage** (`CollisionWorld.sweep`) : chaque mouvement demandé (clavier, manipulateur, boutons ±90°) est découpé pour qu'aucun point du meuble ne bouge de plus de 8 mm par sous-pas, puis affiné par dichotomie au contact (~0,5 mm). Le meuble s'arrête au premier contact, jamais d'interpénétration.
- **Frottements** = nombre d'épisodes de blocage (le sol est exclu : poser le meuble n'est pas une faute).
- Le manipulateur est le `PivotControls` de drei, en mode contrôlé (`autoTransform={false}`, matrice partagée recomposée chaque frame) : chaque glisser est validé par le balayage avant d'être appliqué.
- **Solutions de référence** : suites de poses par niveau (position + rotations autour des axes du monde via `pose()`), testées sans collision dans `levels.test.ts`, qui vérifie aussi qu'un transport en ligne droite est bloqué (une rotation est obligatoire).
