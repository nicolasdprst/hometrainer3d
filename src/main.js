import './ui/base.css'
import './ui/menu.css'
import './ui/ride.css'
import './ui/journal.css'
import { Library } from './sessions/library.js'
import { Journal } from './ui/journal.js'
import { accountDialog } from './ui/account.js'
import { catalog as circuits } from './simulation/catalog.js'
import { rivieraRoute } from './simulation/circuits.js'
import { workoutById } from './simulation/workouts.js'
import { DemoSource, Ride } from './simulation/ride.js'
import { Soundscape } from './world/soundscape.js'
import { loadSettings, saveSettings, fullScreen, inFullscreen, wake } from './platform.js'
import { modal, settings, toast } from './ui/dialog.js'
import { BluetoothHub } from './devices/bluetooth.js'
import { SensorSource } from './devices/sensor-source.js'
import { sensorDialog } from './ui/sensors.js'
import { Menu } from './ui/menu.js'
import { Hud } from './ui/hud.js'
import { icon } from './ui/icons.js'
import { duration, number } from './ui/format.js'

const options = { ...loadSettings(), demo: true }
if (!circuits.some(c => c.id === options.circuit)) options.circuit = circuits[0].id
const save = () => saveSettings(options)
const hub = new BluetoothHub({ circumference: () => options.wheel / 1000 })
const library = new Library()
const menu = new Menu(document.getElementById('menu'), options, handle, save, hub, library)
const journal = new Journal(document.getElementById('journal'), library, menu)
const view = document.getElementById('ride')
const loading = document.getElementById('loading')
const canvas = document.getElementById('world')
let renderer, ride, hud, soundscape, frame, lastTime, lastRead
let exitOnFinish = false

function animate(now) {
  if (!ride || ride.paused) return
  const dt = Math.max(0, Math.min(1, (now - lastTime) * 0.001))
  lastTime = now
  let running = true
  if (!options.demo) {
    running = ride.source.refresh()
    if (running) ride.source.grade(ride.rider.road.grade)
    else {
      ride.source.pause()
      ride.metrics = ride.source.read()
    }
  }
  if (running) {
    ride.advance(dt)
    renderer.draw(dt)
    if (ride.finished) { hud.update(); return finish() }
  }
  if (now - lastRead >= 100) {
    hud.update()
    soundscape?.update(running ? ride : { ...ride, rider: { ...ride.rider, speed: 0, watts: 0 } }, now, hud.workoutState)
    if (!options.demo) {
      const retrying = [...hub.links.values()].some(link => link.bike && link.state === 'reconnecting')
      const problem = hub.control?.state === 'unavailable'
      hud.message(running ? (problem ? 'Pente non pilotée' : '')
        : (retrying ? 'Signal vélo perdu · Reconnexion…' : 'En attente du vélo · Pédalez ou vérifiez les capteurs'))
    }
    lastRead = now
  }
  frame = requestAnimationFrame(animate)
}

function resume() {
  ride.paused = false
  lastTime = performance.now()
  lastRead = -Infinity
  wake(true)
  soundscape?.resume()
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(animate)
}

function pause() {
  ride.paused = true
  ride.source.pause?.()
  soundscape?.pause()
  cancelAnimationFrame(frame)
}

function pauseMenu() {
  pause()
  modal({
    title: 'Sortie en pause',
    body: `<p>${ride.route.name} · ${number(ride.rider.distance / 1000, 2)} km · ${duration(ride.time)}</p>`,
    actions: [
      { label: 'Reprendre', symbol: 'Play', style: 'primary', run: resume },
      ...(!options.demo ? [{ label: 'Capteurs', symbol: 'Bluetooth', run: () => openSensors() }] : []),
      { label: 'Réglages', symbol: 'Settings', run: openSettings },
      { label: 'Quitter la sortie', symbol: 'LogOut', run: confirmEnd },
    ],
    close: resume,
  })
}

function confirmEnd() {
  const cancel = ride.paused ? pauseMenu : resume
  pause()
  modal({
    title: 'Terminer la sortie ?',
    body: '<p>La sortie s’arrêtera ici et vous pourrez consulter votre résumé.</p>',
    actions: [
      { label: 'Terminer et voir le résumé', style: 'destructive', run: finish },
      { label: 'Annuler', run: cancel },
    ],
    close: cancel,
  })
}

function openSettings() {
  settings(options, () => {
    save()
    renderer?.setQuality(options.quality)
    soundscape?.setEnabled(options.sound)
    hud?.setSound(options.sound)
    if (ride) pauseMenu()
  })
}

function openSensors(required = false) {
  const duringRide = Boolean(ride)
  sensorDialog(hub, {
    onClose: () => { if (duringRide) pauseMenu(); else menu.refreshSensors() },
    onDemo: duringRide ? null : () => { options.demo = true; menu.refreshSensors() },
    onConnected: () => { if (!duringRide) options.demo = false },
    required,
  })
}

async function start() {
  if (!loading.hidden || ride) return
  if (!library.profile) return accountDialog(library, start)
  const profile = library.profile
  if (!options.demo && !hub.ready) return openSensors(true)
  loading.hidden = false
  exitOnFinish = !inFullscreen()
  if (exitOnFinish) void fullScreen(true)
  let route = options.circuit === 'riviera' ? rivieraRoute(options.detours) : circuits.find(c => c.id === options.circuit) ?? circuits[0]
  try {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const { RideRenderer } = await import('./world/renderer.js')
    if (route.base) {
      const { loadMountain } = await import('./world/mountain.js')
      route = await loadMountain(route.base)
    }
    renderer ??= new RideRenderer(canvas, options.quality)
    ride = new Ride(route, { ...options, profile, workout: menu.step === 2 ? workoutById(options.workout) : null, autoPopulation: true }, options.demo ? new DemoSource(200, () => hub.links.size ? hub.read().heartRate : null) : new SensorSource(hub, options))
    view.hidden = false
    menu.el.hidden = true
    if (!route.isLoop) ride.onLandmark = mark => {
      if (mark.distanceM < route.length) toast(mark.name + ' · ' + number(mark.elevationM) + ' m')
    }
    renderer.start(ride)
    soundscape = new Soundscape(options.sound)
    hud = new Hud(document.getElementById('hud'), ride, options.demo, handle, options.sound)
    resume()
  } catch (error) {
    console.error(error)
    teardown()
    menu.show(1)
    modal({
      title: 'Affichage 3D indisponible',
      body: '<p>Vérifiez que WebGL 2 et l’accélération graphique sont activés, puis réessayez.</p>',
      actions: [{ label: 'Retour aux circuits', run: () => {} }],
    })
  } finally {
    loading.hidden = true
  }
}

function teardown() {
  ride?.source.pause?.()
  cancelAnimationFrame(frame)
  wake(false)
  if (exitOnFinish && inFullscreen()) void fullScreen(false)
  renderer?.end()
  soundscape?.dispose()
  hud?.dispose()
  view.hidden = true
  soundscape = hud = ride = null
}

function finish() {
  const result = ride.recorder.finish(ride)
  teardown()
  void journal.finish(result)
}

function handle(action) {
  switch (action) {
    case 'demo':
      options.demo = !options.demo
      menu.refreshSensors()
      if (!options.demo && !hub.ready) openSensors(true)
      break
    case 'sensors': openSensors(); break
    case 'account': accountDialog(library); break
    case 'history': void journal.history(); break
    case 'choose':
      if (!library.profile) return accountDialog(library, () => handle('choose'))
      if (!options.demo && !hub.ready) openSensors(true)
      else menu.show(1)
      break
    case 'start': start(); break
    case 'full':
      fullScreen(!inFullscreen()).then(ok => { if (!ok) toast('Plein écran indisponible dans ce navigateur') })
      break
    case 'settings': openSettings(); break
    case 'sound':
      options.sound = !options.sound
      save()
      soundscape?.setEnabled(options.sound)
      hud?.setSound(options.sound)
      toast(options.sound ? 'Son ambiant activé' : 'Son ambiant coupé')
      break
    case 'pause': pauseMenu(); break
    case 'camera': toast(renderer.nextView()); break
    case 'quit': confirmEnd(); break
  }
}

document.addEventListener('fullscreenchange', () => {
  const btn = menu.el.querySelector('[data-action="full"]')
  if (btn) {
    btn.innerHTML = icon(inFullscreen() ? 'Minimize' : 'Maximize')
    btn.title = inFullscreen() ? 'Réduire' : 'Plein écran'
    btn.setAttribute('aria-label', btn.title)
  }
})
document.addEventListener('visibilitychange', () => {
  if (!ride) return
  if (document.hidden && !ride.paused) pauseMenu()
  else if (!document.hidden) wake(true)
})
document.addEventListener('keydown', e => {
  if (!ride || e.repeat || e.target.closest('button,input,dialog')) return
  if (e.code === 'Space') {
    e.preventDefault()
    if (!ride.paused) pauseMenu()
  }
  if (!ride.paused && e.key.toLowerCase() === 'c') handle('camera')
})

window.addEventListener('pagehide', () => hub.neutral())

if (import.meta.env.PROD && import.meta.env.MODE !== 'portable' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    toast('Mode hors ligne indisponible sur ce navigateur')
  })
}
menu.show(0)
library.init().catch(() => toast('Connexion à Hometraine indisponible. Mode local actif.'))
