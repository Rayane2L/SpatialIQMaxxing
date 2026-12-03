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
- [x] Scène R3F + collisions Rapier (requêtes de formes, balayage).
- [x] Manipulateur 3D + raccourcis X/Y/Z, crans de 15°.
- [x] 4 meubles composés et 4 niveaux vérifiés par tests.
- [x] Points de friction et indices escaladés avec fantôme.
- [ ] Escalier tournant / trémie, piano, canapé d'angle.
- [ ] Murs en coupe automatique quand ils masquent le meuble (au lieu de la transparence globale).
- [ ] Rejouer la partie du joueur, comparer à la solution.
- [ ] Mesurer les performances du balayage sur de longues rotations au manipulateur.

## P2 — Plateforme
- [ ] Synchronisation Figma : brancher l'export Variables → `figma-tokens.json` (CI ou script).
- [ ] Statistiques de progression (précision moyenne, temps, courbe d'apprentissage).
- [ ] Mode « examen » sans aides (trajectoire masquée).
- [ ] Déploiement (Vercel / Netlify / GitHub Pages).
