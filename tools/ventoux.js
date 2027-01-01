import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises'
const source = 'COL-Mont-Ventoux/'
const dest = 'public/col-assets/ventoux/'
await mkdir(dest, { recursive: true })
for (const file of ['route.json','terrain.json','terrain-height.u16le','terrain-ortho.jpg','SOURCES-LICENCES.md'])
  await copyFile(source + file, dest + file)
const { points, ...info } = JSON.parse(await readFile(source + 'route.json'))
const profile = points.filter((p,i) => !(i % 32) || p === points.at(-1)).map(([s,,y]) => [s,y])
await writeFile('src/simulation/ventoux-preview.json', JSON.stringify({ ...info, profile }) + '\n')
