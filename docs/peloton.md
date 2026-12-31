# Rouler en groupe dans COL.

## Diagnostic initial

À 60 Hz, Ride lit la puissance, avance tous les cyclistes puis échantillonne la route et les angles des roues et des pédales. La distance parcourue continue de croître à chaque tour. Les écarts se calculent sur la boucle et le décalage latéral est en mètres sur la normale locale. Les bots existent dès le départ. Le rendu réutilise des modèles par tenue et les estompe près de la caméra et du brouillard.

L'ancien choix de file vérifiait toutes les 240 ms si le joueur se rapprochait de plus de 0,2 m/s, ou produisait 5 W de plus à moins de 3,6 m. L'allègement de la traînée suffisait à remplir la première condition. Le changement de file durait environ 1,8 s et le retour vers la file de départ redevenait possible après 5,5 s. Aucune cible persistante ne retenait le joueur. Le freinage longitudinal intervenait après cette décision. Le rendu reproduisait le déplacement déjà présent dans la simulation.

## Réglages et limites

- `wheels.js` sélectionne une roue à 11 m au plus avec un écart de vitesse maximal de 2,1 m/s. La cible peut rester suivie jusqu'à 16 m. À 10 m/s le freinage protège environ 3,1 m entre les centres des vélos. Le dernier garde-fou borne le déplacement à 2,32 m du centre du vélo précédent. L'aide ne modifie jamais les watts du joueur.
- Le joueur sort pour une forte vitesse de rapprochement ou un effort supérieur de 45 W pendant 350 ms à la fois à la puissance du coureur précédent et à l'effort estimé à découvert. Il faut un couloir disponible. `ride.rider.manualLane` accepte une consigne en mètres entre −2,55 et +2,55, dans la chaussée actuelle de 7,6 m. La valeur `null` réactive le placement automatique.
- `new Ride(route, { body: 75, bike: 9, populationSize: 100, wind: { x: 1, z: 0 } }, source)` définit 100 bots et un vent en m/s dans le repère du monde. Le vent est nul par défaut. Sa projection latérale déplace les sillages. Le modèle ne simule pas de force de vent de face. Les protections se combinent par produit des fractions d'exposition résiduelles et plafonnent à 45 % de la traînée. Ces paramètres de jeu restent à calibrer sur le terrain.
- `tactics.js` gère les objectifs, la réserve anaérobie en joules, la fatigue et les relais. Dans un duo où le joueur suit, le bot peut conserver la tête pour permettre un suivi prolongé. Le groupe est recalculé par proximité sur la boucle. Son identifiant peut changer lorsque l'ordre change.
- `peloton.js` trie les positions et parcourt une fenêtre circulaire de 26 m. Les trois niveaux conservent la physique à 60 Hz. Les bots éloignés réévaluent leur effort toutes les 100 ou 250 ms. Le rendu interpole les positions et espace les poses des squelettes distants à 30 ou 12 Hz.
- Ajouter `?debugPack` à l'URL de la sortie avant de la lancer. La carte place le joueur en orange, la progression vers la droite et les sillages en bleu. Le tableau défilant indique la dernière décision de changement de file. Les temps CPU sont des moyennes par pas depuis le rafraîchissement précédent. Le temps IA inclut indexation, perception, décisions et efforts.

## Vérification

Exécuter `npm test`, puis `npm run test:browser -- tests/browser/peloton.spec.js`. Les cas isolés utilisent une route contrôlée et des profils homogènes. Les essais de population utilisent la Forêt des Lacs. Les effectifs comptent les bots, auxquels s'ajoute le joueur.

Mesure locale avec `node tools/benchmarkPeloton.js`, Node 20.20.2, Corniche d'Azur, 220 W, 10 s d'échauffement puis 60 s simulées. Les distributions initiales ont changé. Une exécution par configuration donne un ordre de grandeur.

| Bots | Avant (ms/pas) | Après (ms/pas) |
| ---: | ---: | ---: |
| 30 | 0,037 | 0,106 |
| 60 | 0,083 | 0,180 |
| 96 | 0,117 | 0,260 |
| 100 | plafond à 96 | 0,252 |
| 150 | plafond à 96 | 0,373 |

Rendu avec `SOFTWARE=1 WIDTH=640 HEIGHT=400 FRAMES=8 PACKED=1 node tools/benchmark.js 1,medium,30`. Chrome avec SwiftShader a donné 98 appels GL, 659 448 triangles et 2,3 images/s avant et après. Le temps CPU médian de la boucle mesurée est passé de 4,4 à 4,0 ms. Huit images en rendu logiciel ne permettent pas de conclure à un gain ni de prédire la fluidité sur GPU.
