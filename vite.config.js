import { defineConfig, loadEnv } from 'vite'

function gameSeo() {
  let url
  return {
    name: 'game-seo',
    apply: 'build',
    configResolved({ mode, envDir }) {
      url = new URL(loadEnv(mode, envDir, 'SITE_URL').SITE_URL).origin + '/'
    },
    generateBundle() {
      const robots =
        'User-agent: *\nAllow: /\nSitemap: ' + url + 'sitemap.xml\n'
      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${url}</loc></url>
</urlset>
`
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots })
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap })
    },
    transformIndexHtml(html) {
      const [, title] = html.match(/<title>(.*?)<\/title>/)
      const [, description] = html.match(
        /<meta name="description" content="([^"]+)"/,
      )
      const image = url + 'og-image.jpg'
      const alt = '阿嬤的老家，暖黃燈光下的老屋客廳與映像管電視'
      const metadata = {
        robots: 'index, follow',
        'og:type': 'website',
        'og:locale': 'zh_TW',
        'og:site_name': '阿嬤的老家',
        'og:url': url,
        'og:title': title,
        'og:description': description,
        'og:image': image,
        'og:image:width': '1200',
        'og:image:height': '630',
        'og:image:alt': alt,
        'twitter:card': 'summary_large_image',
        'twitter:title': title,
        'twitter:description': description,
        'twitter:image': image,
        'twitter:image:alt': alt,
      }
      const game = {
        '@context': 'https://schema.org',
        '@type': 'VideoGame',
        name: '阿嬤的老家',
        alternateName: 'Grandma’s House',
        url,
        image,
        description,
        inLanguage: 'zh-Hant-TW',
        genre: '第一人稱探索遊戲',
        gamePlatform: 'Web browser',
        playMode: 'https://schema.org/SinglePlayer',
      }
      return [
        { tag: 'link', attrs: { rel: 'canonical', href: url } },
        ...Object.entries(metadata).map(([key, content]) => ({
          tag: 'meta',
          attrs: {
            [key.startsWith('og:') ? 'property' : 'name']: key,
            content,
          },
        })),
        {
          tag: 'script',
          attrs: { type: 'application/ld+json' },
          children: JSON.stringify(game),
        },
      ].map((tag) => ({ ...tag, injectTo: 'head' }))
    },
  }
}

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [
    gameSeo(),
    {
      name: 'local-launch',
      apply: 'build',
      transformIndexHtml(html) {
        // The production index already lives beside the portable game.
        return html.replace('./dist/阿嬤的老家.html', './阿嬤的老家.html')
      },
    },
  ],
  build: {
    rollupOptions: {
      output: { manualChunks: { three: ['three'] } },
    },
  },
})
