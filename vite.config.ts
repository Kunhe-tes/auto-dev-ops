import { reviewMock } from './mock/review'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const {
    VITE_BASE_PATH = '/',
    VITE_API_PROXY_TARGET,
    VITE_DEVOPS_MOCK,
  } = loadEnv(mode, process.cwd())

  return {
    base: VITE_BASE_PATH,
    plugins: [
      react(),
      {
        name: 'local-task-receipt',
        apply: 'serve',
        configureServer(server) {
          if (VITE_API_PROXY_TARGET || VITE_DEVOPS_MOCK === 'false') {
            return
          }
          server.middlewares.use('/api/tasks', reviewMock(VITE_BASE_PATH))
          // Keep the standalone demo usable without masking configured backend failures.
          server.middlewares.use('/api/tasks', (req, res, next) => {
            if (req.method !== 'POST' || req.url !== '/') {
              return next()
            }
            req.resume()
            res.writeHead(202, { 'Content-Type': 'application/json' })
            res.end(
              JSON.stringify({
                taskId: req.headers['idempotency-key'],
                status: 'pending',
                analysisId: 'initial',
              }),
            )
          })
        },
      },
    ],
    build: {
      target: 'chrome108',
      cssTarget: 'chrome108',
    },
    server: {
      proxy: VITE_API_PROXY_TARGET
        ? {
            '/api': {
              target: VITE_API_PROXY_TARGET,
              changeOrigin: true,
            },
          }
        : undefined,
    },
  }
})
