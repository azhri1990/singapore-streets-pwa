import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

// v4.414: bake the release version into the bundle so device reports
// identify the build they came from (they previously carried no version).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // Relative asset paths so the build works from any mount point:
  // GitHub Pages subpath (/singapore-streets-pwa/) AND inside the Android TWA/APK WebView.
  base: './',
  plugins: [],
  build: {
    target: 'es2022',
    minify: 'esbuild',
    cssCodeSplit: true,
    sourcemap: process.env.NODE_ENV === 'development',
    rollupOptions: {
      output: {
        // Vite 8/Rolldown: manualChunks as function (object form removed).
        manualChunks(id) {
          if (id.includes('three-mesh-bvh')) return 'bvh';
          if (id.includes('/three/') || id.includes('node_modules/three')) return 'three';
          if (/src\/core\/(GameLoop|Input|AssetManager|Fdx)\.js$/.test(id)) return 'core';
          if (id.endsWith('src/systems/CombatStylesSystem.js') || id.endsWith('src/combat/CombatSystem.js')) return 'combat';
          if (/(EnhancedWantedSystem|NPCLivingWorldSystem|DisguiseStealthSystem|SmartNationHackingSystem)\.js$/.test(id)) return 'systems';
          if (id.endsWith('src/systems/GTAExpansionSystem.js')) return 'expansion';
          if (id.endsWith('src/controls/DesktopControls.js') || id.endsWith('src/improvements/ControllerSupport.js')) return 'controls';
          return undefined;
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
        entryFileNames: 'assets/[name]-[hash].js',
      },
    },
    chunkSizeWarningLimit: 1000,
    reportCompressedSize: true,
  },
  optimizeDeps: {
    include: ['three', 'three-mesh-bvh'],
  },
  server: {
    host: true,
    port: 3000,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
})
