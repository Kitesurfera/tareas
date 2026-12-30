import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { vosYUstedes } from './herramientas/vosYUstedes.ts'

// Archivos de pdf.js para leer las imágenes de algunos PDF escaneados (JPEG
// 2000 y JBIG2). Se publican en /pdfjs/ y solo se descargan si hacen falta.
function archivosDePdf(): Plugin {
  const archivos = ['openjpeg_nowasm_fallback.js', 'jbig2_nowasm_fallback.js', 'LICENSE_OPENJPEG', 'LICENSE_JBIG2']
  return {
    name: 'archivos-de-pdf',
    apply: 'build',
    generateBundle() {
      for (const nombre of archivos) {
        this.emitFile({ type: 'asset', fileName: `pdfjs/${nombre}`, source: readFileSync(`node_modules/pdfjs-dist/wasm/${nombre}`) })
      }
    },
  }
}

// Configuración de Vite: React para la interfaz, Tailwind para los estilos
// y la PWA para poder instalar la app en el móvil.
export default defineConfig({
  plugins: [
    // En Argentina, «vos» y «ustedes».
    vosYUstedes(),
    react(),
    tailwindcss(),
    archivosDePdf(),
    VitePWA({
      // Cuando hay una versión nueva, se instala sola y se usa al volver a abrir.
      registerType: 'autoUpdate',
      // El service worker lo registra src/lib/actualizaciones.ts, que además
      // recarga la app cuando llega una versión nueva.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Tareas',
        short_name: 'Tareas',
        description: 'Lo que hay que recordar en casa, repartido entre las dos.',
        lang: 'es',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#fbf7f1',
        theme_color: '#0f766e',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Se guardan en el móvil solo los archivos de la app (para que abra
        // rápido). Los datos del hogar NO se guardan: siempre se piden a
        // Supabase, así nunca ves datos viejos ni quedan copias en el móvil.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Lo de leer PDF pesa mucho: se descarga solo al elegir uno.
        globIgnores: ['**/pdf*', 'pdfjs/**'],
        navigateFallback: '/index.html',
        // Las direcciones del servidor (/api/…) no son pantallas de la app.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        // La versión nueva toma el control enseguida, sin esperar a que
        // cierres todas las ventanas de la app.
        skipWaiting: true,
        clientsClaim: true,
        // Añade al service worker lo que recibe y enseña los avisos.
        importScripts: ['sw-push.js'],
      },
    }),
  ],
})
