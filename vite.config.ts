import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import proxyVisitorData from './api/visitor-data'

function readPwaHttpsOptions(env: Record<string, string>) {
  const certPath = env.PIXIS_PWA_TLS_CERT
  const keyPath = env.PIXIS_PWA_TLS_KEY

  if (!certPath && !keyPath) return

  if (!certPath || !keyPath) {
    throw new Error(
      'Configura PIXIS_PWA_TLS_CERT y PIXIS_PWA_TLS_KEY para habilitar HTTPS.'
    )
  }

  return {
    cert: readFileSync(certPath),
    key: readFileSync(keyPath),
  }
}

const visitorDataMiddleware: Connect.NextHandleFunction = (
  request,
  response,
  next
) => {
  if (request.url !== '/api/visitor-data') return next()
  void proxyVisitorData(request, response)
}

const visitorDataProxy: Plugin = {
  name: 'pixis-visitor-data-proxy',

  configureServer(server) {
    server.middlewares.use(visitorDataMiddleware)
  },

  configurePreviewServer(server) {
    server.middlewares.use(visitorDataMiddleware)
  },
}

export default defineConfig(({ mode }) => {

  // Cargar variables de entorno
  const env = loadEnv(mode, process.cwd(), '')

  const URL_API_PIXIS = env.VITE_PROXY_API_REST

  // Validar variable
  if (!URL_API_PIXIS) {
    throw new Error(
      'VITE_URL_API_PIXIS no está definida en el archivo .env'
    )
  }

  return {
    define: {
      __CONTINUOUS_AUDIO_PREVIEW__: JSON.stringify(
        (mode === 'preview' || env.VERCEL_ENV === 'preview') &&
        env.VITE_ENABLE_CONTINUOUS_PLAYBACK === 'true',
      ),
    },
    server: {
      allowedHosts: true,

      https: readPwaHttpsOptions(env),

      proxy: {
        '^/api/pixis/v1/': {
          target: new URL(URL_API_PIXIS).origin,
          changeOrigin: true,
          rewrite: (path) =>
            path.replace(/^\/api\/pixis/, ''),
        },
      },
    },

    plugins: [
      visitorDataProxy,
      react(),
      tailwindcss(),

      VitePWA({
        registerType: 'prompt',
        injectRegister: 'script-defer',

        pwaAssets: {
          disabled: false,
          config: true,
        },

        manifest: {
          name: 'Wrapper Music',
          short_name: 'Wrapper Music',
          description: 'This is an streaming and player music pwa',
          theme_color: '#151718',
        },

        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api(?:[/?]|$)/],
        },

        devOptions: {
          enabled: true,
          suppressWarnings: true,
        },
      }),
    ],

    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
