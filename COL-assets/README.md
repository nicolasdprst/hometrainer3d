# COL. — Environment Asset Pack

Kit autonome pour le projet https://github.com/nicolasdprst/hometrainer3d.
Aucune modification du dépôt n'a été effectuée. Sélection en style low-poly cohérent, ciblée sur les routes de campagne, montagne et littoral. Les modèles ne sont pas photoréalistes.

## Contenu

- 99 modèles GLB : 32 végétation, 10 agriculture, 10 animaux, 12 spectateurs, 17 bâtiments et accessoires ruraux, 18 objets routiers.
- 29 variantes LOD1 statiques, soit 128 fichiers GLB au total. Les versions originales sont conservées pour comparer les rendus.
- Les 10 animaux ont des clips intégrés (repos, marche, et selon espèce alimentation, galop, saut). Voir leurs noms exacts dans le manifeste.
- Les 12 spectateurs sont **riggés** (skinning), mais leurs GLB téléchargés **ne contiennent pas de clips**. Ils ne sont pas des animations de foule prêtes à jouer.
- Aucun modèle payant ou sous licence interdisant la redistribution. Toutes les sources retenues sont CC0.
- Les textures référencées par les GLB Kenney ont été intégrées aux fichiers GLB. Aucun décodeur Draco / Meshopt n'est nécessaire pour cette livraison.
- `manifest.json` inventorie chaque asset, sa provenance, son empreinte, les triangles, les clips, les LOD, les dimensions sources et les biomes suggérés.
- `integration/GUIDE_CODEX.md` : plan technique intégrable à l'architecture existante.
- `integration/asset-runtime.js` : exemple Three.js de chargement, instancing statique, normalisation et clone de personnage animé.
- `licenses/` : licences, provenance et liens officiels.

## Installation recommandée

1. Extraire cette archive en dehors du dépôt COL.
2. Copier **assets/** et **manifest.json** dans `public/col-assets/` du dépôt en local.
3. Copier les notices de licence dans `public/col-assets/licenses/` (ou un dossier de crédits du projet).
4. Donner le guide à Codex. Lancer d'abord un test dans une zone limitée du parcours existant. Ne pas injecter tous les modèles dans la scène d'un coup.

Les fichiers GLB sont structurellement vérifiés (en-têtes, buffers, références textures internes), les empreintes des fichiers sources sont documentées et les LOD ont été contrôlés par nombre de triangles et comparaison grossière des dimensions. Aucun benchmark WebGL ou validation visuelle n'a été effectué sur COL. Inspecter les modèles et les transitions LOD en jeu avant publication.
