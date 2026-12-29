import { SLOTS, equippedItem, isOwned, resolveKit } from '../customization/catalog.js'
import { loadLook, saveLook } from '../customization/inventory.js'

const hex = color => '#' + color.toString(16).padStart(6, '0')

export function mountWardrobe(parent) {
  const look = loadLook()
  let slot = 'jersey', room, gone = false
  const el = document.createElement('aside')
  el.className = 'wardrobe'
  el.setAttribute('aria-label', 'Mon cycliste')
  el.innerHTML = `<canvas tabindex="0" aria-label="Aperçu du cycliste, flèches pour tourner"></canvas>
    <div class="wardrobe-panel"><div class="slots"></div><div class="choices"></div></div>`
  parent.append(el)

  function render() {
    const current = equippedItem(slot, look)
    el.querySelector('.slots').innerHTML = Object.entries(SLOTS).map(([id, s]) =>
      `<button data-slot="${id}" aria-pressed="${id === slot}">${s.label}</button>`).join('')
    el.querySelector('.choices').innerHTML = SLOTS[slot].items.map(i =>
      `<button data-item="${i.id}" aria-pressed="${i === current}" ${isOwned(i, look.owned) ? '' : 'disabled'}>
        <i style="background:${hex(i.colors[SLOTS[slot].swatch])}"></i>${i.name}</button>`).join('')
  }

  // Ces boutons ne doivent pas remonter jusqu'au gestionnaire du menu.
  el.addEventListener('click', event => {
    event.stopPropagation()
    const button = event.target.closest('button')
    if (!button) return
    const { slot: nextSlot, item } = button.dataset
    if (nextSlot) slot = nextSlot
    else {
      look[slot] = item
      saveLook(look)
      room?.setKit(resolveKit(look))
    }
    render()
    el.querySelector(nextSlot ? `[data-slot="${slot}"]` : `[data-item="${item}"]`).focus()
  })
  render()

  import('../world/showroom.js').then(({ Showroom }) => {
    if (gone) return
    room = new Showroom(el.querySelector('canvas'))
    el.classList.add('live')
    room.setKit(resolveKit(look))
  }).catch(error => {
    // Sans WebGL, l'illustration d'origine reste affichée.
    console.warn(error)
    el.classList.remove('live')
  })

  return () => {
    gone = true
    room?.dispose()
    el.remove()
  }
}
