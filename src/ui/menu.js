import { icon, logo } from './icons.js'
import { number } from './format.js'
import { profile } from './charts.js'
import { inFullscreen } from '../platform.js'
import { circuits } from '../simulation/circuits.js'

const stages = ['Équipement', 'Circuit']
const limits = { body: [25, 250, 1], bike: [3, 60, 0.5] }
const unit = symbol => '<span class="unit">' + symbol + '</span>'

function header(active) {
  return `<header>
    ${logo()}
    ${active >= 0 ? `<nav aria-label="Étapes de préparation">
      ${stages.map((label, index) => `
        ${index > 0 ? '<span class="step-dash"></span>' : ''}
        <button data-step="${index}" class="step ${index === active ? 'current' : index < active ? 'done' : ''}"
          ${index === active ? 'aria-current="step"' : ''} ${index >= active ? 'disabled' : ''}>
          <span>${index < active ? icon('Check') : index + 1}</span>${label}
        </button>`).join('')}
      </nav>` : ''}
    <div class="tools">
      ${active === 0 ? `
        <button data-action="account" class="user-tag" aria-label="Compte et profil" title="Compte et profil">${icon('UserRound')}<span></span></button>
        <button data-action="history" class="round" title="Historique" aria-label="Historique">${icon('History')}</button>
      ` : ''}
      <button class="round" data-action="settings" title="Réglages" aria-label="Réglages">${icon('Settings')}</button>
      <button class="round" data-action="full" title="Plein écran" aria-label="Plein écran">${icon(inFullscreen() ? 'Minimize' : 'Maximize')}</button>
    </div>
  </header>`
}

function weight(options, id, label, symbol) {
  return `<div class="weight glass">
    <label for="${id}">${icon(symbol)}${label}</label>
    <div class="stepper">
      <button data-adjust="${id}" data-delta="-1" aria-label="Diminuer le poids du ${label.toLowerCase()}">${icon('Minus')}</button>
      <span class="weight-value">
        <input id="${id}" data-weight="${id}" type="text" inputmode="decimal" maxlength="5" value="${String(options[id]).replace('.', ',')}" aria-label="Poids du ${label.toLowerCase()} en kg" autocomplete="off">
        ${unit('kg')}
      </span>
      <button data-adjust="${id}" data-delta="1" aria-label="Augmenter le poids du ${label.toLowerCase()}">${icon('Plus')}</button>
    </div>
  </div>`
}

function home(options) {
  return `<section class="setup main-column">
    <h1>Prêt à rouler <em>?</em></h1>
    <div class="glass connections">
      <button class="connect item" data-action="sensors">
        <span class="item-symbol">${icon('Bluetooth')}</span>
        <span class="item-text"><b>Capteurs Bluetooth</b><small id="sensor-status">Aucun capteur connecté</small></span>
        <span class="link-button">Connecter ${icon('ChevronRight')}</span>
      </button>
      <button class="demo item" data-action="demo" role="switch" aria-checked="${options.demo}">
        <span class="item-symbol">${icon('Gamepad2')}</span>
        <span class="item-text"><b>Mode démo</b><small>Puissance réglable sans capteur</small></span>
        <span class="switch"></span>
      </button>
    </div>
    <div class="weights">
      ${weight(options, 'body', 'Cycliste', 'UserRound')}
      ${weight(options, 'bike', 'Vélo', 'Bike')}
    </div>
    <button class="primary next" data-action="choose">Choisir un circuit ${icon('ArrowRight')}</button>
  </section>`
}

function courseCard(circuit, selected) {
  const { id, name, terrain, difficulty, length, gain } = circuit
  return `<button class="course-card glass" data-circuit="${id}" aria-pressed="${selected}">
    <span class="preview preview-${id}">
      <span class="terrain">${icon(id === 'riviera' ? 'Waves' : id === 'forest' ? 'Trees' : 'MountainSnow')} ${difficulty}</span>
      <span class="radio">${icon('Check')}</span>
      <span class="course-name"><small>${terrain}</small>${name}</span>
    </span>
    <span class="card-data">
      <span>${icon('Route')}${number(length / 1000, 1)} ${unit('km')}</span>
      <span>${icon('Mountain')}${number(gain)} ${unit('m D+')}</span>
    </span>
    ${profile(circuit)}
  </button>`
}

function choose(options) {
  return `<section class="circuits">
      <h1>Choix du circuit</h1>
      <div class="course-grid">
        ${circuits.map(c => courseCard(c, options.circuit === c.id)).join('')}
      </div>
      <div class="action-row">
        <button class="secondary-button" data-step="0">${icon('ArrowLeft')} Retour</button>
        <button class="primary" data-action="start">Démarrer la sortie ${icon('Play')}</button>
      </div>
    </section>`
}

export class Menu {
  constructor(el, options, action, save, hub, library) {
    this.library = library
    library.addEventListener('change', () => this.updateAccount())
    this.hub = hub
    this.el = el
    this.options = options
    this.action = action
    this.save = save
    el.addEventListener('click', event => this.handle(event.target.closest('button')))
  }

  show(step) {
    const options = this.options
    this.step = step
    const html = step === 1 ? choose(options) : home(options)
    this.el.hidden = false
    this.el.dataset.stage = step
    this.el.innerHTML = `${header(step)}<main>${html}</main>`
    this.el.scrollTop = 0
    this.refreshSensors()
    this.updateAccount()
    for (const input of this.el.querySelectorAll('[data-weight]')) {
      const key = input.id
      input.onfocus = () => input.select()
      input.onchange = () => this.setWeight(key, Number(input.value.replace(',', '.')))
      input.onkeydown = e => { if (e.key === 'Enter') input.blur() }
      this.setWeight(key, options[key])
    }
  }

  updateAccount() {
    const target = this.el.querySelector('.user-tag')
    if (!target) return
    const profile = this.library.profile
    target.classList.toggle('connected', !!profile?.owner_id)
    target.querySelector('span').textContent = this.library.signedIn ? profile?.display_name || 'Profils' : 'Connexion'
  }

  refreshSensors() {
    if (this.step !== 0 || this.el.hidden) return
    const status = this.el.querySelector('#sensor-status')
    const links = Array.from(this.hub.links.values())
    const count = links.filter(link => link.state === 'connected').length
    const pending = links.some(link => link.state === 'reconnecting' || link.state === 'connecting')
    const text = pending ? 'Connexion en cours…' : count > 0
      ? (count === 1 ? '1 capteur connecté' : count + ' capteurs connectés') : 'Aucun capteur connecté'
    if (status.textContent !== text) {
      status.textContent = text
      this.el.querySelector('.link-button').innerHTML = (count ? 'Gérer ' : 'Connecter ') + icon('ChevronRight')
      this.el.querySelector('.connect .item-symbol').innerHTML = icon(count ? 'BluetoothConnected' : 'Bluetooth')
    }
    this.el.querySelector('.demo').setAttribute('aria-checked', this.options.demo)
  }

  setWeight(key, value) {
    const input = this.el.querySelector('#' + key)
    const [min, max] = limits[key]
    if (Number.isFinite(value) && value > 0) this.options[key] = Math.min(max, Math.max(min, Math.round(10 * value) / 10))
    input.value = String(this.options[key]).replace('.', ',')
    input.style.width = (input.value.length + 0.23) + 'ch'
    const [less, more] = input.closest('.stepper').querySelectorAll('button')
    less.disabled = this.options[key] <= min
    more.disabled = this.options[key] >= max
    this.save()
  }


  handle(button) {
    if (!button) return
    const { step, circuit, adjust, delta, action, count, level } = button.dataset
    if (step !== undefined) this.show(Number(step))
    else if (adjust) this.setWeight(adjust, this.options[adjust] + Number(delta) * limits[adjust][2])
    else if (circuit) {
      this.options.circuit = circuit
      for (const card of this.el.querySelectorAll('[data-circuit]')) card.setAttribute('aria-pressed', card === button)
      this.save()
    } else if (action) this.action(action)
  }
}
