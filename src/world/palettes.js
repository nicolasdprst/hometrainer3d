// Couleurs d'auteur sRGB. Les lots les convertissent en linéaire une fois,
// à la construction. Garder les mêmes tirages pour chaque variante de forme.
export const coast = {
  limestone: [0xd5a274, 0xe9bd88, 0xc49b83, 0xf1d3a4, 0xe8c196],
  meadow: [0xa1ad64, 0xc4b873, 0xc6b66e, 0x8eaa6b],
  rock: [0x887974, 0xc0ad98, 0xe6bf94, 0xa28472],
  fields: [0x86a664, 0x9cad65, 0xe2af51],
  olive: [0x64855f, 0x8c9d65, 0x719058, 0xacac66],
  ridge: [0x518571, 0x6a955e, 0x54835e],
  pine: [0x628b51, 0x448457, 0x55874a, 0x839c4a],
  cypress: [0x286450, 0x1e6046, 0x396c4a, 0x315a42],
  shrub: [0x658d42, 0x8ea94a, 0x468858, 0x376f4d, 0x98a94b],
  wall: [0xffe6bc, 0xffefcf, 0xf9bd8f, 0xf7dfc9, 0xf0af86],
  roof: [0xc86442, 0xa94637, 0xd3603e],
  shutter: [0x32877e, 0x355376, 0x205d53, 0x854639],
}

export const country = {
  fields: [0x779853, 0xb9a069, 0xe3b454, 0xb08e71],
  rock: [0xb88268, 0xe2b184, 0x9c7566, 0xd7a37a, 0xe8c7a2],
  leaves: [0x3f7151, 0x59844c, 0x719854, 0x88a253],
  flowers: [0x8867aa, 0x9b7ac4, 0xb399d1, 0x73569c],
  autumn: [0xe89939, 0xd96e36, 0xc7472a, 0xffbd4a, 0xa1ae4c, 0x739449],
}

export const mountain = {
  green: [0x336a53, 0x296153, 0x487955, 0x205349],
  rock: [0x808594, 0x686b7a, 0x958f90, 0xa1a3b2],
  wall: [0xd1a373, 0x8c5239, 0xb36a44],
  roof: [0x35384a, 0x48566a, 0x724537],
  bands: [
    ['#8585b4', '#d2b6cb', '#acb7e0', '#fff5e3'],
    ['#606595', '#a296b2', '#8ca7d2', '#fff7ed'],
    ['#384e77', '#8185a1', '#7897b7', '#e3e3ed'],
    ['#224a57', '#748b76', '#5a7c87', '#afb8be'],
  ],
}

export const models = {
  Green: 0x79945d, DarkGreen: 0x316a55, Green_Tree: 0x90a651, DarkGreen_Tree: 0x537947,
  RoofTiles: coast.roof[0], RoofTiles_Red: coast.roof[1], Windows: 0x224055,
  Beige: 0xf1cf9f, Plaster: coast.wall[0], Stone_Light: 0xb5ab96,
  DarkRed: 0xcc4934, Yellow: 0xefca79,
}

// Les couleurs de jour se fondent dans les repères horaires et météorologiques.
const sea = {
  key: 0xffdeac, fill: 0x9fc8ff, sky: 0xc4ddff, bounce: 0xd29878,
  mist: 0xaccbdc, horizon: 0xffe5bf, blue: 0x409bd1, zenith: 0x22589f,
  water: 0x035a92, lagoon: 0x12c6bc, altitude: [0, 40],
  ridges: ['#a49abd', '#818bb3', '#55779c', '#305879'],
  valleys: ['#d2c5d1', '#a8bdd9', '#82a5ca', '#578eab'],
}
const alpine = {
  key: 0xfff0da, fill: 0xb7c9ff, sky: 0xd3e5ff, bounce: 0xb1a2b4,
  mist: 0xc4c5ea, horizon: 0xf7e5df, blue: 0x549edc, zenith: 0x294e9d,
  altitude: [1310, 1820],
  ridges: ['#a995c1', '#7677a4', '#595e94', '#2f5577'],
  valleys: ['#e1cdd7', '#b9bada', '#80a1c5', '#648bb4'],
}
export const regions = {
  riviera: sea,
  alpine,
  'mont-ventoux-bedoin': { ...alpine, key: 0xffe4bc, altitude: [0, 1540] },
  forest: {
    key: 0xffd69a, fill: 0x9ad0ea, sky: 0xcadff0, bounce: 0xd09a6d,
    mist: 0xf5d9b5, horizon: 0xffdfb8, blue: 0x549ac2, zenith: 0x315a95,
    water: 0x246574, lagoon: 0x6daaa0, altitude: [315, 398],
    ridges: ['#9485a9', '#626e91', '#375d75', '#19444c'],
    valleys: ['#d4c2b8', '#b2bdc3', '#7da1af', '#437b83'],
  },
}
