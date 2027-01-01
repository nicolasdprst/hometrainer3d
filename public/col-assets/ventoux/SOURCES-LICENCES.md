# Sources et réutilisation

Téléchargement depuis les services ouverts de la Géoplateforme le 31 décembre 2026. **IGN, BD TOPO®, RGE ALTI® et BD ORTHO® — Licence Ouverte / Open Licence 2.0.** Indiquer la source, la date d'obtention/version et les modifications dans les crédits de COL et avec toute redistribution. Licence : https://www.etalab.gouv.fr/licence-ouverte-open-licence/

## Route

- Données vectorielles IGN BD TOPO® : https://www.data.gouv.fr/datasets/bd-topo-r
- Documentation navigation : https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/calcul-itineraire/
- Version de la ressource renvoyée par l'API : `2026-12-31`, `bdtopo-osrm`. Requête route : https://data.geopf.fr/navigation/itineraire?resource=bdtopo-osrm&start=5.181135,44.125147&end=5.27712,44.173498&intermediates=5.216079,44.122206&profile=car&optimization=fastest&geometryFormat=geojson&getSteps=false&distanceUnit=meter&crs=EPSG:4326
- Dernier raccord à l'aire piétonnisée de l'arrivée virtuelle (profil piéton, environ 140 m, chevauchement supprimé) : https://data.geopf.fr/navigation/itineraire?resource=bdtopo-osrm&start=5.277116,44.173516&end=5.278367,44.174283&profile=pedestrian&optimization=shortest&geometryFormat=geojson&getSteps=false&distanceUnit=meter&crs=EPSG:4326
- Route principale : D974 par Bédoin et Chalet Reynard. Contrôle de cohérence avec le parcours touristique (distance et profil, pas de trace copiée) : https://www.provence-a-velo.fr/equipements/mont-ventoux/a-ascension-du-mont-ventoux-depuis-bedoin/provence-5361302-1.html

## Profil et relief

- RGE ALTI® : https://www.data.gouv.fr/datasets/rge-alti-r
- API calc altitude : https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json (ressource `ign_rge_alti_wld`, zonly=true; échantillons tous les 25 m + arrivée). Documentation : https://ignf.github.io/cartes.gouv.fr-documentation/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/calcul-altimetrique/
- MNT Float32 WMS : https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=normal&CRS=EPSG:2154&BBOX=872000,6335000,888000,6346800&WIDTH=1600&HEIGHT=1180&FORMAT=image/tiff
- Modifications : géoréférencement de la réponse TIFF d'après sa bbox de requête ; valeurs du MNT conservées en GeoTIFF et quantifiées au décimètre en UInt16 ; altitude du tracé légèrement lissée pour le jeu, densification 5 m, projection Lambert-93 et origine relative au départ, calcul du profil/diagnostic.

## Photographie aérienne

- BD ORTHO® : https://www.data.gouv.fr/datasets/referentiel-a-grande-echelle-rge ; https://ecologie.data.gouv.fr/datasets/bd-ortho-r
- Requête WMS : https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=normal&CRS=EPSG:2154&BBOX=872000,6335000,888000,6346800&WIDTH=3200&HEIGHT=2360&FORMAT=image/jpeg
- Image téléchargée telle que produite par WMS, à 5 m/pixel. La date de prise de vue exacte n'est pas établie par ces métadonnées ; la date de récupération est le 31/12/2026.

Mention d'attribution conseillée : « Données géographiques : IGN – BD TOPO®, RGE ALTI®, BD ORTHO®, Géoplateforme, 31/12/2026, Licence Ouverte 2.0. Adaptations et rendu : COL. »

La représentation du parcours de jeu n'est ni une carte de navigation ni une certification de cyclabilité réelle (la route est soumise à des fermetures et l'arrivée virtuelle emprunte une portion piétonne). Les autres décors et modèles 3D ne sont pas inclus ; leur licence devra être vérifiée séparément.
