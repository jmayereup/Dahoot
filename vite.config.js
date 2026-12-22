import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const tjGenUrl = env.VITE_TJ_GEN_URL || env.TJ_GEN_URL || 'https://gen.teacherjake.com';
  return {
    define: {
      'import.meta.env.VITE_TJ_GEN_URL': JSON.stringify(tjGenUrl)
    },
    plugins: [
      react(),
      {
        name: 'pocketbase-import-keyword-fix',
        transform(code, id) {
          // Run this transformation on any PocketBase SDK source file
          if (id.includes('pocketbase')) {
            return {
              code: code.replace(/async\s+import\(/g, 'async "import"('),
              map: null
            };
          }
          return null;
        }
      }
    ],
    resolve: {
      dedupe: ['react', 'react-dom']
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'framer-motion',
        'qrcode'
      ],
      // Exclude pocketbase from Vite's pre-bundling so our plugin runs on it during dev
      exclude: ['pocketbase']
    }
  };
})

