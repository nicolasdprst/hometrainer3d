import { availability } from '../devices/bluetooth.js'
import { modal } from './dialog.js'
import { number, setText } from './format.js'
import { icon } from './icons.js'

const states = {
  connecting: 'Connexion…',
  connected: 'Connecté',
  reconnecting: 'Reconnexion automatique…',
  failed: 'Échec de connexion',
}
const controls = {
  ready: 'Pente disponible',
  requesting: 'Demande de pilotage…',
  granted: 'Pilotage autorisé',
  active: 'Pente pilotée',
  unavailable: 'Lecture seule',
}
const names = { power: 'Puissance', hr: 'Cardio', csc: 'Vitesse / cadence', ftms: 'Vélo FTMS' }

function updateDevice(row, hub, link) {
  const values = hub.read([link])
  const text = []
  if (values.power != null) text.push(number(values.power) + ' W')
  if (values.cadence != null) text.push(number(values.cadence) + ' tr/min')
  if (values.speed != null) text.push(number(values.speed, 1) + ' km/h')
  if (values.heartRate != null) text.push(number(values.heartRate) + ' bpm')
  const description = [...link.profiles].map(k => names[k])
  if (link.profiles.has('ftms')) description.push(controls[link.control?.state] ?? 'Lecture seule')
  const state = link.state
  row.dataset.state = state
  setText(row.querySelector('b'), link.device.name || 'Capteur Bluetooth')
  setText(row.querySelector('.device-kind'), description.join(' · '))
  const detail = state === 'connected'
    ? text.join(' · ') || (hub.now() - link.connectedAt < 5000 ? 'Connecté · En attente de mesures' : 'Pas de mesure récente')
    : states[state]
  setText(row.querySelector('.device-value'), detail)
  const retry = row.querySelector('[data-retry]')
  retry.hidden = state !== 'reconnecting' && state !== 'failed'
  retry.onclick = () => link.connect()
  row.querySelector('[data-remove]').onclick = () => hub.remove(link.device.id)
}

export function sensorDialog(hub, { onClose, onDemo, onConnected, required = false }) {
  const reason = availability()
  let interval
  const stop = () => {
    clearInterval(interval)
    hub.removeEventListener('change', update)
  }
  const done = () => { stop(); onClose() }
  const dialog = modal({
    title: 'Capteurs Bluetooth',
    body: `
      <div class="sensor-list"></div>
      <p class="sensor-info"></p>
      <div class="sensor-error" role="status" hidden></div>
      ${reason ? '' : `<button id="pair" class="secondary-button">${icon('Bluetooth')} Ajouter un capteur</button>`}`,
    actions: [
      { label: 'Terminé', symbol: 'Check', style: 'primary', run: done },
      ...(onDemo ? [{ label: 'Utiliser le mode démo', symbol: 'Gamepad2', run: () => { stop(); onDemo() } }] : []),
    ],
    close: done,
  })
  const info = dialog.querySelector('.sensor-info')
  const list = dialog.querySelector('.sensor-list')
  const error = dialog.querySelector('.sensor-error')
  const pair = dialog.querySelector('#pair')
  const rows = new Map()
  function update() {
    if (!dialog.open || !list.isConnected) { stop(); return }
    for (const [id, row] of rows) {
      if (!hub.links.has(id)) { row.remove(); rows.delete(id) }
    }
    for (const [id, link] of hub.links) {
      if (!rows.has(id)) {
        const row = document.createElement('div')
        row.className = 'device'
        row.innerHTML = `<div><b></b><small class="device-kind"></small><span class="device-value"></span></div>
          <button data-retry class="square" title="Reconnecter" aria-label="Reconnecter">${icon('RefreshCw')}</button>
          <button data-remove class="square" title="Retirer ce capteur" aria-label="Retirer ce capteur">${icon('X')}</button>`
        list.append(row)
        rows.set(id, row)
      }
      updateDevice(rows.get(id), hub, link)
    }
    list.hidden = !rows.size
    let hint = 'Réveillez le home trainer en pédalant, puis ajoutez vos appareils un à un.'
    if (hub.ready) hint = 'Sans puissance mesurée, VeloSim affiche une estimation basée sur la vitesse ou la cadence.'
    else if (required || hub.links.size) hint = 'Pour rouler, ajoutez un home trainer, un capteur de puissance ou de vitesse et cadence.'
    setText(info, reason || hint)
  }
  if (pair) pair.onclick = async () => {
    pair.disabled = true
    error.hidden = true
    try {
      const link = await hub.choose()
      if (link.state === 'failed') throw new Error('Cet appareil n’a pas pu être lu. Vérifiez ses services et fermez les autres applications de vélo.')
      if (link.bike && link.state === 'connected' && list.isConnected && dialog.open) onConnected()
    } catch (e) {
      if (e.name !== 'NotFoundError') {
        error.textContent = e.name === 'SecurityError'
          ? 'L’accès au Bluetooth est bloqué dans ce navigateur.' : e.message
        error.hidden = false
      }
    } finally { pair.disabled = false }
  }
  interval = setInterval(update, 1000)
  hub.addEventListener('change', update)
  update()
}
