---
tags: [spatialiq, sprint]
updated: 2026-12-02
sprint: 1 — Fondations + proto Auto-Parking
---

# Current Sprint State

Liens : [[Project-Overview]] · [[Architectural-Decisions]] · [[Pending-Tasks]]

## Git
- Repo : `github.com/Rayane2L/SpatialIQMaxxing` · branche de travail **`feat/parking-proto`** (depuis `main`, qui ne contient que le README).
- Session 1 commitée localement sur `feat/parking-proto` (non poussée).

## Fait ✅
- Scaffold Vite 8 / React 19 / TS 7 strict / Tailwind v4 / motion / Zustand / Vitest. Deps 3D (three, r3f, drei, rapier) installées, non utilisées.
- Pipeline tokens Figma → `tokens.css` + `tokens.ts` (`npm run tokens`).
- Types de domaine : géométrie, véhicule, niveaux parking, meubles 3D (Mode 2), écrans.
- Noyau : `vec2`, OBB, SAT + distance polygone (précision mm).
- Physique parking : bicyclette à arc exact, Ackermann (rendu roues), boîte auto avec **creep**, frein/gaz analogiques, pas fixe 120 Hz.
- Collisions + clearance + trajectoire prédite (essieu AR, **coin AV extérieur** = déport, coin AR intérieur) avec détection de contact anticipée (croix rouge).
- **Campagne de 10 niveaux** concrets, difficulté croissante, 3 véhicules (berline, citadine, utilitaire) :
  1. Supermarché mardi · 2. Supermarché samedi · 3. Résidence (bataille AR) · 4. Créneau résidentiel · 5. Gare TER (épi 45°) · 6. Centre-ville (créneau 5,30 m, 75 s) · 7. Souterrain -3 · 8. Garage maison · 9. Vieille ville (citadine) · 10. Livraison impasse (utilitaire)
- Solveur de solutions de référence + tests de faisabilité (38 tests verts).
- **Indices** : analyse d'échec → règle physique → 3 paliers (texte / pivots + angle cible sur le volant / fantôme en boucle).
- UI : menu, sélection de niveaux (étoiles, verrous, persistance localStorage), cockpit (volant multi-tours drag + double-clic recentre, pédales analogiques, boîte D/N/R verrouillée en mouvement), HUD (vitesse, distance cm, angle, chrono/limite, reprises), panneaux succès/échec animés.
- Audio WebAudio synthétisé : crans de volant, rapport, impact, radar de recul, succès.
- Vérifié dans le navigateur : conduite, trajectoire, échec → indice palier 1/2/3, fantôme, validation 3 étoiles.

## Session 2 (2026-12-03) — retours UX
- **Caméra de suivi zoomée** : la voiture est au centre (anticipation dans le sens de marche, légère attirance vers la place, bornée au monde). 4 préréglages : Ensemble / Large (30 m) / Proche (19 m, défaut) / Très proche (12,5 m), mesurés sur le grand côté du terrain. Décor pré-rendu sur tout le monde (mémoire plafonnée à 18 Mpx), échelle affichée à l'écran.
- **Barre latérale gauche** : situation, objectif, options (interrupteurs : trajectoire prédite, auto-centrage, son ; zoom segmenté), commandes. Repliable sous 1024 px (bouton « Options »).
- **Aide à la trajectoire désactivée par défaut** (migration du stockage v1 → v2).
- Suppression des séparateurs « · » dans toute l'UI.
- Cockpit (volant, boîte, pédales) dans une colonne à droite : le terrain garde toute la hauteur de la fenêtre. Version compacte sous 700 px de haut.
- Correctif : la ligne du terrain grandissait avec le contenu de la barre latérale (canvas plus haut que la fenêtre, voiture hors champ) → `minmax(0,1fr)` sur les lignes et colonnes de la grille.

## Points d'attention ⚠️
- Les niveaux 6 & 9 ont une clearance de référence de 9–11 cm : très durs à la main, à valider en playtest (élargir de 10 cm si frustrant).
- Hook debug dev : `window.__siq` (store Zustand) — absent en prod.
- Contrôles clavier (touche = action) : **D** Drive, **R** marche arrière, **N** neutre, Tab bascule D↔R, ←/→ volant (Maj = fin), ↑ gaz, ↓/Espace frein, C centre, **T** trajectoire, **M** son, **+/−** zoom, Entrée rejouer, Échap sortir.
- Le volant n'a pas de retour de force ; option « Auto-centrage » (désactivée par défaut).

## Prochaine session — reprendre ici
1. Playtest manuel des 10 niveaux, ajuster tolérances.
2. Démarrer le Mode 2 (voir [[Pending-Tasks]]).
