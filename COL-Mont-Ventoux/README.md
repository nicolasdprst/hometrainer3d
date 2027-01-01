# COL — Mont Ventoux, montée par Bédoin

Pack de données géographiques **réelles**, préparé le 31/12/2026 à partir de la Géoplateforme IGN. Premier parcours réel proposé pour COL. Aucun fichier du dépôt du jeu n'a été modifié.

## Parcours

- Départ : Bédoin (44.125175 N, 5.181148 E), environ 310 m.
- Ascension : versant sud, par la D974, virage de Saint-Estève, Chalet Reynard, col des Tempêtes.
- Arrivée : aire sommitale sur l'ancien accès routier (44.174284 N, 5.278367 E), 1 898,2 m mesurés. Les derniers ~140 m sont une liaison calculée avec le profil piéton IGN sur l'aire sommitale, dans le but de créer une ligne d'arrivée virtuelle ; ce n'est pas une prescription pour rouler réellement dans la zone piétonnisée.
- **Point à point, pas une boucle** ; distance horizontale géodésique 21 292,08 m ; D+ brut 1 598,22 m ; D+ lissé 1 588,54 m ; pente moyenne nette 7,46 %. La longueur exacte dépend des points de départ/arrivée retenus (le circuit touristique de référence publié est de 21,44 km, 1 589 m D+). Le sommet naturel culminant ne se trouve pas sur la chaussée.

## Contenu

| Fichier | Utilité |
|---|---|
| `route.json` | Données runtime : 4 827 points densifiés (pas maximal 5 m), coordonnées métriques x/y/z, distance, altitude, pente 100 m, latitude/longitude, marqueurs. |
| `terrain-height.u16le` | MNT de 1 600 × 1 180 échantillons, 10 m par pixel, valeurs UInt16 little-endian en décimètres d'altitude absolue. |
| `terrain.json` | Dimensions, bbox, origine Lambert-93, axe nord, décodage, correspondance avec la texture. |
| `terrain-ortho.jpg` | Orthophoto IGN RVB de 3 200 × 2 360 pixels (5 m/pixel), exactement alignée au MNT. |
| `terrain-dem.tif` | MNT Float32 GeoTIFF EPSG:2154, pour l'édition dans QGIS ou la fabrication de tuiles. |
| `route.geojson` | Trace GPS originale, altitudes interpolées ; EPSG:4326, [lon,lat,alt]. |
| `route.gpx` | Trace GPS importable par outils cartographiques. |
| `profile.csv` | 853 mesures d'altitude tous les 25 m environ, altitude brute, lissée et pente 100 m ; utile pour ERG, HUD, profil. |
| `apercu-ventoux.png` | Carte et profil de référence ; ne pas utiliser cette image comme modèle 3D. |
| `source-ign.json` | Réponses navigation IGN et échantillons altimétriques d'origine. |
| `manifest.json` | Provenance, tailles, SHA-256. |
| `SOURCES-LICENCES.md` | Sources, licence et attribution. |
| `PROMPT-CODEX.md` | Brief d'intégration et critères d'acceptation. |
| `integration-example.ts` | Exemple autonome de lecture route/terrain, interpolation en distance et échantillonnage bilinéaire. Adapter aux modules COL existants. |

## Convention de coordonnées

Le jeu utilise l'origine au départ (E/N Lambert-93 en mètres et altitude du départ 309,69 m). Toutes les données runtime partagent la même origine :

```
x = easting - origin.eastingM
y = elevation_absolue - origin.elevationM
z = origin.northingM - northing
```

Système main droite, Y vers le haut, X vers l'est, Z vers le sud. Ne pas inverser à nouveau le Z. La géométrie de route est une polyligne ouverte, ordonnée du départ vers l'arrivée. Le premier point est (0,0,0), le dernier n'est pas le premier. `distanceM` correspond à la distance horizontale le long de la route (pour le moteur de cyclisme) et ne doit pas être remplacée arbitrairement par un paramètre normalisé de spline. `points` est un tableau de tuples dont l'ordre est décrit dans `columns` : `distanceM, x, y, z, altitudeM, gradePct, lon, lat`. Les coordonnées x/y/z sont en mètres physiques, pas en kilomètres.

MNT : bbox EPSG:2154 `[872000, 6335000, 888000, 6346800]`, soit 16 000 m × 11 800 m. Le pixel [row,col] (en partant de 0) est centré à E = 872000 + 10*(col+0,5), N = 6346800 - 10*(row+0,5). Le fichier UInt16 contient un entier par pixel en ordre ligne-major ; altitude = entier * 0,1 m. La texture aérienne couvre la même bbox ; aligner ses UV sur ces limites. Pixel row0 = nord. La texture est en sRGB. Pour Three.js et une texture image classique avec flipY=true : `u=(E-west)/(east-west)`, `v=(N-south)/(north-south)`. Vérifier l'orientation avec l'aperçu.

## Rendu, physique et optimisation

- Conserver la vraie géométrie des virages. Une interpolation linéaire par distance donne exactement nos données ; si COL applique un lissage supplémentaire, contraindre le déplacement horizontal près du tracé et recalculer la longueur seulement si nécessaire. Pas de CatmullRom fermée.
- `y` utilise une interpolation d'altitudes IGN lissées légèrement (médiane 3 puis gaussienne sigma 25 m, extrémités conservées). Le profil et l'aperçu exploitent cette mesure, pas un relief procédural. `gradePct` est une pente nette sur fenêtre d'environ 100 m pour stabiliser la physique de résistance, par rapport aux distances horizontales.
- La chaussée est à générer sous forme de ruban 3D de largeur initiale **estimée** 6,5 m, bords et marquages indépendants. Cette largeur n'a pas été mesurée : exposer un paramètre. Bâtir la route avec la vraie direction locale et des raccords propres en lacets ; ni découpe brutale, ni dévers arbitraire, ni pente visuelle incohérente. Laisser une petite marge au-dessus du MNT si nécessaire, ou adapter l'assiette du terrain à proximité du ruban. Le relief de 10 m est excellent pour le massif et insuffisant pour la microgéométrie de l'accotement.
- `terrain-height.u16le` représente ~1,89 million de hauteurs, **ne pas créer 1,89 million de sommets permanents**. Construire des tuiles par chunks, LODs 10/20/40/80 m (voire plus loin), skirts ou transitions pour les coutures, frustum culling, streaming autour du joueur. Un mesh proche de la route peut sub-échantillonner le MNT et conformer sa surface à la chaussée. Utiliser l'orthophoto exclusivement comme texture du terrain à moyenne/grande distance et pas comme texture de l'asphalte. Affiner près de la caméra via matériaux projetés (sol, cailloux, herbe), végétation instanciée et assets existants.
- Parcours visuel : village/vignobles et campagne au départ ; forêt dense et sinuosités dès Saint-Estève ; forêt clairsemée au Chalet Reynard ; paysage minéral clair, rochers, observatoire et panorama sur les derniers kilomètres. Le modèle du massif et les couleurs vues de haut sont réels ; les bâtiments, végétaux individuels, mobilier et observatoire doivent être ajoutés par COL (assets existants, modèles originaux ou données libres attribuées), pas inclus comme meshes photoréalistes dans ce pack.
- Physique : utiliser une seule distance de progression monotone au sein d'une sortie, mettre la résistance à jour avec la pente, limiter à `[0, lengthM]` et conserver les positions latérales. Aucune opération modulo sur un parcours ouvert. IA/coureurs, aspiration et caméras doivent utiliser le même axe longitudinal ; ne pas téléporter les bots de l'arrivée au départ.
- Pas d'appel réseau aux services IGN durant une session. Mettre les données statiques dans les assets et les charger paresseusement. Le code `integration-example.ts` fournit une base d'échantillonnage ; il ne remplace pas l'audit du projet existant.
