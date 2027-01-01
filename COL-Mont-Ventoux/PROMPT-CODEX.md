# Mission Codex — intégrer le premier parcours réel à COL

Je joins le pack `COL-Mont-Ventoux.zip`. Objectif : intégrer le Mont Ventoux depuis Bédoin à mon application de cyclisme 3D (COL / hometrainer3d). **Ne pas remplacer, supprimer ou casser les trois circuits fictifs présents.** Fais d'abord l'inventaire du code et des types de parcours, du rendu Three.js, des systèmes de progression, de pente, de bots, d'aspiration, de mini-carte, de chronométrage et de fin de course ; adapte l'intégration à l'architecture existante, sans refonte inutile.

## 1. Sélection des parcours

- Dans l'écran existant, créer deux catégories / onglets visibles : **Fictifs** (les 3 circuits actuels inchangés) et **Réels** (pour l'instant un seul parcours : Mont Ventoux — Bédoin).
- La carte réutilise la direction artistique et les composants de COL. Afficher l'aperçu du tracé et/ou le profil altimétrique (données locales), 21,29 km, environ 1 589 m D+ lissé (1 598 m brut), pente moyenne 7,46 %, et la mention « Ascension • Point à point ».
- Modéliser `category` et `isLoop` (ou les équivalents du projet) indépendamment ; permettre les futures ascensions réelles et futures boucles réelles. Ne pas dupliquer le catalogue dans plusieurs composants. Garder la compatibilité des anciennes cartes et sauvegardes.

## 2. Route et terrain

- Extraire les fichiers du pack dans le dossier d'assets pertinent ; identifier `route.json` comme source de la trajectoire, `terrain-height.u16le` + `terrain.json` comme MNT, `terrain-ortho.jpg` comme couleur du terrain et `profile.csv` / `route.geojson` pour les outils. Ne pas embarquer les fichiers de travail et GeoTIFF dans le bundle de chargement initial ; les conserver dans des données source ou outils à part.
- Route réelle géoréférencée : 4 827 points, pas maximal 5 m. Utiliser les coordonnées métriques, le système d'axes et l'origine du pack ; aucun facteur d'échelle arbitraire, aucune boucle implicite. Rendre les lacets fidèlement, y compris au sommet. Utiliser des joints propres et gérer l'inclinaison de la route. Garder distance et dénivelé cohérents avec les données, interpolation stable en mètres.
- Terrain réel Lambert-93 de 16 × 11,8 km, résolution 10 m : décoder les uint16 little-endian en altitude (×0,1), soustraire l'altitude d'origine pour Y. Placer les pixels et UV avec les formules README/terrain.json. Superposer l'orthophoto avec la même bbox. Terrain distant à LOD, chunks proches et nécessaires uniquement, décharger les chunks hors rayon, éviter une grille ultra-dense affichée simultanément. Conformer le MNT à la route sans déformer l'ascension ; aucune route suspendue ou enterrée. Préserver les FPS des parcours existants.
- Bâtir visuellement la montée par quatre zones (Bédoin et vignobles/campagne, forêt dense de Saint-Estève, Chalet Reynard et forêt éparse, paysage blanc minéral avec rochers et observatoire au sommet). Utiliser zones basées sur les `landmarks` et l'altitude, placements déterministes sur le terrain, instanced meshes, distances de visibilité adaptées, LOD, pas d'objets dans la chaussée. L'orthophoto est réelle mais trop peu détaillée pour le premier plan : ajouter matériaux et modèles, jamais l'utiliser comme seul rendu de proximité. Conserver les assets et styles actuels si pertinents.

## 3. Parcours non-bouclé

- Parcourir la route dans le sens Bédoin → sommet. Progression par distance en mètres ; s ∈ [0, longueur], progression UI 0→100 %, événement de départ, marqueurs et fin de parcours. Pas de modulo, pas de réapparition automatique au départ, pas de compteur de tours sur ce parcours. L'arrivée se déclenche une seule fois précisément au franchissement de `lengthM`. Arrêter ou décélérer proprement le cycliste, afficher un récapitulatif (temps, vitesse, puissance et autres statistiques déjà disponibles) et proposer Relancer/Retour à la sélection. Ne pas inventer de descente fictive.
- Adapter les collisions, trajectoires latérales, caméra, distance entre bots, drafting et physique : tous utilisent la même distance réelle, le même sens, le même profil. Les bots peuvent suivre le joueur ou se mettre dans les roues. Les bots finissent/ralentissent/se retirent au sommet sans téléportation dans le peloton ni boucle. Prévoir des bords de route et gérer progression lorsque la partie commence ou finit près d'un bord de chunk.
- Si le jeu utilise une résistance home-trainer en fonction de la pente, utiliser le `gradePct` interpolé ou un estimateur continu cohérent issu du profil, éviter les pics artificiels ; respecter les protections et limitations de la connexion existante. Ne pas dégrader les modes habituels/fictifs.

## 4. Tests attendus

- Les trois circuits fictifs restent accessibles, bouclent comme avant, sans régression de gameplay/UI.
- Mont Ventoux accessible dans Réels, charge localement, affiche route et terrain géoréférencés (vue du départ et 5 passages : Bédoin, Saint-Estève, Chalet, Col, arrivée). Bédoin ~310 m, Chalet Reynard ~1 418 m vers 15,09 km, aire sommitale ~1 898 m vers 21,29 km.
- La carte, l'affichage du pourcentage et les gradients proviennent de la même distance ; erreur de longueur inférieure à 0,5 % hors interpolation et D+ proche des valeurs du pack. Aucun saut d'élévation visuel aux jonctions, tunnels artificiels, route retournée, UV inversés ou collisions avec la végétation.
- À l'arrivée, vérifier les deux côtés : joueur et bots ne reviennent pas au point zéro. Vérifier pause/reprise et sortie de parcours. Tests automatiques de clamping vs modulo, interpolation, sélection de parcours, fin déclenchée une seule fois, système de pente, placement du MNT (pixels row0 au nord). Tester les principales vues et relever les FPS/temps de chargement sur la machine de développement.
- Documenter intégration et paramètres ajustables, attribution IGN visible dans crédits/data sources. Décrire ce qui a été fait, ce qui reste approximatif et ce qui n'a pas pu être testé. Ne pas faire de publication/déploiement ou commit/push automatique sans consigne.

Le pack suffit pour reconstruire une carte de terrain 3D fidèle à la géographie ; il n'est pas un niveau COL déjà intégré. Priorité : route jouable et fin de parcours sans boucle, cohérence géographique et fluidité, puis enrichissement décoratif.
