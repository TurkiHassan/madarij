import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function readingOffline(): Plugin {
  return {
    name: 'reading-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const template = readFileSync(new URL('./reading-offline.js', import.meta.url), 'utf8')
      const files = ['index.html', 'reading.webmanifest', 'favicon.svg',
        ...Object.keys(bundle).filter((file) => /\.(js|css|woff2?|otf|ttf)$/.test(file)),
      ].sort()
      const version = createHash('sha256')
        .update(template).update(JSON.stringify(files))
        .update(readFileSync(new URL('./index.html', import.meta.url)))
        .update(readFileSync(new URL('./public/reading.webmanifest', import.meta.url)))
        .digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'reading-sw.js',
        source: template.replace('__READING_CACHE_NAME__', JSON.stringify('madarij-offline:' + version))
          .replace('__READING_FILES__', JSON.stringify(files)),
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), readingOffline()],
  server: { port: 5173 },
})
