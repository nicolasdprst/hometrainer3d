import { clamp, mix, mod } from '../math.js'
import { ROLLING } from './physics.js'
import { createRoute } from './route.js'

const coast = {
  id: 'riviera',
  name: 'Corniche d’Azur',
  terrain: 'Bord de mer',
  difficulty: 'Plat',
  accent: '#55d6fc',
  scale: 1.65,
  anchors: [
    [-970, 0, 10], [-973, -48, 10.1], [-946, -122, 11], [-953, -220, 12.5],
    [-1010, -367, 13], [-991, -546, 11], [-805, -711, 9.5], [-671, -737, 9],
    [-533, -701, 8], [-382, -728, 7], [-201, -915, 9], [-15, -919, 11],
    [176, -880, 14], [341, -906, 16], [441, -849, 17], [498, -703, 14.5],
    [621, -640, 12], [825, -582, 10], [903, -478, 7.5], [893, -322, 6],
    [1016, -158, 5], [1046, -32, 6], [990, 117, 8], [862, 224, 11],
    [817, 348, 12], [827, 537, 9], [630, 746, 6], [514, 785, 6.5],
    [342, 751, 9], [180, 810, 12], [69, 942, 14.5], [-106, 968, 17],
    [-248, 877, 18], [-334, 747, 17], [-529, 730, 13], [-670, 663, 11],
    [-728, 489, 8], [-896, 417, 6], [-1001, 295, 7], [-971, 126, 9.5],
  ],
}

const forest = {
  id: 'forest',
  name: 'Forêt des Lacs',
  terrain: 'Sous-bois',
  difficulty: 'Vallonné',
  accent: '#ffc268',
  scale: 1.07,
  anchors: [
    [-1290, 0, 321], [-1302, -92, 323], [-1276, -183, 328], [-1298, -355, 331],
    [-1226, -504, 327], [-1233, -659, 320], [-1151, -830, 318], [-937, -947, 319],
    [-701, -964, 322], [-562, -1052, 327], [-486, -1245, 335], [-290, -1377, 348],
    [-112, -1341, 352], [54, -1212, 359], [133, -1030, 365], [247, -956, 366],
    [456, -935, 359], [603, -1036, 352], [762, -1058, 349], [974, -941, 356],
    [1162, -944, 369], [1304, -848, 379], [1392, -651, 390], [1362, -460, 394],
    [1224, -375, 388], [1053, -426, 379], [922, -369, 371], [834, -182, 365],
    [880, -37, 368], [1057, 14, 376], [1117, 137, 382], [1100, 285, 385],
    [1206, 421, 380], [1357, 562, 368], [1372, 815, 355], [1213, 954, 349],
    [981, 922, 355], [789, 973, 365], [568, 1196, 384], [399, 1224, 390],
    [211, 1096, 386], [27, 1052, 377], [-94, 942, 371], [-124, 769, 367],
    [-252, 727, 363], [-403, 852, 356], [-629, 936, 349], [-886, 920, 354],
    [-993, 769, 352], [-1044, 546, 342], [-1170, 398, 335], [-1292, 298, 327],
    [-1314, 175, 322], [-1280, 82, 320],
  ],
}

const alpine = {
  id: 'alpine',
  name: 'Col des Aiguilles',
  terrain: 'Haute montagne',
  difficulty: 'Montagne',
  accent: '#b7cfff',
  anchors: [
    [0, 0, 1342], [-10, -63, 1345], [21, -148, 1351], [35, -298, 1363],
    [109, -441, 1377], [113, -638, 1393], [185, -791, 1408], [178, -979, 1426],
    [225, -1075, 1435], [313, -1110, 1442], [389, -1071, 1449],
    [395, -985, 1456], [323, -754, 1477], [369, -532, 1496], [329, -280, 1517],
    [364, -96, 1533], [332, 139, 1553], [378, 238, 1563], [453, 256, 1571],
    [517, 198, 1579], [544, 93, 1589], [501, -158, 1612], [560, -383, 1632],
    [567, -607, 1652], [680, -812, 1671], [738, -1064, 1696], [845, -1217, 1712],
    [933, -1230, 1719], [997, -1162, 1726], [961, -1008, 1738],
    [832, -832, 1757], [796, -649, 1774], [823, -443, 1794], [727, -193, 1819],
    [798, 29, 1839], [758, 234, 1856], [764, 389, 1866], [876, 545, 1880],
    [1021, 585, 1895], [1127, 524, 1906], [1190, 340, 1920], [1154, 139, 1932],
    [1260, -42, 1943], [1330, -292, 1952], [1494, -433, 1958],
    [1716, -405, 1952], [1815, -229, 1941], [1786, 7, 1924], [1625, 230, 1902],
    [1621, 485, 1881], [1496, 687, 1862], [1540, 907, 1841], [1436, 1158, 1817],
    [1240, 1268, 1796], [1038, 1241, 1778], [872, 1112, 1759], [800, 943, 1744],
    [682, 854, 1730], [494, 850, 1713], [412, 929, 1702], [456, 1062, 1691],
    [675, 1224, 1668], [757, 1409, 1653], [938, 1536, 1634], [983, 1712, 1617],
    [895, 1847, 1606], [676, 1895, 1591], [527, 1815, 1576], [389, 1624, 1554],
    [347, 1418, 1535], [181, 1207, 1511], [57, 942, 1484], [-145, 853, 1467],
    [-345, 898, 1450], [-519, 817, 1435], [-560, 589, 1417], [-469, 428, 1400],
    [-488, 209, 1378], [-383, 102, 1368], [-227, 159, 1356], [-106, 215, 1346],
    [-17, 179, 1341], [18, 110, 1340],
  ],
}

export const circuits = [coast, forest, alpine].map(createRoute)

// Chaque variante remplace quatre points entre deux raccords communs.
// Coefficients de simulation à puissance égale, du sol compact au pavé disjoint.
const green = { label: 'Facile', color: '#08794e', rolling: .008 }
const red = { label: 'Difficile', color: '#c52b29', rolling: .013 }
const black = { label: 'Très difficile', color: '#151923', rolling: .019 }

const detours = [
  { start: 4, difficulty: green, name: 'Pinède', surface: 'gravel', points: [
    [-888, -412, 17], [-746, -395, 22], [-615, -476, 20], [-472, -535, 14],
  ] },
  { start: 12, difficulty: red, name: 'Lavandes', surface: 'cobbles', points: [
    [262, -724, 19], [276, -564, 24], [416, -452, 22], [593, -428, 15],
  ] },
  { start: 21, difficulty: red, name: 'Blés dorés', surface: 'gravel', points: [
    [875, 12, 12], [693, 86, 20], [558, 294, 22], [587, 524, 14],
  ] },
  { start: 30, difficulty: black, name: 'Gorges', surface: 'cobbles', points: [
    [-52, 784, 20], [-83, 594, 27], [-276, 491, 24], [-465, 575, 17],
  ] },
]

export const rivieraVariants = detours.map(({ name, surface, difficulty }, i) => ({
  bit: 1 << i, name, difficulty, label: surface === 'gravel' ? 'Terre blanche' : 'Pavés',
}))

export function rivieraRoute(mask = 0) {
  if (!mask) return circuits[0]
  const anchors = coast.anchors.slice()
  detours.forEach(({ start, points }, i) => {
    if (mask & (1 << i)) anchors.splice(start + 1, points.length, ...points)
  })
  const route = createRoute({ ...coast, anchors, mask })
  const span = route.length / Math.round(route.length / 52)
  route.sectorSpan = span
  const boundary = i => Math.round(route.anchorDistances[i] / span) * span
  route.branches = detours.flatMap(({ start, surface }, i) => {
    const variant = rivieraVariants[i]
    if (!(mask & variant.bit)) return []
    const from = boundary(start), to = boundary(start + 5)
    return [{ ...variant, i, surface, from, to, entry: from + 2 * span, exit: to - 2 * span }]
  })
  route.branchAt = distance => {
    const s = mod(distance, route.length)
    return route.branches.find(b => s >= b.from && s < b.to)
  }
  route.sectorAt = distance => {
    const s = mod(distance, route.length)
    return route.branches.find(b => s >= b.entry && s < b.exit)
  }
  route.surfaceAt = distance => route.sectorAt(distance)?.surface ?? 'asphalt'
  // La même route sert au joueur, aux adversaires et aux estimations de puissance.
  const at = route.at
  route.at = (distance, lateral, out) => {
    const p = at(distance, lateral, out)
    const b = route.sectorAt(distance)
    p.rolling = ROLLING
    if (b) {
      const s = mod(distance, route.length)
      const depth = Math.min(s - b.entry, b.exit - s)
      p.rolling = mix(ROLLING, b.difficulty.rolling, clamp(depth / 6, 0, 1))
    }
    return p
  }
  return route
}
