# Corniche d’Azur · revue graphique

[Ouvrir les dix comparaisons avant/après](index.html) dans un navigateur local. Les captures WebGL à 960 × 540 en qualité haute couvrent plusieurs angles, en poursuite et en vue latérale. La référence est le rendu du commit `cccca51`.

## Observations et corrections

- À 64 m, des fanions signalent la zone sportive. Les groupes de spectateurs gardent leurs poses animées. Leurs ombres de contact suivent les personnages réutilisés.
- Entre 270 et 413 m, les versants clairsemés et les alignements réguliers laissaient les fermes isolées. Le relief et la proximité des criques modulent les bosquets. Les cyprès, agrumes, murets et lavandes organisent les parcelles autour des bâtiments. Les pins dégagent des vues sur la mer.
- À 359 m, les reflets métalliques sur les animaux ont motivé un minimum de rugosité dans le shader des personnages et animaux. Le test vérifie le mouvement de la tête et le geste des spectateurs.
- À 540 m, le terrain masquait une partie du bâtiment. Les abords du village sont aplanis et les entrées orientées vers la route. Les plantations suivent les triangles de la pente. La vérification visuelle porte sur les vues échantillonnées, sans garantie pour chaque instance du circuit.
- L’import supprimait les UV et remplaçait les matériaux par un matériau partagé. Les GLB retenus sont en aplats, avec des paramètres PBR compatibles entre primitives d’un même fichier. Le chargeur clone le matériau du fichier, conserve UV et normales, applique les matrices de scène aux parties rigides et normalise la hauteur depuis la base du modèle. La fusion actuelle suppose toujours cette compatibilité. Un modèle à plusieurs textures distinctes nécessiterait des lots séparés.
- L’étalonnage et les détails de surface sont partagés avec les autres circuits. La composition des biomes et la résolution dynamique concernent la Corniche. La résolution varie de 75 à 100 % du profil par fenêtres de 120 échantillons, sans toucher à la simulation.

## Publication et chargement

Contrôle HTTP de [GitHub Pages](https://nicolasdprst.github.io/hometrainer3d/) et du [manifeste](https://nicolasdprst.github.io/hometrainer3d/col-assets/manifest.json) après publication de la référence. Les 19 fichiers GLB publiés répondaient en HTTP 200 avec un contenu identique à la référence. Le build local intègre aussi `Orange_4` et `Plant_1`. Les empreintes SHA-256 des 21 fichiers de production locaux correspondent au nouveau manifeste (15 modèles, 6 variantes LOD). La nouvelle version reste à publier.

Les secteurs sont toujours produits dans le worker. Le chargement à la demande garde le décor procédural pendant le transfert. Les tests navigateur couvrent le repli sans manifeste, le cache hors ligne, l’instancing du blé, le changement de LOD avec hystérésis, la réutilisation au tour suivant, la résolution adaptative et la libération WebGL.

## Validation

Tests unitaires et build réussis. Les sept scénarios Playwright de rendu et d’environnement passent. Les ports locaux ont été décalés pour éviter un conflit. La suite complète a rencontré des sélecteurs obsolètes et une adresse Bluetooth simulée incorrecte. Un second passage sur une copie de travail adaptée au peloton automatique et à l’adresse simulée donne 12 succès sur 14. Les deux échecs concernent le bouton « Annuler » attendu en sortie et le bouton de démarrage partiellement visible à 844 × 390. Aucune modification du parcours d’interface, du Bluetooth ou de la physique.

## Mesures

Chrome, WebGL 2, ANGLE SwiftShader, ciel dégagé, 12 cyclistes simulés. Le banc fixe le pas de simulation à 1/60 s. Les intervalles entre images sont mesurés avec requestAnimationFrame et le temps CPU couvre la simulation et la soumission du rendu. Le compteur GPU est indisponible. Le rendu logiciel et les séries courtes permettent de comparer les budgets de scène mais ne valident pas 60 i/s sur un GPU intermédiaire.

```sh
SOFTWARE=1 WIDTH=1920 HEIGHT=1080 FRAMES=16 node tools/benchmark.js 0,high,4,0,42 0,high,4,0,356
SOFTWARE=1 WIDTH=640 HEIGHT=400 FRAMES=24 node tools/benchmark.js 0,high,4,0,42 0,high,4,0,356 0,high,4,0,406 0,medium,4,0,356
# Pour la validation matérielle, vérifier le GPU annoncé en première ligne.
WIDTH=1920 HEIGHT=1080 FRAMES=600 node tools/benchmark.js 0,high,4,0,42 0,high,4,0,356 0,high,4,0,406
```

### 1920 × 1080 · 16 images

| Étape | m | Qualité | Prêt (ms) | Appels | Triangles | GLB en cache | CPU médiane / p95 (ms) | Image médiane / p95 (ms) | i/s |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Référence | 42 | Haute | 3415 | 87 | 474566 | 3 | 4,6 / 6,7 | 1100 / 1266,6 | 0,9 |
| Référence | 356 | Haute | 2603 | 76 | 334915 | 8 | 6 / 24,8 | 1066,7 / 1266,6 | 0,9 |
| Final | 42 | Haute | 3628 | 91 | 472878 | 3 | 4,1 / 5,7 | 983,3 / 1016,6 | 1 |
| Final | 356 | Haute | 2582 | 84 | 352517 | 8 | 4,6 / 6,7 | 866,7 / 900 | 1,1 |

### 640 × 400 · 24 images

| Étape | m | Qualité | Prêt (ms) | Appels | Triangles | GLB en cache | CPU médiane / p95 (ms) | Image médiane / p95 (ms) | i/s |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Référence | 42 | Haute | 3178 | 86 | 464828 | 3 | 3,3 / 4,8 | 366,6 / 399,9 | 2,7 |
| Référence | 356 | Haute | 1888 | 76 | 334915 | 8 | 2,7 / 3,4 | 300 / 316,7 | 3,2 |
| Référence | 406 | Haute | 2145 | 73 | 327075 | 8 | 2,3 / 4,6 | 316,6 / 366,7 | 3,1 |
| Référence | 356 | Moyenne | 1923 | 67 | 240884 | 5 | 2,4 / 3,2 | 233,3 / 266,7 | 4,2 |
| Éclairage et matériaux | 42 | Haute | 3968 | 86 | 464828 | 3 | 3,1 / 3,8 | 349,9 / 350,1 | 2,9 |
| Éclairage et matériaux | 356 | Haute | 2024 | 78 | 358947 | 8 | 2,8 / 4,7 | 300,1 / 333,4 | 3,2 |
| Éclairage et matériaux | 406 | Haute | 1950 | 75 | 335191 | 8 | 2,1 / 2,6 | 316,6 / 316,8 | 3,2 |
| Éclairage et matériaux | 356 | Moyenne | 1875 | 67 | 240884 | 5 | 2,2 / 3,4 | 233,3 / 233,4 | 4,4 |
| Biomes | 42 | Haute | 3994 | 90 | 467268 | 3 | 2,8 / 4,8 | 350 / 366,7 | 2,8 |
| Biomes | 356 | Haute | 1958 | 83 | 341685 | 8 | 2,6 / 3,8 | 300 / 316,7 | 3,3 |
| Biomes | 406 | Haute | 1935 | 79 | 332987 | 8 | 2,2 / 3,1 | 316,7 / 350,1 | 3,1 |
| Biomes | 356 | Moyenne | 1846 | 71 | 246770 | 6 | 2,1 / 2,5 | 216,6 / 216,7 | 4,7 |
| Final | 42 | Haute | 3361 | 90 | 463140 | 3 | 3,1 / 4,3 | 333,3 / 350 | 3 |
| Final | 356 | Haute | 2000 | 85 | 354387 | 8 | 2,6 / 4,1 | 300 / 316,6 | 3,3 |
| Final | 406 | Haute | 1928 | 79 | 338213 | 8 | 2,3 / 3,1 | 316,7 / 333,4 | 3,1 |
| Final | 356 | Moyenne | 1890 | 71 | 249676 | 6 | 2 / 3,1 | 216,7 / 233,4 | 4,5 |

En 1080p, les deux points conservent 12 secteurs et 20 textures. À 356 m, les ombres et le nouveau décor coûtent huit appels supplémentaires et environ 5,3 % de triangles en plus. Le temps médian mesuré diminue dans les deux scènes, mais la variabilité de SwiftShader et le faible nombre d’images limitent la portée de cette comparaison. À 42 m, le temps de préparation augmente de 213 ms.

## Transitions en roulant

Les mesures précédentes et la galerie décrivent la refonte avant la correction des transitions. Les nouvelles captures suivent le vélo à [358 m](approche-358.jpg), [365 m](approche-365.jpg) et [379 m](approche-379.jpg).

La bande qui apparaissait sur la chaussée provenait de l’entrée de nouvelles ombres dans la carte directionnelle. Son atténuation est partagée entre les circuits. Sur la Corniche, la végétation et les détails des spectateurs apparaissent progressivement dans les lots existants. Le fondu utilise les échantillons de l’anticrénelage MSAA, avec une trame fixe de secours. Les rangs de cultures entrent dans le champ de vision séparément. La version détaillée des modèles est demandée dès 72 m à l’approche, avant le changement à 42 m. Les deux géométries LOD sont toujours échangées en une image, ce qui peut rester perceptible.

Pour isoler les sauts, la caméra, le soleil et les animations restent fixes tandis que le gestionnaire de secteurs avance de 2,1 m. On compte les pixels dont le canal vert varie de plus de 12 sur 255 à 960 × 540. Le test Playwright reprend le cas à 362 m à 640 × 400. Ces résultats ne mesurent ni la fluidité ni les délais d’une connexion lente.

| Départ (m) | Avant | Après |
|---:|---:|---:|
| 188 | 81 | 0 |
| 285 | 0 | 0 |
| 310 | 316 | 3 |
| 362 | 2 197 | 34 |
| 373 | 212 | 0 |
| 414 | 1 189 | 30 |
| 466 | 643 | 0 |
| 518 | 134 | 0 |
| 570 | 146 | 0 |

### Coût du fondu en 1080p

Même protocole à 16 images en qualité haute, avec les limites du rendu logiciel indiquées plus haut. La trame fixe produisait des pointillés sur les branches devant le ciel. La version MSAA a été retenue pour leur meilleure continuité visuelle.

| Distance | Variante | Appels | Triangles | CPU médian (ms) | Intervalle médian (ms) |
|---:|---|---:|---:|---:|---:|
| 42 m | Avant correction | 91 | 472 878 | 4,1 | 983,3 |
| 42 m | Trame fixe | 91 | 472 878 | 4,9 | 1 033,4 |
| 42 m | MSAA | 91 | 472 878 | 5,3 | 1 049,9 |
| 356 m | Avant correction | 84 | 352 517 | 4,6 | 866,7 |
| 356 m | Trame fixe | 86 | 364 055 | 4,6 | 933,3 |
| 356 m | MSAA | 86 | 364 055 | 4,7 | 966,6 |

Le coût mesuré sous SwiftShader augmente. Le préchargement passe de trois à quatre fichiers en cache à 42 m et reste à huit à 356 m. Le nombre de secteurs et de textures reste identique.
