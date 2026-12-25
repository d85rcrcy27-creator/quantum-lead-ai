import react from '@vitejs/plugin-react'
import base44 from '@base44/vite-plugin'
import { defineConfig } from 'vite'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))
const extensions = ['.jsx', '.js', '.tsx', '.ts', '.json', '.css']

// The application files live flattened at the repository root, while the
// source imports them through paths such as "@/lib/query-client",
// "@/pages/Login" and "@/components/ui/button". Resolve those imports to
// the matching root file (AuthContext is the one file under src/).
function flattenedAtAlias() {
  return {
    name: 'flattened-at-alias',
    enforce: 'pre',
    resolveId(source) {
      // The Base44 plugin rewrites "@/..." imports to "/src/..." before
      // resolution, so handle both forms.
      let rest = null
      if (source.startsWith('@/')) rest = source.slice(2)
      else if (source.startsWith('/src/')) rest = source.slice(5)
      else return null
      const parts = rest.split('/').filter(Boolean)
      const base = parts[parts.length - 1]
      const candidates = []
      if (base === 'AuthContext') {
        candidates.push(path.join(projectRoot, 'src', base))
      }
      candidates.push(path.join(projectRoot, base))
      candidates.push(path.join(projectRoot, ...parts))
      candidates.push(path.join(projectRoot, 'src', ...parts))
      for (const candidate of candidates) {
        if (existsSync(candidate)) return candidate
        for (const ext of extensions) {
          if (existsSync(candidate + ext)) return candidate + ext
        }
        for (const ext of extensions) {
          const indexFile = path.join(candidate, 'index' + ext)
          if (existsSync(indexFile)) return indexFile
        }
      }
      return null
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  server: {
    allowedHosts: ['sb-7iw7f4huj1fp.vercel.run'],
  },
  plugins: [
    flattenedAtAlias(),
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
