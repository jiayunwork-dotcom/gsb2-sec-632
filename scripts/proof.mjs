import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export function proof() {
  const results = []
  const page = readFileSync('index.html', 'utf8')
  for (const hit of page.matchAll(/%(VITE_\w+)%/g)) {
    results.push({ file: 'index.html', source: 'index.html', key: hit[1] })
  }
  for (const file of readdirSync('dist', { recursive: true }).filter(name => name.endsWith('.js'))) {
    const map = JSON.parse(readFileSync(join('dist', `${file}.map`), 'utf8'))
    map.sources.forEach((source, index) => {
      if (!source.includes('src/')) return
      const text = map.sourcesContent[index]
      for (const hit of text.matchAll(/import\.meta\.env\.(VITE_\w+)/g)) {
        results.push({ file, source: source.slice(source.lastIndexOf('src/')), key: hit[1] })
      }
    })
  }
  return results
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(proof()))
