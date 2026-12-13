import { createReadStream } from 'node:fs'
// The standalone UMD viewer also runs on exported pages without Vite's HMR client.
export default {
  server: {
    allowedHosts: ['.e2b.app'],
    // Don't transform a temporarily empty file during a truncate-and-rewrite save.
    watch: { awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 } },
  },
  preview: { allowedHosts: ['.e2b.app'] },
  plugins: [
    {
      name: 'standalone-viewer',
      configureServer(server) {
        server.middlewares.use('/viewer.js', (_, res) => {
          res.setHeader('Content-Type', 'application/javascript')
          createReadStream('node_modules/@google/model-viewer/dist/model-viewer-umd.min.js').pipe(res)
        })
      },
    },
  ],
}
