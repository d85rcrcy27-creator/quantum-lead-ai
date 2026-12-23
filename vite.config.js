
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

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
  plugins: [react()]
});
