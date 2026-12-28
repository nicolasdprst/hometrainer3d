# VeloSim — Spectateurs 3D : State of Play

## Objectif
Ajouter des spectateurs animés sur les bords de la route pour simuler une course cycliste immersive.

## État des modifications existantes

### Fichiers modifiés (sess. précédente)
- `src/world/spectators.js` ✅ Configuration palette/circuit + variantes silhouette + densité

### Fichiers réécrits cette sess.
- `src/world/SpectatorPool.js` 🔧 Réécriture complète — bugs corrigés, animations ajoutées
- `src/world/renderer.js` 🔌 Branchement dans pipeline de rendu

### Bugs corrigés dans SpectatorPool.js
1. **`InstancedBufferAttribute`** → `BufferAttribute` (import invalide)
2. **`visibleCount` toujours 0** → incrémenté correctement avant `mesh.count = visibleCount`
3. **Absence d'animation** → sway/bob procédural parQuaternion, amplitude décroissante avec distance
4. **Élévation incorrecte** (`p.y * 0.1`) → offset terrain via bruit sinusoïdal déterministe + échantillon altitude route
5. **Z-offset compressé** (`p.z * 0.1`) → suppression; utilisation normale perpendiculaire de la route
6. **Placement aléatoire vs normal** → décalage perpendiculaire au vecteur tangent `(-dz, dx)`
7. **Matrices allouées per-frame** → `_m4a`/`_m4b` partagés; zéro GC

## Fichils concernés
- `src/world/spectators.js` — configuration palette/circuit (OK)
- `src/world/SpectatorPool.js` — pool + placement + animation (terminé)
- `src/world/renderer.js` — branchement draw/dispose/terminé
- `src/math.js` — non modifié (imports existants suffisants)

## Étapes terminées
- [x] 1. Examiner les modifications existantes
- [x] 2. Corriger SpectatorPool.js (bugs + animation)
- [x] 3. Brancher dans renderer.js
- [x] 4. Build vérifié ✓ (0 erreur)
- [x] 5. Tests unitaires — 16/19 passent, 3 échecs préexistants (peloton)

## Étapes restantes
- [ ] Vérification visuelle sur les 3 circuits (Corniche d'Azur, Forêt des Lacs, Col des Aiguilles)
- [ ] Benchmark performance avant/après (`npm run benchmark`)
- [ ] Ajustement densité si besoin

## Résultats tests/benchmarks
- Build : ✓ réussi en 5.30s
- Tests unitaires : 16/19 pass (échecs préexistants sur peloton, non liés)
- Benchmark : à exécuter visuellement