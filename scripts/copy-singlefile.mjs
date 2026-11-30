import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'dist-single', 'index.html')
const destRepo = join(root, 'choir-sight.html')
const destArt = '/opt/cursor/artifacts/choir-sight.html'

if (!existsSync(src)) {
  console.error('Missing', src)
  process.exit(1)
}

let html = readFileSync(src, 'utf8')
// Ensure a clear title for the standalone file
html = html.replace(
  /<title>.*?<\/title>/i,
  '<title>Choir Sight — Hold Your Part</title>',
)
writeFileSync(destRepo, html)
copyFileSync(destRepo, destArt)
console.log('Wrote', destRepo)
console.log('Wrote', destArt)
console.log('Size', Math.round(Buffer.byteLength(html) / 1024), 'KB')
