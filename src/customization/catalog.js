// price > 0 : réservé à la future boutique.
const item = (id, name, colors, price = 0) => ({ id, name, colors, price })
const jersey = (id, name, jersey, stripe) => item(id, name, { jersey, stripe })
const helmet = (id, name, shell, rib = shell) => item(id, name, { shell, helmet: rib })
const bike = (id, name, frame, trim) => item(id, name, { frame, trim })

// Hauteurs de jante en mm, de l'avant vers l'arrière. Une roue pleine
// n'a pas de profondeur de jante distincte.
export const BIKE_MODELS = [
  { id: 'road', name: 'Route', front: 55, rear: 55, spokes: 20, tube: .034, stay: .78 },
  { id: 'climb', name: 'Montagne', front: 28, rear: 28, spokes: 24, tube: .023, stay: .95 },
  { id: 'aero', name: 'Aéro', front: 72, rear: 88, spokes: 16, tube: .049, stay: .69 },
  { id: 'chrono', name: 'Chrono', front: 88, rear: null, spokes: 16, tube: .059, stay: .61 },
]

export const PORTRAIT = {
  face: { label: 'Forme', items: [
    item('face-oval', 'Ovale', { face: 'oval' }), item('face-square', 'Carré', { face: 'square' }),
    item('face-round', 'Rond', { face: 'round' }), item('face-fine', 'Fin', { face: 'fine' })] },
  skin: { label: 'Teint', swatch: 'skin', items: [
    item('skin-sand', 'Sable', { skin: 0xd6956a }), item('skin-ivory', 'Ivoire', { skin: 0xf6c7ad }),
    item('skin-peach', 'Pêche', { skin: 0xe9aa83 }), item('skin-amber', 'Ambre', { skin: 0xb87750 }),
    item('skin-brown', 'Brun', { skin: 0x895335 }), item('skin-ebony', 'Ébène', { skin: 0x573427 })] },
  cut: { label: 'Coupe', items: [
    item('cut-short', 'Courts', { cut: 'short' }), item('cut-medium', 'Mi-longs', { cut: 'medium' }),
    item('cut-curls', 'Bouclés', { cut: 'curls' }), item('cut-shaved', 'Rasés', { cut: 'shaved' })] },
  hair: { label: 'Cheveux', swatch: 'hair', items: [
    item('hair-brown', 'Bruns', { hair: 0x412b22 }), item('hair-black', 'Noirs', { hair: 0x211c20 }),
    item('hair-chestnut', 'Châtains', { hair: 0x804d31 }), item('hair-blond', 'Blonds', { hair: 0xd3a35b }),
    item('hair-copper', 'Roux', { hair: 0xb64c26 }), item('hair-grey', 'Gris', { hair: 0xaba9a4 })] },
  beard: { label: 'Barbe', items: [
    item('beard-stubble', '3 jours', { beard: 'stubble' }), item('beard-none', 'Rasé', { beard: 'none' }),
    item('beard-short', 'Courte', { beard: 'short' }), item('beard-moustache', 'Moustache', { beard: 'moustache' })] },
}

export const SLOTS = {
  helmet: { label: 'Casque', swatch: 'helmet', items: [
    helmet('helmet-night', 'Nuit', 0x11151e, 0x1f2733), helmet('helmet-chalk', 'Craie', 0xf2f0e8),
    helmet('helmet-red', 'Rouge', 0xbe2221), helmet('helmet-sand', 'Sable', 0xd8b27a)] },
  jersey: { label: 'Maillot', swatch: 'jersey', items: [
    jersey('jersey-lime', 'Citron', 0xddff19, 0x17222f), jersey('jersey-brick', 'Brique', 0xc8323c, 0xf4f4f4),
    jersey('jersey-lagoon', 'Lagon', 0x1f8fb9, 0xffffff), jersey('jersey-chalk', 'Craie', 0xf4f4f0, 0x2f8a6c)] },
  shorts: { label: 'Cuissard', swatch: 'bib', items: [
    item('shorts-night', 'Nuit', { bib: 0x18202d }), item('shorts-navy', 'Marine', { bib: 0x153871 }),
    item('shorts-wine', 'Lie-de-vin', { bib: 0x5c1f2e }), item('shorts-olive', 'Olive', { bib: 0x3d4a2a })] },
  shoes: { label: 'Chaussures', swatch: 'shoes', items: [
    item('shoes-white', 'Craie', { shoes: 0xf6faff }), item('shoes-black', 'Nuit', { shoes: 0x1a1e27 }),
    item('shoes-red', 'Rouge', { shoes: 0xd9362f }), item('shoes-gold', 'Or', { shoes: 0xc9a24b })] },
  bike: { label: 'Vélo', swatch: 'frame', items: [
    bike('bike-carbon', 'Carbone', 0x18202d, 0xddff19), bike('bike-ivory', 'Ivoire', 0xeae4d3, 0xc8323c),
    bike('bike-red', 'Rouge course', 0xa91f25, 0xffffff), bike('bike-blue', 'Azur', 0x1f6f99, 0xe8b948)] },
}

const allSlots = { ...SLOTS, ...PORTRAIT }
export const isOwned = (entry, owned = []) => entry.price === 0 || owned.includes(entry.id)
export const equippedItem = (slot, look) =>
  allSlots[slot].items.find(i => i.id === look[slot] && isOwned(i, look.owned)) ?? allSlots[slot].items[0]
export const resolveKit = look => Object.assign({
  model: BIKE_MODELS.find(m => m.id === look.bikeModel) ?? BIKE_MODELS[0],
},
  ...Object.keys(allSlots).map(slot => equippedItem(slot, look).colors))
