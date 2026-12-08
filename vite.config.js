import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In `npm run dev`, serve the Vercel function in api/potluck.js from Vite
// so the potluck page works locally (in-memory storage unless Redis env vars are set).
function potluckApiDev() {
  return {
    name: 'potluck-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/potluck', async (req, res) => {
        const { default: handler } = await server.ssrLoadModule('/api/potluck.js')
        await handler(req, res)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), potluckApiDev()],
})
