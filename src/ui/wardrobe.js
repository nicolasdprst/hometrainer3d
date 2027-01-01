import { BIKE_MODELS, PORTRAIT, SLOTS, equippedItem, isOwned, resolveKit } from '../customization/catalog.js'
import { loadLook, saveLook } from '../customization/inventory.js'

const hex = color => '#' + color.toString(16).padStart(6, '0')

export function mountWardrobe(parent, kg) {
  const look = loadLook()
  let slot = 'jersey', part = 'face', room, gone = false
  let selectedView = 'full'
  const el = document.createElement('aside')
  el.className = 'wardrobe'
  el.setAttribute('aria-label', 'Mon cycliste')
  el.innerHTML = `<canvas tabindex="0" aria-label="Aperçu du cycliste, flèches pour tourner"></canvas>
    <div class="portrait-views" role="group" aria-label="Angle de vue" hidden>
      <button data-view="front">Face</button><button data-view="side">Profil</button>
      <button data-view="rear">Dos</button><button data-view="full">Ensemble</button>
    </div>
    <div class="wardrobe-panel"><div class="slots"></div>
      <div class="portrait-parts" role="group" aria-label="Personnalisation du visage" hidden></div>
      <div class="bike-models" role="group" aria-label="Modèle de vélo"></div>
      <div class="choices"></div></div>`
  parent.append(el)

  function defaultView() {
    if (slot === 'helmet') return 'side'
    if (slot !== 'portrait') return 'full'
    return part === 'cut' || part === 'hair' ? 'hair' : 'portrait'
  }

  function render() {
    const portrait = slot === 'portrait'
    const key = portrait ? part : slot
    const current = equippedItem(key, look)
    const group = portrait ? PORTRAIT[part] : SLOTS[slot]
    const parts = el.querySelector('.portrait-parts')
    parts.hidden = !portrait
    el.querySelector('.portrait-views').hidden = !portrait && slot !== 'helmet'
    if (portrait) parts.innerHTML = Object.entries(PORTRAIT).map(([id, s]) =>
      `<button data-part="${id}" aria-pressed="${id === part}">${s.label}</button>`).join('')
    el.querySelector('.slots').innerHTML = Object.entries({ portrait: { label: 'Visage' }, ...SLOTS }).map(([id, s]) =>
      `<button data-slot="${id}" aria-pressed="${id === slot}">${s.label}</button>`).join('')
    const models = el.querySelector('.bike-models')
    models.hidden = slot !== 'bike'
    if (!models.hidden) {
      const active = resolveKit(look).model
      models.innerHTML = BIKE_MODELS.map(m => {
        const rims = m.rear === null ? m.front + ' mm + pleine'
          : (m.front === m.rear ? m.front : m.front + ' / ' + m.rear) + ' mm'
        return `<button data-model="${m.id}" aria-pressed="${m === active}">
          ${m.name}<small>${rims}</small></button>`
      }).join('')
    }
    const choices = el.querySelector('.choices')
    choices.classList.toggle('tones', portrait && !!group.swatch)
    choices.innerHTML = group.items.map(i =>
      `<button data-item="${i.id}" aria-pressed="${i === current}" ${isOwned(i, look.owned) ? '' : 'disabled'}>
        ${group.swatch ? `<i style="background:${hex(i.colors[group.swatch])}"></i>` : ''}${i.name}</button>`).join('')
  }

  // Ces boutons ne doivent pas remonter jusqu'au gestionnaire du menu.
  el.addEventListener('click', event => {
    event.stopPropagation()
    const button = event.target.closest('button')
    if (!button) return
    const { slot: nextSlot, part: nextPart, item, model, view } = button.dataset
    if (view) {
      selectedView = view
      room?.setView(view)
      return
    }
    if (nextSlot || nextPart) {
      slot = nextSlot ?? slot
      part = nextPart ?? part
      selectedView = defaultView()
      room?.setView(selectedView)
    } else {
      if (model) look.bikeModel = model
      else look[slot === 'portrait' ? part : slot] = item
      saveLook(look)
      room?.setKit(resolveKit(look))
    }
    render()
    const key = nextSlot ? 'slot' : nextPart ? 'part' : model ? 'model' : 'item'
    el.querySelector(`[data-${key}="${button.dataset[key]}"]`).focus()
  })
  render()

  import('../world/showroom.js').then(({ Showroom }) => {
    if (gone) return
    room = new Showroom(el.querySelector('canvas'))
    room.setWeight(kg)
    room.setView(selectedView)
    el.classList.add('live')
    room.setKit(resolveKit(look))
  }).catch(error => {
    // Sans WebGL, l'illustration d'origine reste affichée.
    console.warn(error)
    el.classList.remove('live')
  })

  return {
    setWeight(value) {
      kg = value
      room?.setWeight(value)
    },
    dispose() {
      gone = true
      room?.dispose()
      el.remove()
    },
  }
}
