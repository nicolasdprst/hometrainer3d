import { icon, logo } from './icons.js'
import { escape, number } from './format.js'
import { profile } from './charts.js'
import { inFullscreen, riderWeightRange } from '../platform.js'
import { mountWardrobe } from './wardrobe.js'
import { catalog as circuits } from '../simulation/catalog.js'
import { rivieraRoute, rivieraVariants } from '../simulation/circuits.js'
import { WORKOUT_CATEGORIES, WORKOUTS, workoutById, workoutProfileSvg } from '../simulation/workouts.js'

const stages = ['Équipement', 'Parcours', 'Entraînement']
const limits = { body: [...riderWeightRange, 1], bike: [3, 60, 0.5] }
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
      <span>${number(length / 1000, circuit.isLoop ? 1 : 2)} km · ${circuit.isLoop ? number(gain) : Math.round(gain).toLocaleString('fr-FR')} m D+</span>
      ${circuit.averageGradePct ? `<small>${number(circuit.averageGradePct,2)} % de moyenne · ${number(circuit.elevationGainRawM)} m D+ brut</small>` : ''}
    </span>
    ${profile(circuit)}
  </button>`
}

function variantPicker(options) {
  return `<div class="detours" role="group" aria-label="Variantes de la Corniche" ${options.circuit === 'riviera' ? '' : 'hidden'}>
    <div>Variantes cumulables</div>
    <button data-detour="0" aria-pressed="${!options.detours}">Côte seule</button>
    ${rivieraVariants.map(({ bit, name, label, difficulty }) => `
      <button data-detour="${bit}" aria-pressed="${!!(options.detours & bit)}">
        <b>${name}</b><small><i style="background:${difficulty.color}"></i>${label} · ${difficulty.label}</small>
      </button>`).join('')}
  </div>`
}

function choose(options) {
  const category = circuits.find(c => c.id === options.circuit)?.category ?? 'fictional'
  const cards = circuits.filter(c => c.category === category).map(c => c.id === 'riviera'
    ? courseCard(rivieraRoute(options.detours), options.circuit === c.id) + variantPicker(options)
    : courseCard(c, options.circuit === c.id))
  return `<section class="circuits">
      <div class="course-tabs"><h1>Parcours</h1>
        <button data-group="fictional" aria-pressed="${category === 'fictional'}">Fictifs</button>
        <button data-group="real" aria-pressed="${category === 'real'}">Réels</button>
      </div>
      ${cards.join('')}
      ${category === 'real' ? '<small>Données IGN – BD TOPO®, RGE ALTI®, BD ORTHO® · Géoplateforme, 31/12/2026 · Licence Ouverte 2.0 · Adaptations et rendu COL.</small>' : ''}
      <div class="action-row">
        <button class="secondary-button" data-action="start">Rouler ici</button>
        <button class="primary" data-action="training">Entraînement</button>
      </div>
    </section>`
}

function workoutCard(item, selected, hasFtp) {
  const mins = Math.round(item.duration_seconds / 60)
  const needsFtp = item.requires_ftp && !hasFtp
  return `<button class="workout-card" data-workout="${item.id}" aria-pressed="${selected}">
    <div class="workout-card-head">
      <b>${escape(item.name)}</b>
      <span>${mins} min · ${'●'.repeat(item.difficulty)}</span>
    </div>
    <small>${escape(item.category)}${needsFtp ? ' · FTP requise' : ''}</small>
    <p>${escape(item.description)}</p>
    ${workoutProfileSvg(item, null, 240, 32)}
  </button>`
}

function training(options, category = 'Toutes', ftp = null) {
  const filtered = category === 'Toutes' ? WORKOUTS : WORKOUTS.filter(w => w.category === category)
  return `<section class="training">
    <div class="training-head">
      <h1>Entraînement</h1>
      ${ftp ? `<span class="ftp-pill">FTP ${number(ftp)} W</span>` : `<button class="link-button" data-action="account">Définir ma FTP</button>`}
    </div>
    <div class="training-filters" role="tablist" aria-label="Catégories d’entraînement">
      ${WORKOUT_CATEGORIES.map(cat => `<button role="tab" data-category="${escape(cat)}" aria-selected="${cat === category}">${escape(cat)}</button>`).join('')}
    </div>
    <div class="workout-list">
      <button class="workout-card" data-workout="" aria-pressed="${!options.workout}">
        <div class="workout-card-head"><b>Roule libre</b><span>Libre</span></div>
        <small>Sans objectif imposé</small>
        <p>Roulez librement sur le circuit choisi au rythme qui vous convient.</p>
      </button>
      ${filtered.map(item => workoutCard(item, options.workout === item.id, Boolean(ftp))).join('')}
    </div>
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
    hub.addEventListener('change', () => this.refreshSensors())
    this.el = el
    this.options = options
    this.action = action
    this.save = save
    el.addEventListener('click', event => this.handle(event.target.closest('button')))
  }

  show(step) {
    const options = this.options
    this.step = step
    this.category ??= 'Toutes'
    const ftp = this.library.profile?.ftp_watts ?? null
    const html = [
      () => home(options),
      () => choose(options),
      () => training(options, this.category, ftp),
    ][step]()
    const scene = step ? destination(circuits.find(c => c.id === options.circuit) ?? circuits[0]) : ''
    this.el.classList.remove('light')
    this.el.hidden = false
    this.el.dataset.stage = step
    this.el.innerHTML = `${header(step)}<main>${scene}${html}</main>`
    this.el.scrollTop = 0
    this.wardrobe?.dispose()
    this.wardrobe = step === 0 ? mountWardrobe(this.el, options.body) : null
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
    const connected = links.filter(link => link.state === 'connected')
    const count = connected.length
    const hasBike = connected.some(link => link.bike)
    const hasHr = connected.some(link => link.hr)
    const pending = links.some(link => link.state === 'reconnecting' || link.state === 'connecting')
    const text = pending ? 'Connexion en cours…'
      : hasBike && hasHr ? 'Vélo et cardio connectés'
      : hasBike ? 'Vélo connecté · Cardio en option'
      : hasHr ? 'Cardio connecté · Ajoutez un vélo'
      : count > 0 ? (count === 1 ? '1 capteur connecté' : count + ' capteurs connectés')
      : 'Aucun capteur connecté'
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
    if (key === 'body') this.wardrobe?.setWeight(this.options.body)
    input.value = String(this.options[key]).replace('.', ',')
    input.style.width = (input.value.length + 0.23) + 'ch'
    const [less, more] = input.closest('.stepper').querySelectorAll('button')
    less.disabled = this.options[key] <= min
    more.disabled = this.options[key] >= max
    this.save()
  }


  handle(button) {
    if (!button) return
    const { step, circuit, adjust, delta, action, workout, category } = button.dataset
    if (button.dataset.group) {
      const current = circuits.find(c => c.id === this.options.circuit)
      if (current.category === button.dataset.group) return
      this.lastCourse ??= {}
      this.lastCourse[current.category] = current.id
      this.options.circuit = this.lastCourse[button.dataset.group] ?? circuits.find(c => c.category === button.dataset.group).id
      this.save()
      this.show(1)
    } else if (step !== undefined) this.show(Number(step))
    else if (adjust) this.setWeight(adjust, this.options[adjust] + Number(delta) * limits[adjust][2])
    else if (button.dataset.detour !== undefined) {
      const bit = Number(button.dataset.detour)
      const mask = bit ? this.options.detours ^ bit : 0
      this.options.detours = mask
      for (const item of this.el.querySelectorAll('[data-detour]')) {
        const flag = Number(item.dataset.detour)
        item.setAttribute('aria-pressed', flag ? !!(mask & flag) : !mask)
      }
      this.el.querySelector('[data-circuit="riviera"]').outerHTML = courseCard(rivieraRoute(mask), true)
      this.save()
    } else if (circuit) {
      const variants = this.el.querySelector('.detours')
      if (variants) variants.hidden = circuit !== 'riviera'
      this.options.circuit = circuit
      this.el.querySelector('.destination').outerHTML = destination(circuits.find(c => c.id === circuit))
      for (const card of this.el.querySelectorAll('[data-circuit]')) card.setAttribute('aria-pressed', card === button)
      this.save()
    } else if (category !== undefined) {
      this.category = category
      this.show(2)
    } else if (workout !== undefined) {
      this.options.workout = workout
      for (const card of this.el.querySelectorAll('[data-workout]')) card.setAttribute('aria-pressed', card === button)
      this.save()
    } else if (action === 'training') this.show(2)
    else if (action) this.action(action)
  }
}
