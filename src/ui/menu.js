import { icon, logo } from './icons.js'
import { number } from './format.js'
import { profile } from './charts.js'
import { inFullscreen } from '../platform.js'
import { circuits } from '../simulation/circuits.js'
import { levels, jerseys } from '../simulation/peloton.js'

const stages = ['Équipement', 'Parcours', 'Peloton']
const limits = { body: [25, 250, 1], bike: [3, 60, 0.5] }
const unit = symbol => '<span class="unit">' + symbol + '</span>'

function header(active) {
  return `<header>
    ${logo()}
    ${active ? `<nav aria-label="Étapes de préparation">
      ${stages.map((label, index) => `<button data-step="${index}"
        ${index === active ? 'aria-current="step"' : ''} ${index >= active ? 'disabled' : ''}>${label}</button>`).join('')}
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

function weight(options, id, label) {
  return `<div class="weight">
    <label for="${id}">${label}</label>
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
  return `<section class="setup">
    <h1>Équipement</h1>
    <div class="connections">
      <button class="connect item" data-action="sensors">
        <span class="item-symbol">${icon('Bluetooth')}</span>
        <span class="item-text"><b>Capteurs Bluetooth</b><small id="sensor-status" aria-live="polite">Aucun capteur connecté</small></span>
        <span class="link-button">Connecter</span>
      </button>
      <button class="demo item" data-action="demo" role="switch" aria-checked="${options.demo}">

        <span class="item-text"><b>Mode démo</b><small>Puissance réglable sans capteur</small></span>
        <span class="switch"></span>
      </button>
    </div>
    <div class="weights">
      ${weight(options, 'body', 'Cycliste')}
      ${weight(options, 'bike', 'Vélo')}
    </div>
    <button class="primary next" data-action="choose">Choisir un parcours</button>
  </section>`
}

function destination(circuit) {
  return `<figure class="destination preview-${circuit.id}">
    <figcaption>${circuit.name}</figcaption>
  </figure>`
}

function courseCard(circuit, selected) {
  const { id, name, difficulty, length, gain } = circuit
  return `<button class="course-card" data-circuit="${id}" aria-pressed="${selected}">
    <span class="preview preview-${id}"></span>
    <span class="details"><b>${name}</b><small>${difficulty}</small>
      <span>${number(length / 1000, 1)} km · ${number(gain)} m D+</span>
    </span>
    ${profile(circuit)}
  </button>`
}

function choose(options) {
  return `<section class="circuits">
      <h1>Parcours</h1>
      ${circuits.map(c => courseCard(c, options.circuit === c.id)).join('')}
      <div class="action-row">
        <button class="secondary-button" data-action="group">Peloton</button>
        <button class="primary" data-action="start">Démarrer la sortie</button>
      </div>
    </section>`
}

function pack({ count, level }) {
  return `<section class="pack">
    <h1>Peloton</h1>
    <div class="weight">Cyclistes virtuels
      <div class="stepper">
        <button data-count="-1" aria-label="Retirer un cycliste" ${count ? '' : 'disabled'}>${icon('Minus')}</button>
        <output>${count}</output>
        <button data-count="1" aria-label="Ajouter un cycliste" ${count === jerseys.length ? 'disabled' : ''}>${icon('Plus')}</button>
      </div>
    </div>
    <div class="jerseys" aria-hidden="true">${jerseys.map((color,i) => `
      <svg class="jersey" viewBox="0 0 44 48" data-active="${i < count}" style="--jersey:#${color.toString(16).padStart(6,'0')}">
        <path fill="currentColor" d="M16 2Q22 6 28 2L39 8L44 20L36 24L33 19L35 45Q22 48 9 45L11 19L8 24L0 20L5 8Z"/>
        <path stroke="#101e1c" opacity=".6" fill="none" d="M16 2Q22 14 28 2M22 8V46M10 27H34M10 30H34"/>
      </svg>`).join('')}
    </div>
    ${levels.map(l => `<button data-level="${l.id}" aria-pressed="${level === l.id}" ${count ? '' : 'disabled'}>
      ${l.name}<span><b>${number(l.power,1)}</b> W/kg</span></button>`).join('')}
    <div class="action-row">
      <button class="secondary-button" data-step="1">Retour</button>
      <button class="primary" data-action="start">Démarrer la sortie</button>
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
    const html = [home, choose, pack][step](options)
    const scene = step ? destination(circuits.find(c => c.id === options.circuit) ?? circuits[0]) : ''
    this.el.classList.toggle('light', step === 1)
    this.el.hidden = false
    this.el.dataset.stage = step
    this.el.innerHTML = `${header(step)}<main>${scene}${html}</main>`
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
      this.el.querySelector('.link-button').textContent = count ? 'Gérer' : 'Connecter'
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
      this.el.querySelector('.destination').outerHTML = destination(circuits.find(c => c.id === circuit))
      for (const card of this.el.querySelectorAll('[data-circuit]')) card.setAttribute('aria-pressed', card === button)
      this.save()
    } else if (action === 'group') this.show(2)
    else if (count || level) {
      if (count) this.options.count += Number(count)
      if (level) this.options.level = level
      this.save()
      const section = this.el.querySelector('.pack')
      section.outerHTML = pack(this.options)
      const selector = count ? '[data-count="' + count + '"]:enabled' : '[data-level="' + level + '"]'
      const next = (this.el.querySelector(selector) ?? this.el.querySelector('[data-count]:enabled'))
      next?.focus({ preventScroll: true })
    } else if (action) this.action(action)
  }
}
