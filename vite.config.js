import { defineConfig } from 'vite'

export default defineConfig({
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
        manualChunks: {
          three: ['three'],
          bvh: ['three-mesh-bvh'],
          core: [
            './src/core/GameLoop.js',
            './src/core/Input.js',
            './src/core/AssetManager.js',
            './src/core/Fdx.js',
          ],
          combat: [
            './src/combat/CombatSystem.js',
            './src/systems/CombatStylesSystem.js',
          ],
          systems: [
            './src/systems/EnhancedWantedSystem.js',
            './src/systems/NPCLivingWorldSystem.js',
            './src/systems/DisguiseStealthSystem.js',
            './src/systems/SmartNationHackingSystem.js',
          ],
          expansion: ['./src/systems/GTAExpansionSystem.js'],
          controls: [
            './src/controls/DesktopControls.js',
            './src/improvements/ControllerSupport.js',
          ],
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
