# Mont Ventoux par Bédoin

Dans Parcours, choisir Réels puis Rouler ici. La sortie se termine à 21 292,08 m sur l’aire sommitale. Le dernier raccord IGN suit environ 140 m de voie piétonne. Le parcours virtuel ne constitue pas un itinéraire de navigation.

## Données

IGN – BD TOPO®, RGE ALTI®, BD ORTHO®, Géoplateforme, 31/12/2026, Licence Ouverte 2.0. COL reprend le tracé projeté et densifié, l’altimétrie lissée et le MNT quantifié du pack, adapte le relief à proximité de la chaussée et ajoute le décor. Voir [les sources et leur licence](../public/col-assets/ventoux/SOURCES-LICENCES.md).

Pour actualiser les fichiers, conserver le pack extrait dans COL-Mont-Ventoux et exécuter `node tools/ventoux.js`. Le script copie les données de jeu dans public/col-assets/ventoux et génère le profil allégé du menu. Les fichiers de travail, dont profile.csv, route.geojson, le GPX et le GeoTIFF, restent hors du build. La luminance de la photo guide la coloration des versants. Le menu utilise une [vue du sommet produite par le moteur](../public/art/mont-ventoux-bedoin-preview.webp), à régénérer avec `npm run previews`. La PWA met en cache les données locales au premier accès. Effectuer un premier lancement connecté avant de rouler hors ligne.

## Paramètres et conventions

- Le catalogue commun de src/simulation/catalog.js conserve les identifiants fictifs. La catégorie pilote les onglets et isLoop le comportement en course. Les 4 827 points sont interpolés par abscisse en mètres. Le y local part de zéro. La physique aérodynamique et le journal utilisent l’altitude absolue. La pente interpolée passe par le pilotage habituel du home-trainer.
- Les écarts sur la montée sont signés sans repli. Les bots démarrent en amont du joueur dans le sens de la montée. Les six premiers sont proches, les autres répartis sur la route. Ils quittent la simulation à l’arrivée. Ride réduit le dernier pas de 1/60 s à la fraction nécessaire au franchissement.
- Dans src/world/mountain.js, heightField lit le MNT entier en mémoire, échantillonne les centres des pixels nord-ouest et interpole les altitudes. L’axe z augmente vers le sud. La coordonnée v de Three.js vaut 1 au nord. Le terrain se raccorde entre 6 et 16 m de l’axe, sous la route de 6,5 m de largeur estimée. Le profil de la route reste intact.
- Mountain.update gère les maillages par tuiles de 120 m, avec des pas de 2, 10 et 20 m et un rayon de 360 à 600 m selon la qualité. Les maillages sortants sont libérés. Le décor réutilise les modèles procéduraux de COL. Les pins lointains ont une géométrie simplifiée. Les placements sont déterministes, avec exclusion autour de tous les segments proches.
- Les rangées de vignes, maisons, pins, rochers, le chalet et la tour représentent les ambiances de la montée. Les positions et volumes des bâtiments restent approximatifs. Le ciel et les horizons sont stylisés. La résolution native du relief est de 10 m et celle de la photo de 5 m.

Le matériau de sol associe la pente, l’altitude locale et la distance à la route pour la transition entre prairies, forêt et pierriers. Les variations fines du relief restent en dehors de l’emprise de la chaussée. [Comparer les vues de la montée](./rendu/index.html#bedoin).

## Vérification

Exécuter `npm test` puis `npx playwright test ventoux.spec.js detours.spec.js renderer.spec.js`. Pour exporter les vues sous /tmp, définir VENTOUX_SHOTS=1. Le test Chrome déplace le cycliste entre les repères pour vérifier le rendu. Le test Node parcourt la montée entière à 250 W sans saut. Une simulation supplémentaire à 250 W avec cinq bots, 75 kg et un vélo de 9 kg a donné 1 h 38 min 44,56 s et 1 588,54 m D+. Le contrôle du maillage proche sur cinq lignes latérales tous les 50 cm n’a détecté aucun point du MNT au-dessus de la chaussée.
