import react from '@vitejs/plugin-react'
import base44 from '@base44/vite-plugin'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@\/(?:lib|pages|components(?:\/(?:ui|agency|payments))?)\/([^/]+)$/,
        replacement: `${projectRoot}$1`,
      },
      {
        find: '@',
        replacement: projectRoot,
      },
    ],
  },
  server: {
    allowedHosts: ['sb-7iw7f4huj1fp.vercel.run'],
  },
  plugins: [
    base44({
      legacySDKImports:
        process.env.BASE44_LEGACY_SDK_IMPORTS === 'true',
      hmrNotifier: true,
      navigationNotifier: true,
      visualEditAgent: true,
    }),
    react(),
  ],
})


