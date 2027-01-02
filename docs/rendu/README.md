# COL. · Rendu des parcours

## Comparer les images

Ouvrir [le comparatif](./index.html) dans un navigateur. Les deux côtés du curseur affichent le même point de vue. Les boutons « Avant » et « Après » donnent accès à l’image entière, puis ramènent le curseur au centre. Les images WebP sont locales, en 1 280 × 720, sans recadrage. Elles restent hors du cache de l’application.

Les 12 premières paires comparent l’habillage de course et la végétation, avec le tableau de bord. Pour permettre la comparaison, les compteurs sont figés, la caméra, le parcours et la météo sont identiques. Les 46 paires d’origine documentent la refonte du paysage sans interface, dont 38 en qualité élevée et 8 en qualité moyenne. La scène « Pluie » se situe après la tombée de la nuit.

## En course

| Repère | Ce que l’on voit |
| --- | --- |
| [Départ](./index.html#course-depart) et [arrivée](./index.html#course-ligne) | Sur les boucles, le damier reste au kilomètre zéro. Le portique de sortie du sas est placé 19 m plus loin pour rester visible au lancement. Les panneaux portent le logo COL. et deux marques imaginées pour le jeu, Silex et Véla. |
| [Entrée](./index.html#course-lavandes) et [sortie des pavés](./index.html#course-sortie) | Les portiques jaunes signalent les pavés. Les arches turquoise annoncent la [terre blanche](./index.html#course-pinede). Les repères suivent les détours sélectionnés. |
| [Montée](./index.html#course-bois) et [peloton](./index.html#course-foret) | Les portiques rouges marquent les côtes soutenues. La Forêt des Lacs compte quatre côtes et le Col des Aiguilles une longue ascension. Les noms des côtes fictives sont propres au jeu. |
| [Mont Ventoux](./index.html#course-pinede-v) | Quatre profils successifs mènent à Saint-Estève, au Chalet Reynard, au col des Tempêtes puis à [l’arrivée au sommet](./index.html#course-ventoux). Chaque passage intermédiaire partage une seule arche entre les deux tronçons. |
| [Côte](./index.html#course-arbustes), [forêt](./index.html#course-erables) et [alpages](./index.html#course-sapins) | Pins à branches fourchues, érables aux couronnes décalées, sapins étagés et jeunes pousses sur les buissons. Le détail des extrémités disparaît avec la distance. |

### Lire la pente

À 90 m de l’entrée, la carte surligne le tronçon. Le panneau de droite annonce sa longueur restante, sa pente moyenne et la pente des 100 prochains mètres, limitée à la portion restante en fin de secteur. Avant l’arche, « Début » désigne les 100 premiers mètres. La grande valeur sous la carte indique toujours la pente instantanée du vélo. Les quatre chiffres colorés sous la courbe sont les moyennes par quart de distance.

Le panneau sur l’accotement présente la longueur, le profil et la pente maximale sur une fenêtre de 100 m, évaluée tous les 5 m. Le profil provient du tracé de la simulation. Les limites des côtes fictives suivent les changements de signe de la pente, avec au moins 300 m, 18 m de dénivelé et 2 % de pente moyenne.

Ces captures utilisent les données d’une sortie en mode démo à 220 W, y compris le temps et la météo simulés.

[Panneau d’approche](./demo/approche.webp) · [Côte du Belvédère](./demo/bois.webp) · [Pavés de nuit](./demo/lavandes.webp) · [Montée du Ventoux](./demo/pinede-v.webp)

### Coût du décor de course

Les impressions des arches, les drapeaux, les barrières et le profil du panneau partagent une texture par parcours, au maximum 1 024 × 2 048. La nuit, le matériau simule le retour de lumière des encres dans l’axe du vélo. Le tracé du profil et les pentes cumulées sont calculés une fois par secteur. Seuls le curseur, la distance et les indications de pente évoluent dans le panneau.

Sur les douze paires d’images, le décor ajoute de zéro à trois appels de rendu par vue. Le nombre de triangles diminue dans onze vues. Au sommet du Ventoux, l’ajout du public et de l’arrivée le fait passer de 155 274 à 173 072. Dans la forêt à 8,83 km, il passe de 443 006 à 391 586, avec 56 appels dans les deux cas. Ces compteurs décrivent les images fixes en qualité élevée.

Les [mesures en roulant](./mesures-course.json) comparent la révision `180676c`, qui contient déjà les premières arches, à la version avec la nouvelle végétation, les panneaux de profil et la préparation des arbres au départ. Chaque passage comprend 180 images avec 12 bots, en 1 280 × 720 sur le GPU intégré AMD Radeon Graphics, pilote RADV Renoir sous Chrome. Les six passages communs gardent la même position initiale, la même heure et la même résolution de rendu.

| Passage | i/s moy. | Minimum | 1 % bas | ms/image avant → après | Appels GL moy. | Triangles moy. |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Départ · moyenne | 60,0 | 59,5 | 59,5 | 16,67 → 16,67 | 85,9 | 338 888 |
| Forêt · moyenne | 59,0 | 30,0 | 30,0 | 16,67 → 16,94 | 40,0 | 261 745 |
| Lavandes · moyenne | 58,1 | 29,9 | 30,0 | 16,67 → 17,22 | 64,1 | 298 776 |
| Pinède du Ventoux · moyenne | 57,4 | 29,9 | 29,9 | 16,76 → 17,41 | 63,8 | 493 516 |
| Aiguilles · moyenne | 60,0 | 59,5 | 59,5 | 16,67 → 16,67 | 49,4 | 222 642 |
| Corniche · élevée | 58,4 | 29,9 | 29,9 | 16,67 → 17,13 | 88,5 | 390 751 |
| Arrivée du Ventoux · moyenne | 59,3 | 30,0 | 30,0 | — → 16,85 | 62,8 | 285 790 |

Le plus grand écart moyen entre images atteint +3,9 %. La synchronisation à 60 Hz limite cette comparaison. Le temps GPU varie davantage entre les séries. Aux Lavandes, sa médiane passe de 5,42 à 8,85 ms sur cette série, contre 4,77 et 5,13 ms lors de deux passages intermédiaires plus longs. Le worker avait préparé la transition à 3 113 m, franchie en 16,7 ms. Dans la forêt du Ventoux, une mise à jour des tuiles à 8 842 m a coïncidé avec une image de 33,4 ms. Les résultats restent propres à cette machine et à ces séquences courtes.

## Où voir les nouveautés

| Parcours sans détour | Points de repère |
| --- | --- |
| Corniche d’Azur | [Pont suspendu](./index.html#pont) à 728 m, [tunnel](./index.html#tunnel) à 2,66 km, galerie à 4,48 km, deuxième pont à 7,38 km. Lampadaires du village et poteaux dans les vergers. |
| Forêt des Lacs | [Pont à treillis](./index.html#treillis) à 988 m, [viaduc](./index.html#viaduc) à 3,29 km, tunnel à 6,50 km. |
| Col des Aiguilles | Tunnel à 631 m, [arc en acier](./index.html#arc) à 3,23 km, [galerie paravalanche](./index.html#galerie) à 5,73 km. |
| Mont Ventoux | [Bédoin](./index.html#bedoin), vignes et cyprès, pinède de Saint-Estève, [pierriers](./index.html#ventoux), [observatoire](./index.html#observatoire). |

Les ouvrages se repositionnent sur les points de contrôle de la Corniche selon les détours choisis. Le [tunnel des Gorges](./index.html#defile) apparaît à 9,03 km avec les quatre variantes actives. Les aménagements du Ventoux sont des évocations graphiques. Les altitudes et les pentes qui pilotent le vélo proviennent du tracé mesuré.

Les tabliers et les voûtes suivent les mêmes points que le bitume. Les lampes éclairent la route par interpolation de deux canaux de couleur de sommet. Le couvert atténue les précipitations et adapte la lumière sur le joueur et les bots. Les câbles, les poteaux, les arrêts de bus et la signalétique réutilisent les lots de mobilier. Les oiseaux sont animés dans le lot des spectateurs. Les herbes des parcours fictifs rejoignent les lots de végétation et leurs distances de détail. Le Ventoux utilise un lot d’accotements par tronçon de 120 m proche de la caméra.

## Choix de rendu

Les premiers essais sur la Corniche ont montré que les plantes, le bois et la roche partageaient la même réponse à la lumière dans le maillage de secteur. Dans le lointain, des sommets aplatis et des bandes verticales dans les Alpes rendaient les distances difficiles à lire. La refonte conserve les modèles et les caméras. Les nouveaux ouvrages aménagent localement les abords du tracé.

Le bitume, les pavés et les pistes calcaires retrouvent leur grain d’origine dans les textures générées au chargement. Sur les talus et les sols du Ventoux, deux canaux de la texture de bruit partagée dessinent les mottes et les grains de sable. Ce détail s’atténue entre 8 et 40 m. En qualité élevée, le microrelief réagit aussi à la direction de la lumière.

- **Lumière.** Un soleil chaud projette l’unique carte d’ombres PCF. Une seconde direction diffuse, plus froide, et un éclairage hémisphérique différencient les faces dans l’ombre. La lumière rasante souligne les silhouettes selon la normale, la direction du regard et la visibilité du soleil. Les hautes lumières du casque et du cadre suivent le reflet du ciel. Le cuissard et le maillot restent mats.
- **Couleurs.** Les palettes de [palettes.js](../../src/world/palettes.js) réunissent calcaire, sauge et crépis de la côte, champs dorés et érables des zones rurales, conifères et ardoises bleues des cols. Les versants changent de teinte avec la pente, l’altitude et la lumière. Au Ventoux, la luminance de l’orthophoto guide les masses de couleur végétales et minérales. La distance à la route pilote le raccord des talus.
- **Végétation.** Le lot de secteur reçoit un octet par sommet qui distingue sol, pierre, bois, feuilles et amplitude de flexion. Les ombres au pied des arbres, des maisons et des rochers sont approximées sur les sommets du sol. Le vent utilise la même fonction de déformation, la même horloge et la même position d’observateur pour le rendu et la profondeur. Les volumes de visibilité sont élargis de 13 cm pour les plantes. Les congères restent immobiles.
- **Profondeur.** Le panorama précalculé superpose quatre chaînes de relief. Les éclaircies, nuages, brume, précipitations et teintes des surfaces suivent l’horloge météo de la sortie. La surface de l’eau combine Fresnel, petites crêtes, reflet solaire et distance estimée au rivage. La position des berges vient des mêmes bandes que le terrain. Le profil élevé ajoute le reflet déformé du panorama et l’écume.
- **Finition.** Les essais d’ACES et d’AgX sur le village, la pluie et les cols ont respectivement assombri la scène pluvieuse et atténué les couleurs des façades. La compression retenue agit sur les hautes lumières en espace linéaire avant la conversion sRGB de Three.js. Le ciel et l’eau ont leur propre sortie sRGB. Les halos se calculent autour des sources dans les shaders. Ce choix conserve le MSAA natif, sans cible HDR, bloom plein écran ni SSAO.
- **Ancrage.** Une seule texture d’ombre de contact contient les empreintes des acteurs et les deux contacts des pneus. L’empreinte des vélos est partagée par le joueur et le pool des bots. Les ombres solaires sont recentrées par pas d’un texel et s’estompent en bord de carte.

## Réglages existants

| Réglage dans COL. | Moyenne · performance | Élevée · qualité |
| --- | --- | --- |
| Budget maximal de rendu | 1,25 mégapixel | 2,4 mégapixels |
| Ombre PCF | 1 024² sur 36 m | 1 792² sur 44 m, 1 536² en forêt |
| Matières | Couleurs de sommets, grain du sol, lumière enveloppante, liseré, halo local | Microrelief proche, nuages enrichis, vent, reflets et écume |
| Précipitations instanciées | 2 400 | 4 200 |

La résolution s’adapte de 75 à 100 % sur chaque axe, sur tous les parcours. Une fenêtre est de 120 images, ou 40 pour les tuiles du Ventoux. Au-dessus de 20 ms de moyenne elle descend de dix points, sous 17 ms elle remonte de cinq points. Les à-coups isolés sont plafonnés. Si une remontée provoque immédiatement une surcharge, le moteur diffère la suivante. Le nombre de bots, la physique, le pas de simulation et le contenu du HUD restent indépendants de ce réglage.

## Mesures sur GPU intégré

### Vérification après le retour du grain

Sur les 46 vues, les compteurs d’appels de rendu, de triangles, de géométries et de textures restent identiques à ceux de la version lissée. Trois essais courts de 180 images avec 12 bots en 1 280 × 720 donnent les résultats suivants sur le même Ryzen 5 5500U.

| Passage | Qualité | i/s moyennes | Minimum | 1 % bas | Temps moyen, ms | GPU médian, ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Ventoux, 19 km](./index.html#medium-ventoux) | Moyenne | 59,7 | 29,9 | 39,8 | 16,76 | 4,64 |
| [Piste des blés, 6,11 km](./index.html#medium-bles) | Moyenne | 60,0 | 59,5 | 59,5 | 16,67 | 5,87 |
| [Corniche, 42 m](./index.html#corniche) | Élevée | 60,0 | 59,5 | 59,5 | 16,67 | 7,55 |

### Comparaison initiale de la refonte avant le rétablissement du grain

Chrome sous Linux utilisait le GPU intégré d’un Ryzen 5 5500U, via ANGLE et Vulkan, pilote RADV RENOIR. Aucun résultat n’est extrapolé à la Radeon 780M. La référence est la copie locale du projet prise avant les changements de rendu, avec les mêmes données du Ventoux et les mêmes scripts de mesure. Chaque flèche va de l’ancien rendu au nouveau. M désigne la qualité moyenne et É la qualité élevée.

Les deux versions suivent la même trajectoire à 220 W, caméra de poursuite, 12 bots et résolution de dessin confirmée à 1 280 × 720. La simulation et le dessin avancent de 1/60 s par image, ce qui maintient la résolution fixe. L’interface de course est actualisée toutes les six images. Après chargement et 28 images de chauffe, chaque essai mesure 360 images, soit six secondes simulées. Les mesures de cadence incluent la synchronisation verticale du navigateur à 60 Hz. Elles décrivent ces passages courts sur cette machine.

En qualité moyenne, les sept passages principaux terminent entre **59,7 et 60,0 i/s**. Le temps moyen entre images varie de −0,5 à +0,5 % par rapport à la référence. À 19 km sur le Ventoux, la médiane GPU passe de 4,55 à 4,70 ms et le p95 de 5,27 à 9,39 ms. Sur les Lavandes, la médiane GPU monte de 12,1 %, le p95 baisse de 32,0 %. L’image la plus lente de la Corniche prend 50 ms, sans compilation de programme ni changement de secteur à cet instant. Les résultats ne garantissent pas 60 i/s en continu.

En qualité élevée, le coût GPU médian augmente notamment au bord du lac (+16,5 %) et dans le peloton (+13,3 %). Le vent cohérent avec les ombres, les reflets du relief et le détail rapproché sont réservés à ce profil.

| Scène | i/s moy. | Minimum | 1 % bas | ms/image | GPU p50, ms | GPU p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Corniche · M | 60,0 → 59,7 | 59,5 → 20,0 | 59,5 → 39,8 | 16,67 → 16,76 | 5,84 → 5,99 | 6,84 → 7,77 |
| Lac · M | 60,0 → 60,0 | 59,5 → 59,5 | 59,5 → 59,5 | 16,67 → 16,67 | 5,14 → 5,07 | 5,86 → 5,94 |
| Alpages · M | 60,0 → 60,0 | 59,5 → 59,5 | 59,5 → 59,5 | 16,67 → 16,67 | 5,06 → 4,92 | 5,69 → 5,40 |
| Ferme · M | 59,8 → 60,0 | 29,9 → 59,5 | 47,7 → 59,5 | 16,71 → 16,67 | 6,22 → 5,97 | 6,75 → 7,55 |
| Lavandes · M | 59,7 → 60,0 | 29,9 → 59,5 | 39,9 → 59,5 | 16,76 → 16,67 | 7,21 → 8,08 | 12,74 → 8,66 |
| Ventoux · M | 60,0 → 59,8 | 59,5 → 30,0 | 59,5 → 47,8 | 16,67 → 16,71 | 4,55 → 4,70 | 5,27 → 9,39 |
| Peloton · M | 60,0 → 59,7 | 59,5 → 30,0 | 59,5 → 39,9 | 16,67 → 16,76 | 6,34 → 5,83 | 7,37 → 7,70 |
| Corniche · É | 59,2 → 60,0 | 29,9 → 59,5 | 30,0 → 59,5 | 16,90 → 16,67 | 7,25 → 7,84 | 11,78 → 9,94 |
| Lac · É | 59,8 → 59,3 | 30,0 → 29,9 | 47,8 → 30,0 | 16,71 → 16,85 | 6,49 → 7,56 | 7,84 → 12,44 |
| Alpages · É | 60,0 → 60,0 | 59,5 → 59,5 | 59,5 → 59,5 | 16,67 → 16,67 | 6,17 → 6,56 | 6,95 → 7,19 |
| Peloton · É | 59,8 → 60,0 | 30,0 → 59,5 | 47,8 → 59,5 | 16,71 → 16,67 | 7,38 → 8,36 | 8,70 → 9,42 |

Les temps GPU proviennent de requêtes WebGL asynchrones. Le p95 est le seuil sous lequel passent 95 % des mesures. Le minimum en images par seconde dépend de l’image la plus lente. La colonne « 1 % bas » est l’inverse du temps moyen des quatre images les plus lentes de chaque trajet.

### Charge de rendu et mémoire

| Scène | Appels GL | Triangles | CPU p95, ms | Géométries | Textures | Programmes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Corniche · M | 71,8 → 73,3 | 270 754 → 287 946 | 4,50 → 7,20 | 65 → 65 | 17 → 18 | 22 → 22 |
| Lac · M | 38,4 → 39,0 | 197 181 → 197 010 | 4,00 → 4,40 | 33 → 30 | 15 → 16 | 17 → 17 |
| Alpages · M | 48,7 → 48,5 | 225 972 → 226 098 | 3,40 → 3,50 | 40 → 37 | 15 → 15 | 16 → 16 |
| Ferme · M | 65,8 → 65,0 | 226 001 → 231 786 | 4,40 → 5,00 | 62 → 58 | 17 → 18 | 23 → 22 |
| Lavandes · M | 56,7 → 57,8 | 386 376 → 334 505 | 4,20 → 3,80 | 50 → 47 | 17 → 18 | 19 → 18 |
| Ventoux · M | 61,9 → 63,8 | 290 377 → 302 123 | 4,40 → 5,40 | 61 → 57 | 19 → 20 | 20 → 19 |
| Peloton · M | 93,5 → 91,5 | 386 660 → 388 110 | 6,30 → 6,60 | 75 → 61 | 25 → 26 | 20 → 20 |
| Corniche · É | 81,4 → 82,4 | 378 776 → 393 334 | 7,00 → 5,20 | 78 → 76 | 18 → 19 | 29 → 27 |
| Lac · É | 45,1 → 45,2 | 295 042 → 279 959 | 3,90 → 4,80 | 38 → 35 | 15 → 16 | 20 → 18 |
| Alpages · É | 53,9 → 53,6 | 242 193 → 241 417 | 3,20 → 3,40 | 45 → 42 | 15 → 15 | 19 → 17 |
| Peloton · É | 99,3 → 97,0 | 450 547 → 448 743 | 5,90 → 5,70 | 82 → 68 | 25 → 26 | 22 → 23 |

Les appels et les triangles sont des moyennes par image, ombres comprises. Les compteurs de géométries, textures et programmes sont ceux de Three.js en fin de séquence. La mémoire vidéo totale en octets est inaccessible dans ce contexte WebGL. La carte des berges en R8 consomme environ 1,33 Mio avec ses mipmaps sur les deux parcours avec eau. Sur le Ventoux, une texture procédurale RGBA de 512² pixels, soit environ 1,33 Mio avec ses mipmaps, décrit les éclats de roche. L’attribut de végétation coûte un octet par sommet du lot concerné. Le test de fermeture contrôle le retour à zéro des compteurs de textures et de géométries après destruction du moteur.

### Chargement des secteurs

- **Avant** · Le worker avait préparé 12 des 12 changements de secteur observés. Au franchissement, le maximum atteint 14,10 ms de soumission CPU et 33,30 ms entre images. Les 4 mises à jour du Ventoux, gérées par son système de tuiles, prennent au maximum 10,10 ms côté CPU.
- **Après** · Le worker avait préparé 12 des 12 changements de secteur observés. Au franchissement, le maximum atteint 9,70 ms de soumission CPU et 16,80 ms entre images. Les 4 mises à jour du Ventoux, gérées par son système de tuiles, prennent au maximum 8,70 ms côté CPU.

### Coût des nouveaux aménagements

Cette comparaison isole la seconde étape. À gauche, la lumière et les matériaux avaient déjà été remaniés. À droite, les ouvrages, l’éclairage local, les sols retravaillés et les touffes d’herbe sont actifs. Les deux séries utilisent le profil moyen.

| Scène | i/s moy. | ms/image | GPU p50, ms | Appels GL | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pont de la Corniche | 60,0 → 59,7 | 16,67 → 16,76 | 5,99 → 4,87 | 62,0 → 56,7 | 190 968 → 180 340 |
| Tunnel de la Corniche | 59,7 → 59,3 | 16,76 → 16,85 | 5,51 → 5,66 | 62,9 → 59,9 | 225 207 → 205 718 |
| Pont du lac | 60,0 → 53,3 | 16,67 → 18,75 | 5,07 → 6,26 | 42,0 → 40,3 | 204 318 → 176 321 |
| Galerie alpine | 60,0 → 59,8 | 16,67 → 16,71 | 3,98 → 4,39 | 47,7 → 47,7 | 175 251 → 169 587 |
| Bédoin | 60,0 → 59,5 | 16,67 → 16,80 | 4,19 → 5,84 | 59,7 → 61,4 | 254 050 → 271 423 |

Le passage sur le pont du lac a coïncidé avec un pic de pression mémoire du système, un démarrage de 20,9 s et une image de 400 ms. La répétition à paramètres identiques a donné **60,0 i/s**, 16,67 ms par image et 4,42 ms de médiane GPU, avec les mêmes 176 321 triangles. Le premier passage reste dans le tableau. La répétition à Bédoin a confirmé 59,5 i/s et 5,72 ms de médiane GPU. Les nouveaux accotements du Ventoux entraînent environ deux appels supplémentaires par image dans cette zone.

### Mesures intermédiaires hors synchronisation verticale

Avant l’ajout des ouvrages et de l’herbe, une expérience complémentaire a forcé une lecture de pixel après chaque image. Elle inclut la simulation, les commandes WebGL, le calcul du GPU et le retour du pixel au CPU. Ce surcoût sert au diagnostic, hors boucle normale du jeu. Les Lavandes sont parcourues trois fois pour contrôler la variabilité.

| Scène | Avant, ms | Après, ms | Écart |
| --- | ---: | ---: | ---: |
| Corniche · M | 10,44 | 9,89 | −5,3 % |
| Lac · M | 8,95 | 8,83 | −1,3 % |
| Lavandes · M | 13,83 | 12,29 | −11,1 % |
| Lac · É | 10,56 | 11,34 | +7,4 % |

### Contrôle de reproductibilité

Sur le premier passage de la version intermédiaire, la Corniche, le lac et les alpages ont fourni respectivement 37,4, 44,1, 41,9 i/s avec plusieurs intervalles de 33 à 67 ms. La cause exacte reste indéterminée. Les trois répétitions immédiates ont retrouvé 60 i/s sur les deux versions. Le tableau principal compare les séries complètes de la version initiale et du jeu terminé. Le fichier [mesures.json](./mesures.json) conserve les deux passages, les événements de chargement, les temps de lancement et les paramètres des 46 paires de captures.

## Validation

Les tests Node couvrent notamment l’ascension complète, l’aspiration, les bots, les entraînements, la météo, la géométrie des secteurs, les marges du vent et la résolution dynamique. Le benchmark de simulation avec 150 bots a mesuré 0,194 ms par pas sur cette machine. Les essais navigateur incluent le chargement du worker et des modèles, le cache hors connexion, le changement de tenue, les différentes caméras et les connexions Bluetooth et FTMS simulées. Aucun home trainer physique ni Radeon 780M n’a été testé.

## Reproduire les essais

Les commandes suivantes s’exécutent à la racine du projet, avec les dépendances installées et Chrome ou le navigateur Chromium de Playwright. Exécuter chaque mesure séparément pour limiter les interférences. Le benchmark affiche le pilote réellement utilisé et la taille du tampon de dessin. Les temps GPU nécessitent l’extension WebGL `EXT_disjoint_timer_query_webgl2`.

```sh
npm test
npm run build
VELOSIM_PREVIEW_PORT=5298 VELOSIM_GPU=vulkan npm run test:browser
node tools/benchmarkPeloton.js

WIDTH=1280 HEIGHT=720 FRAMES=180 npm run benchmark -- \
  0,medium,12,0,0 1,medium,12,110,2500 3,medium,12,0,3090 \
  4,medium,12,0,8830 2,medium,12,0,1345 0,high,12,0,42 4,medium,12,0,21244

WIDTH=1280 HEIGHT=720 FRAMES=360 npm run benchmark -- \
  0,medium,12,0,42 1,medium,12,110,1150 2,medium,12,0,1345 \
  0,medium,12,0,356 3,medium,12,0,3420 4,medium,12,0,19000 \
  0,high,12,0,42 1,high,12,110,1150 2,high,12,0,1345
PACKED=1 WIDTH=1280 HEIGHT=720 FRAMES=360 npm run benchmark -- \
  0,medium,12,0,561 0,high,12,0,561
WIDTH=1280 HEIGHT=720 FRAMES=360 npm run benchmark -- \
  0,medium,12,0,714 0,medium,12,0,2638 1,medium,12,110,974 \
  2,medium,12,0,5714 4,medium,12,0,105
SYNC=1 WIDTH=1280 HEIGHT=720 FRAMES=240 npm run benchmark -- \
  3,medium,12,0,3420 1,high,12,110,1150 3,medium,12,0,3420 \
  1,medium,12,110,1150 0,medium,12,0,42 3,medium,12,0,3420

node tools/captures.js .local/captures high
node tools/captures.js .local/captures-medium medium \
  corniche peloton foret aiguilles neige lavandes bles ventoux
HUD=compare node tools/captures.js .local/course-fixe high \
  course-depart course-ligne course-arbustes course-lavandes course-sortie course-pinede \
  course-bois course-foret course-erables course-sapins course-pinede-v course-ventoux
HUD=1 node tools/captures.js .local/course-demo high \
  course-approche course-bois course-lavandes course-pinede-v
```

Chaque argument du benchmark regroupe le parcours, la qualité, le nombre de bots, les secondes au départ et la position en mètres. Les parcours 0 à 4 désignent la Corniche, la forêt, le col, la Corniche avec les quatre détours et le Ventoux. Les captures sont des PNG du canevas WebGL ou de la page entière en mode HUD. Chaque ligne de sortie contient la pose, le champ de vision, le parcours et la météo pour vérifier les comparaisons. Les images sont encodées en WebP avec Sharp, qualité 89 à 91.
