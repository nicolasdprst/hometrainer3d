import { BIKE_MODELS, SLOTS, equippedItem, isOwned, resolveKit } from '../customization/catalog.js'
import { loadLook, saveLook } from '../customization/inventory.js'

const hex = color => '#' + color.toString(16).padStart(6, '0')

export function mountWardrobe(parent, kg) {
  const look = loadLook()
  let slot = 'jersey', room, gone = false
  const el = document.createElement('aside')
  el.className = 'wardrobe'
  el.setAttribute('aria-label', 'Mon cycliste')
  el.innerHTML = `<canvas tabindex="0" aria-label="Aperçu du cycliste, flèches pour tourner"></canvas>
    <div class="wardrobe-panel"><div class="slots"></div>
      <div class="bike-models" role="group" aria-label="Modèle de vélo"></div>
      <div class="choices"></div></div>`
  parent.append(el)

  function render() {
    const current = equippedItem(slot, look)
    el.querySelector('.slots').innerHTML = Object.entries(SLOTS).map(([id, s]) =>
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
    el.querySelector('.choices').innerHTML = SLOTS[slot].items.map(i =>
      `<button data-item="${i.id}" aria-pressed="${i === current}" ${isOwned(i, look.owned) ? '' : 'disabled'}>
        <i style="background:${hex(i.colors[SLOTS[slot].swatch])}"></i>${i.name}</button>`).join('')
  }

  // Ces boutons ne doivent pas remonter jusqu'au gestionnaire du menu.
  el.addEventListener('click', event => {
    event.stopPropagation()
    const button = event.target.closest('button')
    if (!button) return
    const { slot: nextSlot, item, model } = button.dataset
    if (nextSlot) slot = nextSlot
    else {
      if (model) look.bikeModel = model
      else look[slot] = item
      saveLook(look)
      room?.setKit(resolveKit(look))
    }
    render()
    const key = nextSlot ? 'slot' : model ? 'model' : 'item'
    el.querySelector(`[data-${key}="${button.dataset[key]}"]`).focus()
  })
  render()

  import('../world/showroom.js').then(({ Showroom }) => {
    if (gone) return
    room = new Showroom(el.querySelector('canvas'))
    room.setWeight(kg)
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
