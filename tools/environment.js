// Ne publier que les modèles retenus, sans dupliquer les originaux dans Git.
import { cpSync, readFileSync, writeFileSync } from 'node:fs'

const selection = [
  'nature_pack/Plant_1', 'crops_pack/Orange_4',
  'nature_pack/CommonTree_4', 'nature_pack/PalmTree_3', 'nature_pack/Bush_2',
  'medieval_village_pack/Stable', 'medieval_village_pack/House_1', 'medieval_village_pack/Well',
  'modular_men/Farmer', 'modular_women/Casual',
  'animals_pack/Cow', 'animals_pack/Deer', 'animals_pack/Fox',
  'crops_pack/Apple_4', 'crops_pack/Wheat_4',
]

export function prepareEnvironment() {
  const folder = 'public/col-assets'
  const manifest = JSON.parse(readFileSync('COL-assets/manifest.json'))
  const assets = selection.map(id => {
    const asset = manifest.assets.find(a => a.id === id)
    if (!asset) throw new Error('Modèle COL absent : ' + id)
    for (const { path } of asset.lods) cpSync('COL-assets/' + path, folder + '/' + path)
    return asset
  })
  cpSync('COL-assets/licenses', folder + '/licenses', { recursive: true })
  writeFileSync(folder + '/manifest.json', JSON.stringify({ ...manifest, assets }))
}
