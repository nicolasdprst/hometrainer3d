# Guide d'intégration Three.js pour Codex — COL.

## Mission

Enrichir progressivement les cartes COL. en préservant la simulation, les circuits, l'UI et les performances existantes. L'utilisateur veut le monde plus dense et moins répétitif : végétation, passages ruraux, faune, spectateurs et mobilier. Ne pas remplacer le terrain ou le moteur existant simplement pour utiliser les nouveaux assets.

## Architecture actuelle à conserver

Le dépôt inspecté précédemment contient notamment `src/world/vegetation.js`, `architecture.js`, `crowd.js`, `sector.js`, `sector-worker.js`, `landscape.js`, `geometry.js`, `renderer.js`, `weather.js`, et `src/simulation/route.js`. Vérifier les signatures et les changements récents avant d'éditer. Garder le système de secteurs et de Batch pour ce qui fonctionne déjà. Le renderer possède des profils graphiques : les nouveaux budgets doivent s'y raccorder. Ne pas créer un deuxième moteur de streaming en parallèle.

## Étape 0 — validation de la bibliothèque

- Copier assets et manifest dans public/col-assets. Les chemins de manifeste sont relatifs à ce dossier, pas à la racine du site.
- Utiliser import.meta.env.BASE_URL pour respecter le chemin GitHub Pages et Vite.
- Ouvrir quelques modèles de chaque catégorie en rotation, avec sol et lumière identiques au jeu. Les dimensions brutes diffèrent : ne pas supposer que 1 unité source = 1 m.
- Définir les échelles réelles par espèce et par modèle (pin 5–15 m, buisson 0,5–1,5 m, bovin environ 1,4 m au garrot, maison plusieurs mètres), calibrer les silhouettes, la position du pivot au sol et l'angle avant.
- Les arbres et bâtiments sont stylisés ; adapter les éclairages et couleurs de façon cohérente au monde actuel. Ne pas modifier le modèle du cycliste.
- Mesurer la scène initiale : frame time CPU/GPU, p50/p95 du temps de frame, triangles, draw calls, mémoire, nombre de secteurs chargés. Mesurer sur le même tracé et le même matériel.

## Étape 1 — végétation et agriculture

- Dans sector-worker.js, générer seulement les données déterministes de placement (id modèle, xyz, yaw, échelle, seed). Le worker ne crée aucun objet WebGL. Utiliser une seed dérivée de routeId + sectorId + couche.
- Répartir les arbres en zones de densité (bruit basse fréquence), puis des petites grappes avec distance minimale ; éviter le semis uniforme. Caler les espèces sur altitude, pente, humidité et biome. Prévoir des clairières et des dégagements de courbes.
- Ne pas placer d'objets sur la chaussée, les murets, tunnels, plans d'eau ou bâtiments : échantillonner le terrain et bannir les marges réservées. Contrôler aussi les épingles dont les portions routières sont proches spatialement.
- Instancier par secteur / asset / niveau LOD / primitive compatible. Réutiliser géométries, textures et matériaux du cache. Les modèles multi-primitives ajoutent des draw calls : surveiller ce coût.
- Les LOD1 sont déjà fournis pour 29 statiques. Essayer 0–45 m LOD0, 45–120 m LOD1, au-delà imposteur ou masquage sélectif. Ajuster selon la taille à l'écran, utiliser une hystérésis de 5–15 m. Ne pas changer de niveau à chaque variation infime.
- Graminées/fleurs : plus dense près de la route, plus rare à distance ; animer au vertex shader, pas au CPU par plante. Les grandes cultures peuvent utiliser des rangées instanciées ou des textures à distance.
- Rester sur le rendu WebGL actuel. Pas de dépendance à WebGPU, Draco, KTX2 ou VAT tant qu'un benchmark ne justifie pas le changement.

## Étape 2 — villages et routes

Utiliser des ensembles cohérents plutôt qu'un tirage isolé. Hameau = maisons, puits, bancs, clôtures, grange, cultures, chemins. Certains bâtiments médiévaux sont volontairement stylisés : privilégier les maisons sobres, et éviter la répétition de clochers.
Le mobilier Kenney inclut barrières de chantier, cônes, clôtures, panneaux, lampadaires et poteaux. Adapter les axes et échelles ; pas de panneaux stop aléatoires sur les parcours rapides.
Préserver la géométrie des routes de COL. : ne pas utiliser de sections routières prémodélisées pour remplacer une route continue.

## Étape 3 — animaux

Les clips sont dans manifest.json : rechercher les noms effectifs, pas uniquement un nom supposé. Tester Cow, Deer et Fox en premier. Placer les troupeaux derrière clôtures ; les animaux sauvages dans les zones naturelles, jamais sur la route.
Utiliser SkeletonUtils.clone pour des squelettes indépendants (Object3D.clone seul est insuffisant), AnimationMixer par acteur proche et une machine d'états simple (repos, alimentation, marche). Les clips locomoteurs doivent être testés pour mouvement de racine : si présents, supprimer le déplacement de racine ou en tenir compte, jamais additionner déplacement de clip et déplacement simulé.
Limiter les acteurs actifs et réutiliser leurs instances par pool. Au-delà de 50–70 m, figer un état visuel, puis masquer si trop petit. Pour les animations proches, mise à jour par dt. Décaler les phases temporelles et la sélection de clips.

## Étape 4 — spectateurs

Les 12 personnages modulaires Quaternius sont riggés mais sans clips dans les GLB sélectionnés. Construire une bibliothèque d'animations originales (repos, bras levés, applaudissements, main qui salue), soit via quaternions locaux sous contrôle du rig, soit en important des clips CC0 compatibles et en les retargetant. Vérifier les axes de chaque articulation, les poses de référence et les collisions mains/torse ; ne pas supposer que les clips Mixamo sont directement compatibles.
Grouper le public de manière crédible : groupes dans les villages, épingles, sommets et arrivée (selon mode course). Ne pas gêner la route ou la caméra. Au loin, personnages figés, versions statiques simplifiées ou billboards. Le skinning de personnages n'est pas compatible directement avec le simple exemple InstancedMesh. N'utiliser des VAT ou un système spécialisé que si nécessaire après mesures.

## Étape 5 — performance et critères d'acceptation

Cibles initiales à ajuster par mesure, pas des résultats garantis :
- desktop 60 FPS (16,7 ms/frame), p95 idéalement < 20 ms ; mode léger 30 FPS (33,3 ms)
- démarrer avec 500 arbres visibles, 3 000 végétaux bas, 12 animaux actifs et 25 spectateurs animés MAX au total, puis calibrer
- viser 100–180 draw calls supplémentaires au maximum, selon matériaux, secteurs, ombres et GPU ; ne pas dépasser le budget GPU/CPU de la scène
- limiter ombres des nouveaux objets à 20–35 m, et désactiver dans le profil faible
- chargement asynchrone par lot (cache de Promise, limite de concurrence 4–6), précharger le secteur suivant, libérer les secteurs distants et leurs ressources **uniques**, sans disposer les géométries partagées encore actives.
- conserver un fallback procédural si chargement asset échoue ; éviter les pops lors du chargement
- tester déterminisme, absence d'objets sur chaussée, villages/montagne/côte, courbes serrées, haute vitesse, retour au menu et relance, changement de qualité, mobile, mémoire stabilisée. 
- Vérifier les LOD visuellement : Blender a décimé les triangles, les silhouettes et matériaux peuvent nécessiter des corrections, notamment les feuillages.
- Tenir un tableau avant/après (p50/p95 frame time, draw calls, triangles, mémoire, assets chargés, temps chargement initial). Ne pas annoncer une hausse FPS sans mesure.

## Exemple d'intégration

Le fichier asset-runtime.js est un exemple autonome et non une modification de COL.
Il expose loadManifest, loadModel, makeStaticBatch et makeAnimatedActor.
Ne pas charger tous les 99 modèles au démarrage : échantillonner selon les biomes et précharger les références des secteurs proches.
Les coordonnées de placement sont dans le repère monde COL (Y vertical, mètres), yaw en radians, height en mètres. Utiliser une échelle correspondant à la réalité après inspection. Les bounds du manifeste sont indicatives, surtout pour les skins.

## Tests attendus de Codex

Lancer les tests existants de COL, ajouter tests unitaires de placement et de seed + tests navigateur pour la présence d'assets et les budgets. Vérifier le build Vite/GitHub Pages. Les assets et le guide sont livrés sans modification du dépôt : ce travail doit faire l'objet d'une intégration locale et d'une revue par l'utilisateur.
