// Build an extra, portable file with no requests to a server.
import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

const result = await build({
  configFile: false,
  assetsInclude: ['**/*.glb'],
  build: {
    write: false,
    assetsInlineLimit: 12 * 1024 * 1024,
    rollupOptions: { input: 'main.js', output: { inlineDynamicImports: true } },
  },
})
const [chunk] = result.output
if (chunk.type !== 'chunk' || result.output.length !== 1)
  throw Error('Expected an inline game bundle')
const html = await readFile('index.html', 'utf8')
const style = await readFile('style.css', 'utf8')
const license = await readFile('node_modules/three/LICENSE', 'utf8')
const page = html
  .replace('</head>', '<meta name="robots" content="noindex" /></head>')
  .replace(/<script id="local-launch">[\s\S]*?<\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + style + '</style>')
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () =>
      '<!--' +
      license +
      '-->\n<script type="module">' +
      chunk.code.replaceAll('</script', '<\\/script') +
      '</script>',
  )
if (
  page.includes('id="local-launch"') ||
  page.includes('src="/main.js"') ||
  page.includes('href="/style.css"')
)
  throw Error('Unresolved references')
await mkdir('dist', { recursive: true })
await writeFile('dist/阿嬤的老家.html', page)
