# React + TypeScript + Vite

## Probar Pixis como PWA

- **Desarrollo**. Ejecuta `pnpm dev` y abre `http://localhost:5173` en la PC para probar el registro del service worker y la instalación.
- **Preview sin conexión**. Ejecuta `pnpm build:preview` y luego `pnpm preview`. Abre `http://localhost:4173`, espera a que el service worker esté activo y recarga con la red desactivada. La interfaz y las playlists guardadas estarán disponibles. El catálogo y las búsquedas en línea requieren conexión.

Para probar desde el teléfono, prepara un certificado TLS que cubra la IP de la PC o el nombre de red que usarás. El teléfono debe confiar en el certificado o en la autoridad que lo emitió. Configura las rutas de los archivos en PowerShell.

```powershell
$env:PIXIS_PWA_TLS_CERT = 'C:\certificados\pixis.pem'
$env:PIXIS_PWA_TLS_KEY = 'C:\certificados\pixis-key.pem'
```

Ejecuta `pnpm dev --host 0.0.0.0` para desarrollo, o `pnpm build:preview` seguido de `pnpm preview --host 0.0.0.0` para preview. En el teléfono, abre `https://IP-DE-TU-PC:5173` o `https://IP-DE-TU-PC:4173` según el entorno y usa la opción de instalación del navegador. La API Pixis debe estar disponible desde la PC que ejecuta Vite.

## Desplegar la demo en Vercel

Importa el proyecto en Vercel y configura `VITE_PROXY_API_REST` para Preview y Production con la URL pública HTTPS de la API Pixis, incluido `/v1/`. Si el backend usa `CORS_ORIGIN`, agrega los orígenes de Vercel que usarás para las pruebas y la demo.

Vercel ejecuta `pnpm run build` y publica `dist`. La función `/api/visitor-data` consulta YouTube Music desde el servidor. Para probar ese mismo flujo en local, ejecuta `pnpm run build` y luego `pnpm run preview`. Comprueba en la pestaña **Red** que `/api/visitor-data` devuelve `200` al abrir `/home` en una sesión nueva.

### Prueba de reproducción continua en Preview

Expón las variables de sistema de Vercel, configura `VITE_ENABLE_CONTINUOUS_PLAYBACK=true` en el entorno Preview y permite el origen exacto del Preview en la API Pixis. Abre `/home?continuousPlayback=1&playbackDebug=1` para probar el flujo continuo y `/home?playbackDebug=1` como control con el mismo dispositivo y cola. En local, la variable se aplica a `pnpm run build:preview`.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
