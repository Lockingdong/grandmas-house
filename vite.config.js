import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [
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
