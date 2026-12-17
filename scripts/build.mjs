import { build } from 'esbuild'
import { copyFileSync } from 'node:fs'
await build({
  entryPoints: ['apps/web/main.tsx'],
  bundle: true,
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  outdir: 'dist',
})
for (let n of ['index.html', 'atlas.jpg', 'style.css'])
  copyFileSync('apps/web/' + n, 'dist/' + n)
