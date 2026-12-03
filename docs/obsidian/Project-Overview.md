---
tags: [spatialiq, overview]
updated: 2026-12-02
---

# SpatialIQMaxxing — Vue d'ensemble

Application web / jeu d'entraînement cognitif axé sur les capacités **visuo-spatiales** :
rotation mentale 3D, estimation de gabarits, coordination visuo-motrice, anticipation de trajectoires cinématiques.

Liens : [[Architectural-Decisions]] · [[Current-Sprint-State]] · [[Pending-Tasks]]

## Modes de jeu

### Mode 1 — Auto-Parking (2D / 2.5D)
- Cockpit : **volant virtuel** (±525°, ratio 15:1), accélérateur / frein analogiques, sélecteur **D / N / R**.
- Objectif : garer un véhicule au centimètre (bataille avant/arrière, créneau, épi, garage).
- Physique : modèle cinématique « bicyclette » + géométrie d'**Ackermann**, pas fixe 120 Hz, collisions **SAT** polygones convexes (OBB). Le **déport du pare-chocs avant** est visible via la trajectoire prédite du coin avant extérieur.
- Campagne de 10 niveaux en situations concrètes (supermarché → vieille ville), étoiles 1–3, déblocage séquentiel.
- **Indices en cas d'échec** escaladés : texte → overlay visuel (point de pivot, angle de volant cible) → trajectoire fantôme de référence.

### Mode 2 — Déménagement 3D
- Manipulateur 3D (arcs + flèches) et clavier : X / Y / Z pour tourner autour de l'axe du même nom, flèches et Page↑/↓ pour déplacer.
- 4 niveaux : bibliothèque, bureau d'angle en L, canapé dans un couloir en L, armoire sur pieds en cave.
- Collisions exactes via **Rapier (Wasm)** en requêtes de formes ; le meuble s'arrête au contact, points de friction affichés.

## Stack
| Couche | Choix |
|---|---|
| Build | Vite 8 + React 19 + TypeScript strict |
| Style | Tailwind CSS v4 (thème = variables CSS générées depuis tokens Figma) |
| Animation UI | `motion` (Framer Motion) |
| État | Zustand (+ `persist` pour la progression) |
| Mode 1 | Moteur cinématique custom + Canvas 2D |
| Mode 2 | three + @react-three/fiber + drei + @react-three/rapier |
| Tests | Vitest (noyau physique pur) |

## Arborescence
```
src/
  app/            shell, menu, routage d'écrans
  core/types/     types de domaine partagés (géométrie, véhicule, niveaux, meubles)
  core/math/      vec2, OBB, SAT
  design/tokens/  figma-tokens.json → build-tokens.ts → tokens.css + tokens.ts
  modes/parking/  physics · levels · hints · render · loop · store · ui
  modes/moving/   physics (Rapier) · levels · engine · store · scene (R3F) · ui
  audio/          SFX synthétisés WebAudio
```

## Unités & conventions
- Monde en **mètres / radians / secondes**. Axe X → droite, Y → bas (aligné Canvas). Cap θ = 0 → +X ; θ croît dans le sens horaire à l'écran.
- Position véhicule = **centre de l'essieu arrière** (point de référence naturel du modèle bicyclette).
- Angle volant positif = braquage à droite (sens horaire écran).

## Glossaire
- **Ackermann** : géométrie où chaque roue avant braque d'un angle différent pour que tous les axes de roue concourent au centre instantané de rotation.
- **Déport (front swing)** : l'avant d'une voiture balaie vers l'extérieur du virage — cause n°1 des touches en sortie de place.
- **Clearance** : distance minimale entre la carrosserie et l'obstacle le plus proche.
- **Manœuvre** : un changement de sens D ↔ R pendant le niveau.
