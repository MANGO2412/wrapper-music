---
name: setup-proyect-web
description: Este skill permite configurar un proyecto web con las dependencias necesarias para iniciar el desarrollo de una aplicación web.
---

# 1. Instalacion de librerias y dependencias para un proyecto web

1. Instalar todas las dependencias necesarias para el proyecto web utilizando  pnpm  install.

```bash
pnpm install
```

2. Instalar la libreria de React Router para la navegación entre páginas de la aplicación web.

```bash
pnpm add react-router
```

3. Instalar la libreria Tailwind CSS para el diseño de la aplicación web.

```bash
pnpm add tailwindcss @tailwindcss/vite
```

# 2. configuracion de algunas dependencias

1. configurar react-router en el proyecto web, ingresando el siguiente snippet de código en el archivo `src\main.tsx`:

```javascript
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./app";

const root = document.getElementById("root");

ReactDOM.createRoot(root).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
```
2. Crear el directorio `src\pages` y dentro de este crear un archivo `home.tsx` con el siguiente snippet de código:

```javascript
import React from "react";

export default function Home() {
  return (
    <div>
      <h1>Bienvenido a la aplicación web</h1>
    </div>
  );
}
``` 
4. Agregar el snippet de código en el archivo `src\app.tsx` para configurar las rutas de la aplicación web:

```javascript
import React from "react";
import { Routes, Route } from "react-router";
import Home from "./pages/home";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  );
}
``` 

5. agrega el siguiente snippet de codigo en el archivo `vite.config.ts` para configurar el alias de las rutas del proyecto web:

```javascript
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    allowedHosts: true
  },
  plugins: [react(), VitePWA({
    registerType: 'prompt',
    injectRegister: false,

    pwaAssets: {
      disabled: false,
      config: true,
    },

    manifest: {
      name: 'pixis-mp2',
      short_name: 'pixis-mp2',
      description: 'This is an streaming and player music pwa',
      theme_color: '#ffffff',
    },

    workbox: {
      globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      navigateFallback: '/index.html',

    },

    devOptions: {
      enabled: true,
      navigateFallback: 'index.html',
      suppressWarnings: true,
      type: 'module',
    },
  })],
})
```

6. agregar la configuración de Tailwind CSS en el proyecto web, ingresando el siguiente snippet de código en el archivo `vite.config.js`:

```javascript
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({
  plugins: [
    tailwindcss(),
  ],
})
```


# 3. Validacion de la configuracion del proyecto web

1. Ejecutar el comando `pnpm run build` para compilar el proyecto web y verificar que no existan errores de compilación.

```bash
pnpm run build
```

2. Si hay errores de compilación, revisar los mensajes de error y mostrar las decisiones necesarias para corregirlos para continuar deben ser validados por un ser humano.

3. Si no hay errores de compilación, Mostrar un mensaje indicando que la configuración del proyecto web se ha completado correctamente y que el proyecto está listo para ser ejecutado.


