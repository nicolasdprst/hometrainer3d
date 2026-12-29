import { defineConfig } from 'vite'

export default defineConfig({
  base: '/hometrainer3d/',
  // L'interface démarre immédiatement. Le moteur WebGL est chargé à la demande.
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/three.core')) return 'three-core'
          if (id.includes('/node_modules/three/')) return 'three-webgl'
        },
      },
    },
  },
})
