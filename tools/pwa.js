// Exécuté après Vite. Inclut les chemins réels des modules dynamiques, des
// workers, des polices et des illustrations, y compris dans un sous-dossier.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

const output = process.argv[2] || 'dist'
import { createHash } from 'node:crypto'

const template = await readFile('src/service-worker.js', 'utf8')
const hash = createHash('sha256').update(template)
const files = []
for (const name of (await readdir(output, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => relative(output, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort()) {
  if (name === 'sw.js') continue
  hash.update(name).update(await readFile(join(output, name)))
  files.push('./' + name)
}
const version = hash.digest('hex').slice(0, 16)
await writeFile(join(output, 'sw.js'), template
  .replace('__VERSION__', version)
  .replace('__FILES__', JSON.stringify(files)))
console.log(`VeloSim hors ligne · ${files.length} fichiers · ${version}`)
