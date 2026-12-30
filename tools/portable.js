// Édition autonome pour une ouverture directe depuis le gestionnaire de fichiers.
import { build } from 'vite'
import { readFile, readdir, writeFile } from 'node:fs/promises'

const { output } = await build({
  configFile: false, mode: 'portable', logLevel: 'error',
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: (path, data) => path.endsWith('.glb') || data.length < 160000,
    rollupOptions: {
      input: 'src/main.js',
      output: { inlineDynamicImports: true },
    },
  },
})
const data = (mime, bytes) => 'data:' + mime + ';base64,' + Buffer.from(bytes).toString('base64')
const main = output.find(part => part.isEntry)
const worker = output.find(part => part.fileName.includes('sector-worker'))
const script = main.code.replaceAll('/' + worker.fileName, data('text/javascript', worker.source))
if (script === main.code) throw new Error('Le module de génération du terrain manque.')
let css = output.find(part => part.fileName.endsWith('.css')).source
for (const file of await readdir('public/art')) {
  css = css.replaceAll('/art/' + file, data('image/webp', await readFile('public/art/' + file)))
}
let notices = ''
for (const license of await readdir('public/licenses')) {
  notices += license + '\n' + await readFile('public/licenses/' + license, 'utf8') + '\n'
}
const html = (await readFile('index.html', 'utf8'))
  .replace(/  <link .*?\n/g, '')
  .replace('</head>', () => '<style>' + css + '</style>\n</head>')
  .replace('<script type="module" src="/src/main.js"></script>', () =>
    '<script type="module">' + script.replaceAll('</script', '<\\/script') + '</script>\n' +
    '<script type="text/plain" id="licenses">' + notices + '</script>')
await writeFile('VeloSim.html', html)
console.log('VeloSim.html · ' + Math.round(Buffer.byteLength(html) / 1024) + ' Kio')
