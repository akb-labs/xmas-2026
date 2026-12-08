import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In `npm run dev`, serve the Vercel functions in api/ from Vite
// so the potluck page works locally (in-memory storage unless Redis env vars are set).
function potluckApiDev() {
  return {
    name: 'potluck-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res, next) => {
        const name = req.url.split('?')[0].replace(/^\//, '')
        if (!/^[a-z-]+$/.test(name)) return next()
        const { default: handler } = await server.ssrLoadModule(`/api/${name}.js`)
        await handler(req, res)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), potluckApiDev()],
})
