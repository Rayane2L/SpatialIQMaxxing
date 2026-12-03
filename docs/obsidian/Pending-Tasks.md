---
tags: [spatialiq, backlog]
updated: 2026-12-02
---

# Pending Tasks

Liens : [[Current-Sprint-State]] · [[Architectural-Decisions]]

## P0 — Parking (finition)
- [ ] Playtest humain des 10 niveaux ; calibrer `headingTolerance`, seuils d'étoiles (`withStars` dans `levels/campaign.ts`).
- [ ] Contrôles tactiles : vérifier volant + pédales sur tablette (pointer events déjà en place).
- [ ] Caméra : zoom optionnel suivant la voiture sur les grands niveaux (36 m de large).
- [ ] Vue rétroviseur / caméra de recul (cône de vision) pour niveaux experts.
- [ ] Replay de l'échec : rejouer les 8 dernières secondes (`session.history` déjà enregistré).
- [ ] Mesure d'accessibilité : focus clavier visible sur le volant, annonce ARIA du statut.

## P1 — Mode 2 : Déménagement 3D
- [ ] Scène R3F + `@react-three/rapier` (types prêts : `core/types/furniture.ts`).
- [ ] Gizmo custom pitch/roll/yaw + translations fines (pas de 1 cm / 1°), raccourcis clavier.
- [ ] Meubles composés : table en L, canapé d'angle, armoire à pieds, piano.
- [ ] Niveaux : couloir en L, porte 80 cm, escalier tournant, trémie.
- [ ] Visualisation des points de friction (contact manifolds Rapier → halos).
- [ ] Indices analogues au parking (axe de rotation suggéré, fantôme).

## P2 — Plateforme
- [ ] Synchronisation Figma : brancher l'export Variables → `figma-tokens.json` (CI ou script).
- [ ] Statistiques de progression (précision moyenne, temps, courbe d'apprentissage).
- [ ] Mode « examen » sans aides (trajectoire masquée).
- [ ] Déploiement (Vercel / Netlify / GitHub Pages).
