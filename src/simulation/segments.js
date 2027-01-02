import { clamp, mod } from '../math.js'

// Les repères graphiques, les pancartes et le HUD partagent les mêmes
// abscisses, y compris quand un détour modifie la longueur de la boucle.
const courses = new WeakMap()
const profiles = new WeakMap()
const hills = ['Côte des Pins', 'Côte du Belvédère', 'Côte des Érables', 'Côte des Lacs']

function climbs(route) {
  if (route.id === 'mont-ventoux-bedoin') {
    // Une ascension continue, lue par tronçons entre les repères IGN.
    return route.landmarks.slice(1).map((mark, i) => ({
      entry: route.landmarks[i].distanceM, exit: mark.distanceM,
      name: mark.id === 'finish' ? 'Mont Ventoux' : mark.name.replace('Virage de ', ''),
      kind: 'climb',
    }))
  }
  if (!route.isLoop || !route.path?.length) return []
  const list = []
  const step = route.length / route.path.length
  // Isoler les ascensions soutenues entre deux changements de signe.
  // Les petites ondulations du littoral ne justifient pas de portique.
  let start = 0
  for (let i = 1; i < route.path.length; i++) {
    const a = route.path[i - 1], b = route.path[i]
    if (b.grade > 0 && a.grade <= 0) start = i
    if (b.grade > 0 || a.grade <= 0) continue
    const entry = start * step, exit = i * step
    const gain = b.y - route.path[start].y
    if (exit - entry < 300 || gain < 18 || gain < .02 * (exit - entry)) continue
    if (route.branches?.some(b => entry < b.exit && exit > b.entry)) continue
    const name = route.id === 'forest' ? hills[list.length] : route.name
    list.push({ name: name ?? route.name, kind: 'climb', entry, exit })
  }
  return list
}

export function raceSegments(route) {
  if (courses.has(route)) return courses.get(route)
  const list = climbs(route)
  for (const b of route.branches ?? []) {
    list.push({ name: b.name, kind: b.surface, entry: b.entry, exit: b.exit, difficulty: b.difficulty })
  }
  list.sort((a, b) => a.entry - b.entry)
  courses.set(route, list)
  return list
}

// Le premier tronçon d'une ascension au départ se lit en sortie de sas.
export const signStation = section => section.entry ? section.entry - 34 : 34

// Réserver le champ de vision côté droit, y compris devant la pancarte.
export function nearSign(route, s) {
  for (const section of raceSegments(route)) {
    const gap = signStation(section) - s
    if (gap >= -3 && gap <= 12) return true
  }
  return false
}

// Pour les boucles, la distance de la spline inclut le dénivelé. Sur le
// Ventoux, l'abscisse mesurée est celle du profil fourni avec le tracé.
function horizontal(route, length, rise) {
  return route.isLoop ? Math.sqrt(Math.max(0, length*length - rise*rise)) : length
}

// Échantillons espacés de 5 m au maximum. Les cumuls permettent de lire
// n'importe quel intervalle sans parcourir le tracé dans la boucle du HUD.
export function segmentProfile(route, segment) {
  if (profiles.has(segment)) return profiles.get(segment)
  const length = segment.exit - segment.entry
  const n = Math.max(1, Math.ceil(length / 5))
  const y = new Float64Array(n + 1), run = new Float64Array(n + 1)
  const p = {}
  let low = Infinity, high = -Infinity
  for (let i = 0; i <= n; i++) {
    route.at(segment.entry + length * i / n, 0, p)
    y[i] = p.y
    low = Math.min(low, p.y)
    high = Math.max(high, p.y)
    if (i) run[i] = run[i - 1] + horizontal(route, length / n, y[i] - y[i - 1])
  }
  const sample = (a, m) => {
    const u = clamp(m / length, 0, 1) * n
    const i = Math.min(n - 1, Math.floor(u))
    return a[i] + (a[i + 1] - a[i]) * (u - i)
  }
  function grade(from, to) {
    const distance = sample(run, to) - sample(run, from)
    return distance > .001 ? 100 * (sample(y, to) - sample(y, from)) / distance : 0
  }
  let max100 = grade(0, 100)
  for (let m = 5; m < length - 100; m += 5) max100 = Math.max(max100, grade(m, m + 100))
  max100 = Math.max(max100, grade(length - 100, length))
  const profile = { length, low, high, height: m => sample(y, m), grade, mean: grade(0, length), max100 }
  profiles.set(segment, profile)
  return profile
}

export function segmentAt(route, distance, approach = 0) {
  const s = route.isLoop ? mod(distance, route.length) : distance
  const sections = raceSegments(route)
  // La réduction modulo peut décaler un point de quelques ulp au tour suivant.
  for (const segment of sections) {
    if (s >= segment.entry - approach - 1e-7 && s < segment.exit - 1e-7) return segment
  }
  if (route.isLoop && approach && s >= route.length - approach && sections[0]?.entry === 0) return sections[0]
  return null
}

const gates = new WeakMap()

export function raceGates(route) {
  if (gates.has(route)) return gates.get(route)
  // Les vélos partent à 0. Le portique de sortie du sas reste bien visible
  // depuis la caméra de poursuite. Le damier du tour est exactement à 0.
  const list = [
    { s: 19, type: 'start', title: 'Départ', theme: 'race' },
    { s: route.isLoop ? 0 : route.length, type: 'finish', title: 'Arrivée', theme: 'race' },
  ]
  const sections = raceSegments(route)
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i], { entry, exit, kind, name } = section
    const climbing = kind === 'climb'
    if (entry > 0 && sections[i - 1]?.exit !== entry) {
      const title = climbing ? name : kind === 'cobbles' ? 'Pavés' : 'Terre blanche'
      list.push({ s: entry, type: 'entry', title, theme: kind, section })
    }
    if (exit === route.length) continue
    const pass = sections[i + 1]?.entry === exit
    const title = pass ? name : climbing ? 'Sommet' : kind === 'cobbles' ? 'Fin des pavés' : 'Fin de secteur'
    list.push({ s: exit, type: pass ? 'pass' : 'exit', title, theme: kind, section })
  }
  gates.set(route, list)
  return list
}

// Distance longitudinale la plus courte, y compris derrière la ligne au
// dernier virage. Les pieds du portique doivent rester libres de tout décor.
export function nearGate(route, s, radius) {
  for (const gate of raceGates(route)) {
    const d = Math.abs(s - gate.s)
    if (d < radius || (route.isLoop && Math.abs(route.length - d) < radius)) return true
  }
  return false
}
